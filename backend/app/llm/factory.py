"""Create the configured LLM provider chain on demand."""

import logging

from app.core.config import settings
from app.llm.base import LLMConfigurationError, LLMError, LLMProvider
from app.llm.claude import ClaudeProvider
from app.llm.gemini import GeminiProvider
from app.llm.groq import GroqProvider

logger = logging.getLogger(__name__)


class FallbackProvider:
    """Try each provider in order; move on when one fails (busy, rate limit, bad key...)."""

    def __init__(self, providers: list[tuple[str, LLMProvider]]) -> None:
        self._providers = providers
        self.last_source: str | None = None

    def generate(self, *, system_instructions: str, user_content: str) -> str:
        last_error: LLMError | None = None
        for name, provider in self._providers:
            try:
                text = provider.generate(
                    system_instructions=system_instructions, user_content=user_content
                )
                self.last_source = getattr(provider, "source", name)
                return text
            except LLMError as exc:
                logger.warning(
                    "LLM provider failed, trying next provider=%s error_type=%s",
                    name,
                    type(exc).__name__,
                )
                last_error = exc
        assert last_error is not None
        raise last_error


def get_llm_provider() -> LLMProvider:
    """Return the primary provider followed by every fallback that has a key."""
    if settings.LLM_PROVIDER.lower() != "gemini":
        raise LLMConfigurationError("Configured LLM provider is unsupported")

    timeout = settings.LLM_TIMEOUT_SECONDS
    primary = GeminiProvider(
        api_key=settings.GEMINI_API_KEY, model=settings.GEMINI_MODEL, timeout_seconds=timeout
    )
    # (name, class, key setting, model setting). A setting may hold several
    # comma-separated keys (e.g. from different accounts); each is tried in turn.
    fallbacks = [
        ("gemini-2", GeminiProvider, "GEMINI_API_KEY_2", "GEMINI_MODEL"),
        ("claude", ClaudeProvider, "ANTHROPIC_API_KEY", "CLAUDE_MODEL"),
        ("groq", GroqProvider, "GROQ_API_KEY", "GROQ_MODEL"),
    ]
    chain: list[tuple[str, LLMProvider]] = [("gemini", primary)]
    for name, provider_class, key_setting, model_setting in fallbacks:
        keys = [k.strip() for k in (getattr(settings, key_setting, None) or "").split(",")]
        keys = [k for k in keys if k]
        for index, api_key in enumerate(keys, start=1):
            label = name if len(keys) == 1 else f"{name}#{index}"
            model = getattr(settings, model_setting)
            chain.append(
                (label, provider_class(api_key=api_key, model=model, timeout_seconds=timeout))
            )
    return primary if len(chain) == 1 else FallbackProvider(chain)
