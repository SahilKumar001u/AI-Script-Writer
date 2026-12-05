"""Gemini implementation of the provider-neutral LLM contract."""

import logging

from app.llm.base import (
    LLMAuthenticationError,
    LLMConfigurationError,
    LLMEmptyResponseError,
    LLMProviderError,
    LLMRateLimitError,
    LLMServiceUnavailableError,
    LLMTimeoutError,
)

logger = logging.getLogger(__name__)


class GeminiProvider:
    """Generate content with Gemini without exposing SDK errors to callers."""

    def __init__(self, *, api_key: str | None, model: str, timeout_seconds: int) -> None:
        if not api_key:
            raise LLMConfigurationError("Gemini is not configured")
        self._api_key = api_key
        self._model = model
        self.source = f"Gemini · {model}"
        self._timeout_seconds = timeout_seconds

    def generate(self, *, system_instructions: str, user_content: str) -> str:
        try:
            client, types = self._create_client()
            response = client.models.generate_content(
                model=self._model,
                contents=user_content,
                config=types.GenerateContentConfig(
                    system_instruction=system_instructions,
                ),
            )
        except LLMConfigurationError:
            raise
        except Exception as exc:
            status_code = _status_code(exc)
            logger.warning(
                "Gemini request failed error_type=%s status_code=%s",
                type(exc).__name__,
                status_code,
            )
            if _is_timeout_error(exc):
                raise LLMTimeoutError("Gemini request timed out") from exc
            if _is_rate_limit_error(exc):
                raise LLMRateLimitError("Gemini rate limit reached") from exc
            if status_code in {401, 403}:
                raise LLMAuthenticationError(
                    "Gemini rejected the configured credentials or permissions"
                ) from exc
            if status_code == 503:
                raise LLMServiceUnavailableError(
                    "Gemini service is temporarily unavailable"
                ) from exc
            raise LLMProviderError("Gemini request failed") from exc

        text = getattr(response, "text", None)
        if not text:
            logger.warning("Gemini request returned an empty text response")
            raise LLMEmptyResponseError("Gemini returned an empty response")
        return text

    def _create_client(self):
        """Load the optional SDK lazily so prompt preview needs no SDK client."""
        try:
            from google import genai
            from google.genai import types
        except ImportError as exc:
            raise LLMConfigurationError("Gemini SDK is not installed") from exc

        return (
            genai.Client(
                api_key=self._api_key,
                http_options=types.HttpOptions(
                    timeout=self._timeout_seconds * 1000,
                    # Retry only Gemini's transient "overloaded" 503; timeouts are not retried.
                    retry_options=types.HttpRetryOptions(
                        attempts=3, http_status_codes=[503]
                    ),
                ),
            ),
            types,
        )


def _is_rate_limit_error(error: Exception) -> bool:
    """Recognize SDK and HTTP-style rate-limit errors without SDK coupling."""
    status_code = _status_code(error)
    return status_code == 429 or "RESOURCE_EXHAUSTED" in str(error).upper()


def _is_timeout_error(error: Exception) -> bool:
    """Recognize SDK status errors and HTTP transport timeouts."""
    status_code = _status_code(error)
    timeout_types = {
        "TimeoutException",
        "ConnectTimeout",
        "ReadTimeout",
        "WriteTimeout",
        "PoolTimeout",
    }
    return (
        isinstance(error, TimeoutError)
        or status_code in {408, 504}
        or error.__class__.__name__ in timeout_types
    )


def _status_code(error: Exception) -> int | None:
    status_code = getattr(error, "status_code", None) or getattr(error, "code", None)
    return status_code if isinstance(status_code, int) else None
