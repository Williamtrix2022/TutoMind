from functools import lru_cache
from typing import Annotated

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

DEV_JWT_SECRET = "dev-only-insecure-secret-change-me-0123456789"


class Settings(BaseSettings):
    """Application settings, read from environment variables or a local `.env` file."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "TutoMind API"
    environment: str = "development"
    # NoDecode: accept "a,b" from the environment instead of requiring a JSON list.
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    # Matches docker-compose.yml. Development credentials only.
    database_url: str = "postgresql+psycopg://tutomind:tutomind@localhost:5432/tutomind"
    # Size of the embedding vectors stored in pgvector. Changing it needs a new migration.
    embedding_dimensions: int = 1024

    # IA gratuita (Google AI Studio). La clave se crea en https://aistudio.google.com/apikey
    gemini_api_key: str = ""
    # gemini-2.5-flash ya no se ofrece a cuentas nuevas, y los "flash" normales piensan antes de
    # responder (24 s o más hasta el primer texto). El lite responde en ~1 s.
    llm_model: str = "gemini-3.5-flash-lite"
    embedding_model: str = "gemini-embedding-001"
    # Ritmo al indexar documentos. El nivel gratuito de gemini-embedding-001 permite 100 textos
    # (cada texto de un lote cuenta como una petición) y 30 000 tokens por minuto; dejamos margen
    # para las preguntas de los estudiantes, que comparten la misma cuota.
    embedding_texts_per_minute: int = 80
    embedding_tokens_per_minute: int = 24_000
    # Relevancia del material con embeddings semánticos de Gemini (distancia coseno: 0 = idéntico).
    # Primera calibración: un fragmento más lejano que esto, o mucho más lejano que el mejor,
    # no habla de la pregunta (así una duda de Programación no recibe apuntes de Cálculo).
    retrieval_max_distance: float = 0.65
    retrieval_margin: float = 0.12

    # Moodle Web Services. Empty = no Moodle (simulated data only in development).
    moodle_base_url: str = ""
    moodle_token: str = ""

    # Secret that turns a sign-up into a teacher account. Empty = nobody can sign up as teacher.
    teacher_invite_code: str = ""
    # When set, the server creates the test accounts at startup (app/db/test_accounts.py).
    test_accounts_password: str = ""

    # Signs access tokens (HS256). The default only exists for local development.
    jwt_secret: str = DEV_JWT_SECRET
    access_token_expires_seconds: int = 3600

    @model_validator(mode="after")
    def require_a_real_secret_outside_development(self) -> "Settings":
        if self.environment != "development" and (
            self.jwt_secret == DEV_JWT_SECRET or len(self.jwt_secret) < 32
        ):
            raise ValueError(
                "JWT_SECRET must be set to a random value of at least 32 characters "
                f"when ENVIRONMENT is '{self.environment}'."
            )
        if (
            self.environment != "development"
            and self.teacher_invite_code
            and len(self.teacher_invite_code) < 16
        ):
            raise ValueError(
                "TEACHER_INVITE_CODE must be at least 16 characters long "
                "(it guards teacher accounts)."
            )
        return self

    @field_validator("database_url")
    @classmethod
    def use_the_psycopg_driver(cls, value: str) -> str:
        """Neon y Render dan `postgres://`/`postgresql://`; SQLAlchemy necesita saber el driver."""
        for plain in ("postgres://", "postgresql://"):
            if value.startswith(plain):
                return "postgresql+psycopg://" + value[len(plain) :]
        return value

    @field_validator("moodle_base_url")
    @classmethod
    def moodle_url_must_be_http(cls, value: str) -> str:
        if value and not value.startswith(("http://", "https://")):
            raise ValueError("MOODLE_BASE_URL must start with http:// or https://")
        return value

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
