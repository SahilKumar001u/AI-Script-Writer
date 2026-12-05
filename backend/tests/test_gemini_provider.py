"""Unit tests for Gemini response handling and normalized provider errors."""

import unittest
from unittest.mock import MagicMock, patch

from app.llm.base import (
    LLMAuthenticationError,
    LLMConfigurationError,
    LLMEmptyResponseError,
    LLMProviderError,
    LLMRateLimitError,
    LLMServiceUnavailableError,
    LLMTimeoutError,
)
from app.llm.gemini import GeminiProvider


class GeminiProviderTests(unittest.TestCase):
    def test_requires_api_key(self):
        with self.assertRaises(LLMConfigurationError):
            GeminiProvider(api_key=None, model="test-model", timeout_seconds=10)


    def test_returns_text_from_mocked_sdk(self):
        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        response = MagicMock(text="Generated text")
        client = MagicMock()
        client.models.generate_content.return_value = response
        types = MagicMock()

        with patch.object(provider, "_create_client", return_value=(client, types)):
            result = provider.generate(system_instructions="system", user_content="data")

        self.assertEqual(result, "Generated text")
        client.models.generate_content.assert_called_once()

    def test_creates_client_with_long_timeout_and_retries_only_503(self):
        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=120)

        with patch("google.genai.Client") as client_class:
            provider._create_client()

        http_options = client_class.call_args.kwargs["http_options"]
        self.assertEqual(http_options.timeout, 120_000)
        self.assertEqual(http_options.retry_options.attempts, 3)
        self.assertEqual(http_options.retry_options.http_status_codes, [503])

    def test_maps_timeout(self):
        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        with patch.object(provider, "_create_client", side_effect=TimeoutError):
            with self.assertRaises(LLMTimeoutError):
                provider.generate(system_instructions="system", user_content="data")

    def test_maps_http_504_to_timeout(self):
        from google.genai.errors import APIError

        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        failing_client = MagicMock()
        failing_client.models.generate_content.side_effect = APIError(504, {})

        with patch.object(provider, "_create_client", return_value=(failing_client, MagicMock())):
            with self.assertRaises(LLMTimeoutError):
                provider.generate(system_instructions="system", user_content="data")

    def test_maps_http_authentication_errors(self):
        from google.genai.errors import APIError

        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        for status_code in (401, 403):
            with self.subTest(status_code=status_code):
                failing_client = MagicMock()
                failing_client.models.generate_content.side_effect = APIError(status_code, {})

                with patch.object(provider, "_create_client", return_value=(failing_client, MagicMock())):
                    with self.assertRaises(LLMAuthenticationError):
                        provider.generate(system_instructions="system", user_content="data")

    def test_maps_http_503_to_service_unavailable_and_logs_safe_context(self):
        from google.genai.errors import APIError

        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        failing_client = MagicMock()
        failing_client.models.generate_content.side_effect = APIError(
            503, {"message": "sensitive provider response"}
        )

        with patch.object(provider, "_create_client", return_value=(failing_client, MagicMock())):
            with self.assertLogs("app.llm.gemini", level="WARNING") as captured:
                with self.assertRaises(LLMServiceUnavailableError):
                    provider.generate(system_instructions="system", user_content="data")

        log_output = " ".join(captured.output)
        self.assertIn("error_type=APIError", log_output)
        self.assertIn("status_code=503", log_output)
        self.assertNotIn("sensitive provider response", log_output)

    def test_maps_other_server_errors_to_provider_failure(self):
        from google.genai.errors import APIError

        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        failing_client = MagicMock()
        failing_client.models.generate_content.side_effect = APIError(503, {})

        with patch.object(provider, "_create_client", return_value=(failing_client, MagicMock())):
            with self.assertRaises(LLMProviderError):
                provider.generate(system_instructions="system", user_content="data")

    def test_maps_httpx_timeout_to_timeout(self):
        from httpx import ReadTimeout

        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        failing_client = MagicMock()
        failing_client.models.generate_content.side_effect = ReadTimeout("timed out")

        with patch.object(provider, "_create_client", return_value=(failing_client, MagicMock())):
            with self.assertRaises(LLMTimeoutError):
                provider.generate(system_instructions="system", user_content="data")

    def test_maps_empty_text_to_distinct_provider_error(self):
        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        client = MagicMock()
        client.models.generate_content.return_value = MagicMock(text=None)

        with patch.object(provider, "_create_client", return_value=(client, MagicMock())):
            with self.assertRaises(LLMEmptyResponseError):
                provider.generate(system_instructions="system", user_content="data")


    def test_maps_rate_limit(self):
        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        rate_limited_client = MagicMock()
        rate_limited_client.models.generate_content.side_effect = Exception("RESOURCE_EXHAUSTED")

        with patch.object(provider, "_create_client", return_value=(rate_limited_client, MagicMock())):
            with self.assertRaises(LLMRateLimitError):
                provider.generate(system_instructions="system", user_content="data")

    def test_maps_generic_provider_failure_without_exposing_sdk_error(self):
        provider = GeminiProvider(api_key="test-key", model="test-model", timeout_seconds=10)
        failing_client = MagicMock()
        failing_client.models.generate_content.side_effect = Exception("provider internals")

        with patch.object(provider, "_create_client", return_value=(failing_client, MagicMock())):
            with self.assertRaises(LLMProviderError) as raised:
                provider.generate(system_instructions="system", user_content="data")

        self.assertNotIn("provider internals", str(raised.exception))
