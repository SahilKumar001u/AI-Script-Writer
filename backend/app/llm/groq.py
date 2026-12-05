"""Groq implementation (OpenAI-compatible chat completions over HTTP)."""

import logging

import httpx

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

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


class GroqProvider:
    """Generate content with Groq without exposing HTTP errors to callers."""

    def __init__(self, *, api_key: str | None, model: str, timeout_seconds: int) -> None:
        if not api_key:
            raise LLMConfigurationError("Groq is not configured")
        self._api_key = api_key
        self._model = model
        self.source = f"Groq · {model}"
        self._timeout_seconds = timeout_seconds

    def generate(self, *, system_instructions: str, user_content: str) -> str:
        payload = {
            "model": self._model,
            "messages": [
                {"role": "system", "content": system_instructions},
                {"role": "user", "content": user_content},
            ],
        }
        if self._model.startswith("openai/gpt-oss"):
            # Reasoning tokens count toward Groq's per-minute limit; "low" keeps
            # each request small so more fit in the free tier.
            payload["reasoning_effort"] = "low"
        try:
            response = httpx.post(
                GROQ_URL,
                headers={"Authorization": f"Bearer {self._api_key}"},
                json=payload,
                timeout=self._timeout_seconds,
            )
        except httpx.TimeoutException as exc:
            raise LLMTimeoutError("Groq request timed out") from exc
        except httpx.HTTPError as exc:
            logger.warning("Groq connection failed error_type=%s", type(exc).__name__)
            raise LLMProviderError("Groq request failed") from exc

        status_code = response.status_code
        if status_code != 200:
            logger.warning("Groq request failed status_code=%s", status_code)
            if status_code in {401, 403}:
                raise LLMAuthenticationError("Groq rejected the configured credentials")
            if status_code == 429:
                raise LLMRateLimitError("Groq rate limit reached")
            if status_code == 503:
                raise LLMServiceUnavailableError("Groq is temporarily unavailable")
            if status_code in {408, 504}:
                raise LLMTimeoutError("Groq request timed out")
            raise LLMProviderError("Groq request failed")

        try:
            text = response.json()["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise LLMProviderError("Groq returned an unexpected response") from exc
        if not text:
            raise LLMEmptyResponseError("Groq returned an empty response")
        return text
