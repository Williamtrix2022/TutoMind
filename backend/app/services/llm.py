"""Cliente de IA del MVP (Google Gemini, nivel gratuito).

Los endpoints dependen solo de `LLMClient`; cambiar de proveedor significa escribir otra
implementación, no tocar #16 (ingesta) ni #17 (chat).
"""

import asyncio
import logging
import math
import re
import time
from collections import deque
from collections.abc import AsyncIterator, Awaitable, Callable, Sequence
from typing import Any, Literal, Protocol

import httpx
from fastapi import Depends
from google import genai
from google.genai import types

from app.core.config import Settings, get_settings
from app.services.retrieval import Relevance

logger = logging.getLogger(__name__)

# Gemini permite elegir la dimensión; con menos de 3072 hay que normalizar el vector.
_EMBED_BATCH = 100

# Seconds to wait before each retry: three attempts in total. The free tier throttles and has
# short outages; a couple of quick retries hides most of them from the student.
RETRY_DELAYS: tuple[float, ...] = (1.0, 2.0)
_TRANSIENT_CODES = {500, 502, 503, 504}

# Indexing a document runs in the background, so a per-minute limit is worth waiting out: the
# free tier counts every text of a batch as one request, and a long PDF has hundreds of them.
# Waits used when Gemini does not say how long (it usually does, in RetryInfo.retryDelay).
RATE_LIMIT_WAITS: tuple[float, ...] = (30.0, 60.0, 60.0)
_MAX_RATE_LIMIT_WAIT = 90.0
_WINDOW = 60.0  # the free-tier quotas are per minute

FailureKind = Literal["rate_limit", "daily_quota", "access_denied", "unavailable", "other"]
_ACCESS_CODES = {401, 403}  # bad key, or a project without access (e.g. no free tier, no billing)


class LLMError(Exception):
    """The AI provider failed. `kind` says how, so callers can tell the user what to do.

    It deliberately carries none of the provider's own message: that can include request details
    or the API key. The original error is chained (`__cause__`) for the logs.
    """

    def __init__(self, kind: FailureKind) -> None:
        super().__init__(f"AI provider failure: {kind}")
        self.kind: FailureKind = kind


def _quota_details(error: Exception) -> str:
    """The provider's error body as text (google.genai APIError keeps it in `.details`)."""
    details = getattr(error, "details", None)
    return str(details) if details else ""


def _classify(error: Exception) -> FailureKind:
    code = getattr(error, "code", None)  # google.genai APIError carries the HTTP status
    if code == 429:
        # QuotaFailure names the quota, e.g. "EmbedContentRequestsPerDayPerProjectPerModel-…".
        # A daily quota only resets the next day: waiting a minute would not help.
        return "daily_quota" if "PerDay" in _quota_details(error) else "rate_limit"
    # A rejected key is a 400 (API_KEY_INVALID); a project without access is a 401/403.
    if code in _ACCESS_CODES or (code == 400 and "API_KEY_INVALID" in _quota_details(error)):
        return "access_denied"
    if code in _TRANSIENT_CODES or isinstance(
        error, httpx.TransportError | TimeoutError | ConnectionError
    ):
        return "unavailable"
    return "other"  # a bad request or a bug: retrying would just repeat it


def _retry_after(error: Exception) -> float | None:
    """Seconds Gemini asks us to wait (RetryInfo.retryDelay, e.g. '37s'), if it says."""
    match = re.search(r"retryDelay['\"]?\s*:\s*['\"]?(\d+(?:\.\d+)?)s", _quota_details(error))
    return float(match.group(1)) if match else None


async def _retrying[T](call: Callable[[], Awaitable[T]], *, patient: bool = False) -> T:
    """Short retries for transient failures. `patient` also waits out per-minute limits."""
    transient_attempt = 0
    rate_limit_attempt = 0
    while True:
        try:
            return await call()
        except Exception as error:
            kind = _classify(error)
            if kind == "rate_limit" and patient and rate_limit_attempt < len(RATE_LIMIT_WAITS):
                wait = _retry_after(error) or RATE_LIMIT_WAITS[rate_limit_attempt]
                rate_limit_attempt += 1
                logger.info("AI provider rate limit hit; waiting %.0f s", wait)
                await asyncio.sleep(min(wait + 1.0, _MAX_RATE_LIMIT_WAIT))
                continue
            gives_up = (
                kind in ("other", "daily_quota", "access_denied")
                or (kind == "rate_limit" and patient)  # already waited out every minute
                or transient_attempt == len(RETRY_DELAYS)
            )
            if gives_up:
                if kind == "access_denied":
                    # Nothing the user can do: whoever runs the server must fix the key.
                    logger.error(
                        "AI provider rejected the key or project: check GEMINI_API_KEY and "
                        "that its Google project has access (free tier or billing)"
                    )
                else:
                    logger.warning("AI provider call failed (%s): %s", kind, type(error).__name__)
                raise LLMError(kind) from error
            await asyncio.sleep(RETRY_DELAYS[transient_attempt])
            transient_attempt += 1


def _estimate_tokens(text: str) -> int:
    """Rough and on the high side (Spanish runs ~4 characters per token)."""
    return len(text) // 3 + 1


class _MinuteBudget:
    """Rolling one-minute budget of texts and tokens, shared by every indexing job.

    Two teachers uploading at once draw from the same Gemini quota, so this lives at module
    level. Each batch waits until it fits in the last minute's budget instead of being sent
    straight into a 429.
    """

    def __init__(self) -> None:
        self._sent: deque[tuple[float, int, int]] = deque()  # (when, texts, tokens)
        self._lock: asyncio.Lock | None = None

    async def acquire(self, texts: int, tokens: int, *, max_texts: int, max_tokens: int) -> None:
        if self._lock is None:
            self._lock = asyncio.Lock()
        async with self._lock:
            while True:
                now = time.monotonic()
                while self._sent and now - self._sent[0][0] >= _WINDOW:
                    self._sent.popleft()
                used_texts = sum(entry[1] for entry in self._sent)
                used_tokens = sum(entry[2] for entry in self._sent)
                fits = used_texts + texts <= max_texts and used_tokens + tokens <= max_tokens
                if fits or not self._sent:
                    self._sent.append((now, texts, tokens))
                    return
                await asyncio.sleep(self._sent[0][0] + _WINDOW - now)


_document_budget = _MinuteBudget()


def _batches(
    texts: Sequence[str], *, max_texts: int, max_tokens: int
) -> list[tuple[list[str], int]]:
    """Consecutive batches, each within one minute's budget, with their estimated tokens."""
    batches: list[tuple[list[str], int]] = []
    current: list[str] = []
    tokens = 0
    for text in texts:
        cost = _estimate_tokens(text)
        if current and (len(current) == max_texts or tokens + cost > max_tokens):
            batches.append((current, tokens))
            current, tokens = [], 0
        current.append(text)
        tokens += cost
    if current:
        batches.append((current, tokens))
    return batches


class LLMClient(Protocol):
    async def embed(self, texts: Sequence[str], *, is_query: bool = False) -> list[list[float]]: ...

    def generate_stream(self, prompt: str, *, system: str | None = None) -> AsyncIterator[str]: ...


def normalize(vector: Sequence[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vector))
    return [x / norm for x in vector] if norm else list(vector)


class GeminiClient:
    def __init__(self, settings: Settings | None = None, client: Any | None = None) -> None:
        self._settings = settings or get_settings()
        if client is None:
            if not self._settings.gemini_api_key:
                raise RuntimeError("GEMINI_API_KEY no está configurada (ver backend/.env.example).")
            client = genai.Client(api_key=self._settings.gemini_api_key)
        self._client = client

    @property
    def relevance(self) -> Relevance:
        """Cuándo un fragmento cuenta como «sobre la pregunta» con embeddings semánticos."""
        return Relevance(
            max_distance=self._settings.retrieval_max_distance,
            margin=self._settings.retrieval_margin,
        )

    async def embed(self, texts: Sequence[str], *, is_query: bool = False) -> list[list[float]]:
        """Un vector normalizado de `embedding_dimensions` por texto.

        A student's question is one short text and must answer fast: quick retries only.
        A document is paced to the free tier's per-minute quota and waits out a limit.
        """
        config = types.EmbedContentConfig(
            output_dimensionality=self._settings.embedding_dimensions,
            task_type="RETRIEVAL_QUERY" if is_query else "RETRIEVAL_DOCUMENT",
        )
        max_texts = (
            _EMBED_BATCH
            if is_query
            else min(_EMBED_BATCH, self._settings.embedding_texts_per_minute)
        )
        max_tokens = self._settings.embedding_tokens_per_minute
        vectors: list[list[float]] = []
        for batch, tokens in _batches(texts, max_texts=max_texts, max_tokens=max_tokens):
            if not is_query:
                await _document_budget.acquire(
                    len(batch), tokens, max_texts=max_texts, max_tokens=max_tokens
                )
            response = await _retrying(
                lambda batch=batch: self._client.aio.models.embed_content(
                    model=self._settings.embedding_model, contents=batch, config=config
                ),
                patient=not is_query,
            )
            vectors.extend(normalize(e.values) for e in response.embeddings)
        return vectors

    async def generate_stream(
        self, prompt: str, *, system: str | None = None
    ) -> AsyncIterator[str]:
        config = types.GenerateContentConfig(system_instruction=system) if system else None
        attempts = len(RETRY_DELAYS) + 1
        started = False
        for attempt in range(attempts):
            try:
                stream = await self._client.aio.models.generate_content_stream(
                    model=self._settings.llm_model, contents=prompt, config=config
                )
                async for chunk in stream:
                    if chunk.text:
                        started = True
                        yield chunk.text
                return
            except Exception as error:
                kind = _classify(error)
                # After the first token the student has seen text: retrying would repeat it.
                if started or kind == "other" or attempt == attempts - 1:
                    logger.warning("AI generation failed (%s): %s", kind, type(error).__name__)
                    raise LLMError(kind) from error
                await asyncio.sleep(RETRY_DELAYS[attempt])


def get_llm_client(settings: Settings = Depends(get_settings)) -> LLMClient:
    """Gemini when `GEMINI_API_KEY` is set; otherwise the offline client (dev and tests)."""
    if settings.gemini_api_key:
        return GeminiClient(settings)
    from app.services.offline_llm import OfflineLLMClient

    return OfflineLLMClient(settings)
