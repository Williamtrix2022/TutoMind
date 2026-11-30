"""The Gemini client must survive the free tier: retry what is transient, report the rest."""

import asyncio
from types import SimpleNamespace

import httpx
import pytest

import app.services.llm as llm_module
from app.core.config import Settings
from app.services.llm import GeminiClient, LLMError

SECRET = "secret-api-key-123"


class ApiError(Exception):
    """Shaped like google.genai.errors.APIError: carries the HTTP status in `.code`."""

    def __init__(self, code: int, details: object = None):
        super().__init__(f"{code} error calling the API with key {SECRET}")
        self.code = code
        self.details = details


def quota_error(quota_id: str, retry_delay: str | None = None) -> ApiError:
    """A 429 shaped like Gemini's: QuotaFailure names the quota, RetryInfo says how long."""
    details = [
        {
            "@type": "type.googleapis.com/google.rpc.QuotaFailure",
            "violations": [{"quotaId": quota_id}],
        }
    ]
    if retry_delay:
        details.append(
            {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": retry_delay}
        )
    return ApiError(
        429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "details": details}}
    )


PER_MINUTE = "EmbedContentRequestsPerMinutePerProjectPerModel-FreeTier"
PER_DAY = "EmbedContentRequestsPerDayPerProjectPerModel-FreeTier"


class FlakyModels:
    """Fails the calls listed in `failures` (by call number, from 1), then works."""

    def __init__(self, failures=(), error=None):
        self.failures = set(failures)
        self.error = error or ApiError(503)
        self.embed_calls = 0
        self.stream_calls = 0
        self.batches: list[int] = []

    def _maybe_fail(self, call: int) -> None:
        if call in self.failures:
            raise self.error

    async def embed_content(self, *, model, contents, config):
        self.embed_calls += 1
        self._maybe_fail(self.embed_calls)
        self.batches.append(len(contents))
        values = [3.0, 4.0] + [0.0] * 6
        return SimpleNamespace(embeddings=[SimpleNamespace(values=values) for _ in contents])

    async def generate_content_stream(self, *, model, contents, config):
        self.stream_calls += 1
        self._maybe_fail(self.stream_calls)

        async def chunks():
            for text in ("Ho", "la"):
                yield SimpleNamespace(text=text)

        return chunks()


def make(models: FlakyModels, **overrides):
    settings = Settings(_env_file=None, embedding_dimensions=8, gemini_api_key=SECRET, **overrides)
    return GeminiClient(settings, client=SimpleNamespace(aio=SimpleNamespace(models=models)))


@pytest.fixture(autouse=True)
def slept(monkeypatch):
    """Record the waits instead of really waiting; time moves forward by what was waited."""
    waits: list[float] = []
    clock = {"now": 1000.0}

    async def fake_sleep(seconds):
        waits.append(seconds)
        clock["now"] += seconds

    monkeypatch.setattr(llm_module.asyncio, "sleep", fake_sleep)
    monkeypatch.setattr(llm_module.time, "monotonic", lambda: clock["now"])
    monkeypatch.setattr(llm_module, "RETRY_DELAYS", (0.5, 1.5))
    monkeypatch.setattr(llm_module, "_document_budget", llm_module._MinuteBudget())
    return waits


def embed(client, texts=("a",), *, is_query=False):
    return asyncio.run(client.embed(list(texts), is_query=is_query))


def stream(client):
    async def collect():
        return [piece async for piece in client.generate_stream("hola")]

    return asyncio.run(collect())


class TestEmbeddings:
    def test_a_transient_failure_is_retried_with_backoff(self, slept):
        models = FlakyModels(failures={1, 2})

        vectors = embed(make(models))

        assert len(vectors) == 1
        assert models.embed_calls == 3
        assert slept == [0.5, 1.5]

    def test_it_gives_up_after_three_attempts_and_says_the_service_is_unavailable(self):
        models = FlakyModels(failures={1, 2, 3, 4, 5})

        with pytest.raises(LLMError) as error:
            embed(make(models))

        assert error.value.kind == "unavailable"
        assert models.embed_calls == 3

    def test_a_question_does_not_wait_out_the_free_tier_limit(self, slept):
        models = FlakyModels(failures={1, 2, 3}, error=ApiError(429))

        with pytest.raises(LLMError) as error:
            embed(make(models), is_query=True)

        assert error.value.kind == "rate_limit"
        assert models.embed_calls == 3 and slept == [0.5, 1.5]

    def test_a_request_error_is_not_retried(self, slept):
        models = FlakyModels(failures={1}, error=ApiError(400))

        with pytest.raises(LLMError) as error:
            embed(make(models))

        assert error.value.kind == "other"
        assert models.embed_calls == 1 and slept == []

    @pytest.mark.parametrize(
        "rejected",
        [
            ApiError(403, {"error": {"code": 403, "status": "PERMISSION_DENIED"}}),
            ApiError(401),
            ApiError(400, {"error": {"details": [{"reason": "API_KEY_INVALID"}]}}),
        ],
    )
    def test_a_rejected_key_or_project_is_reported_without_retrying(self, slept, rejected):
        models = FlakyModels(failures={1}, error=rejected)

        with pytest.raises(LLMError) as error:
            embed(make(models))

        assert error.value.kind == "access_denied"
        assert models.embed_calls == 1 and slept == []

    def test_unexpected_errors_are_not_retried_either(self):
        models = FlakyModels(failures={1}, error=ValueError("bug"))

        with pytest.raises(LLMError) as error:
            embed(make(models))

        assert error.value.kind == "other" and models.embed_calls == 1

    @pytest.mark.parametrize(
        "network_error",
        [httpx.ConnectError("down"), httpx.ReadTimeout("slow"), TimeoutError(), ConnectionError()],
    )
    def test_network_problems_count_as_transient(self, network_error):
        models = FlakyModels(failures={1}, error=network_error)

        assert len(embed(make(models))) == 1
        assert models.embed_calls == 2

    def test_each_batch_is_retried_on_its_own(self):
        models = FlakyModels(failures={2})  # the second batch fails once

        vectors = embed(make(models), [str(i) for i in range(250)])

        assert len(vectors) == 250
        assert models.embed_calls == 5  # 4 batches of up to 80 + 1 retry

    def test_the_error_never_carries_the_provider_message_or_the_key(self):
        models = FlakyModels(failures=range(1, 10), error=ApiError(429))

        with pytest.raises(LLMError) as error:
            embed(make(models))

        assert SECRET not in str(error.value)


class TestDocumentQuota:
    """Indexing runs in the background: it paces itself and waits out a per-minute limit."""

    def test_a_per_minute_limit_is_waited_out_as_gemini_asks(self, slept):
        models = FlakyModels(failures={1}, error=quota_error(PER_MINUTE, retry_delay="37s"))

        assert len(embed(make(models))) == 1
        assert models.embed_calls == 2
        assert slept == [38.0]  # the 37 s Gemini asked for, plus a second of margin

    def test_without_a_retry_delay_it_waits_a_conservative_while(self, slept):
        models = FlakyModels(failures={1, 2}, error=quota_error(PER_MINUTE))

        assert len(embed(make(models))) == 1
        assert slept == [31.0, 61.0]

    def test_it_gives_up_when_the_limit_does_not_clear(self, slept):
        models = FlakyModels(failures=range(1, 10), error=quota_error(PER_MINUTE, "10s"))

        with pytest.raises(LLMError) as error:
            embed(make(models))

        assert error.value.kind == "rate_limit"
        assert models.embed_calls == 4 and slept == [11.0, 11.0, 11.0]

    def test_the_daily_quota_is_reported_without_waiting(self, slept):
        models = FlakyModels(failures={1}, error=quota_error(PER_DAY, "40s"))

        with pytest.raises(LLMError) as error:
            embed(make(models))

        assert error.value.kind == "daily_quota"
        assert models.embed_calls == 1 and slept == []

    def test_a_long_document_is_sent_at_the_free_tier_pace(self, slept):
        models = FlakyModels()

        vectors = embed(make(models, embedding_texts_per_minute=80), ["x"] * 250)

        assert len(vectors) == 250
        assert models.batches == [80, 80, 80, 10]
        assert slept == [60.0, 60.0, 60.0]  # one minute's budget per batch, never a 429

    def test_batches_also_respect_the_token_budget(self, slept):
        models = FlakyModels()
        page = "palabra " * 375  # 3000 characters, ~1000 estimated tokens

        embed(make(models, embedding_tokens_per_minute=5_000), [page] * 12)

        assert models.batches == [4, 4, 4]
        assert slept == [60.0, 60.0]

    def test_questions_are_not_held_back_by_an_indexing_job(self, slept):
        models = FlakyModels()
        client = make(models, embedding_texts_per_minute=80)
        embed(client, ["x"] * 80)  # a document used this minute's budget

        embed(client, ["¿qué es TCP?"], is_query=True)

        assert slept == []


class TestGeneration:
    def test_a_failure_before_the_stream_starts_is_retried(self, slept):
        models = FlakyModels(failures={1})

        assert stream(make(models)) == ["Ho", "la"]
        assert models.stream_calls == 2 and slept == [0.5]

    def test_a_failure_before_the_first_token_is_retried(self):
        attempts = {"n": 0}

        class Models(FlakyModels):
            async def generate_content_stream(self, *, model, contents, config):
                attempts["n"] += 1

                async def chunks():
                    if attempts["n"] == 1:
                        raise ApiError(503)
                    yield SimpleNamespace(text="listo")

                return chunks()

        assert stream(make(Models())) == ["listo"]
        assert attempts["n"] == 2

    def test_a_failure_after_the_first_token_is_not_retried(self):
        class Models(FlakyModels):
            async def generate_content_stream(self, *, model, contents, config):
                self.stream_calls += 1

                async def chunks():
                    yield SimpleNamespace(text="Ho")
                    raise ApiError(503)

                return chunks()

        models = Models()
        received = []

        async def collect():
            async for piece in make(models).generate_stream("hola"):
                received.append(piece)

        with pytest.raises(LLMError) as error:
            asyncio.run(collect())

        assert received == ["Ho"]  # what the student already saw is not repeated
        assert models.stream_calls == 1
        assert error.value.kind == "unavailable"

    def test_it_gives_up_after_three_attempts(self):
        models = FlakyModels(failures={1, 2, 3, 4}, error=ApiError(429))

        with pytest.raises(LLMError) as error:
            stream(make(models))

        assert error.value.kind == "rate_limit" and models.stream_calls == 3

    def test_cancelling_a_stream_is_not_swallowed(self):
        """A client that disconnects must stop the work, not trigger a retry."""
        models = FlakyModels()

        async def run():
            generator = make(models).generate_stream("hola")
            await generator.__anext__()
            await generator.aclose()

        asyncio.run(run())

        assert models.stream_calls == 1
