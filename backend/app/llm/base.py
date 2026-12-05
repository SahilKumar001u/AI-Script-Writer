"""Small provider contract and normalized LLM errors."""

from typing import Protocol


class LLMError(Exception):
    """Base class for errors safe to translate at the API boundary."""


class LLMConfigurationError(LLMError):
    """Raised when required LLM configuration is absent or invalid."""


class LLMAuthenticationError(LLMError):
    """Raised when the provider rejects configured credentials or permissions."""


class LLMTimeoutError(LLMError):
    """Raised when an LLM request exceeds its configured timeout."""


class LLMRateLimitError(LLMError):
    """Raised when the provider rejects a request because of rate limits."""


class LLMProviderError(LLMError):
    """Raised for other provider failures without exposing provider details."""


class LLMServiceUnavailableError(LLMProviderError):
    """Raised when an upstream LLM service is temporarily unavailable."""


class LLMEmptyResponseError(LLMProviderError):
    """Raised when an LLM request succeeds but returns no text."""


def provider_source(provider: object) -> str | None:
    """Return "Provider · model" for whichever provider answered the last request."""
    return getattr(provider, "last_source", None) or getattr(provider, "source", None)


class LLMProvider(Protocol):
    """Minimal contract used by future generation workflows."""

    def generate(self, *, system_instructions: str, user_content: str) -> str:
        """Generate content from separately supplied instruction and user data."""
