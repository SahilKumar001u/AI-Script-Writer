"""Claude (Anthropic) implementation of the provider-neutral LLM contract."""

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


class ClaudeProvider:
    """Generate content with Claude without exposing SDK errors to callers."""

    def __init__(self, *, api_key: str | None, model: str, timeout_seconds: int) -> None:
        if not api_key:
            raise LLMConfigurationError("Claude is not configured")
        self._api_key = api_key
        self._model = model
        self.source = f"Claude · {model}"
        self._timeout_seconds = timeout_seconds

    def generate(self, *, system_instructions: str, user_content: str) -> str:
        import anthropic

        client = anthropic.Anthropic(
            api_key=self._api_key, timeout=self._timeout_seconds, max_retries=1
        )
        try:
            # Streaming avoids HTTP timeouts on long scripts; "default" fallbacks
            # let the API reroute a safety refusal to another Claude model.
            with client.beta.messages.stream(
                model=self._model,
                max_tokens=32000,
                system=system_instructions,
                messages=[{"role": "user", "content": user_content}],
                output_config={"effort": "medium"},
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            ) as stream:
                message = stream.get_final_message()
        except anthropic.APITimeoutError as exc:
            raise LLMTimeoutError("Claude request timed out") from exc
        except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as exc:
            raise LLMAuthenticationError(
                "Claude rejected the configured credentials or permissions"
            ) from exc
        except anthropic.RateLimitError as exc:
            raise LLMRateLimitError("Claude rate limit reached") from exc
        except anthropic.APIStatusError as exc:
            logger.warning("Claude request failed status_code=%s", exc.status_code)
            if exc.status_code in {503, 529}:
                raise LLMServiceUnavailableError("Claude is temporarily unavailable") from exc
            if exc.status_code in {408, 504}:
                raise LLMTimeoutError("Claude request timed out") from exc
            raise LLMProviderError("Claude request failed") from exc
        except anthropic.APIConnectionError as exc:
            logger.warning("Claude connection failed error_type=%s", type(exc).__name__)
            raise LLMProviderError("Claude request failed") from exc

        if message.stop_reason == "refusal":
            raise LLMProviderError("Claude declined the request")
        text = "".join(block.text for block in message.content if block.type == "text")
        if not text:
            raise LLMEmptyResponseError("Claude returned an empty response")
        return text
