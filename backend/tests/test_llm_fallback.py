"""Unit tests for the multi-provider LLM fallback chain."""

import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.llm.base import (
    provider_source,
    LLMAuthenticationError,
    LLMRateLimitError,
    LLMServiceUnavailableError,
)
from app.llm.claude import ClaudeProvider
from app.llm.factory import FallbackProvider, get_llm_provider
from app.llm.groq import GroqProvider


def provider(result=None, error=None):
    mock = MagicMock()
    mock.generate.side_effect = error
    mock.generate.return_value = result
    return mock


class FallbackProviderTests(unittest.TestCase):
    def test_uses_next_provider_when_first_is_busy(self):
        busy = provider(error=LLMServiceUnavailableError("busy"))
        backup = provider(result="from backup")
        chain = FallbackProvider([("gemini", busy), ("claude", backup)])

        self.assertEqual(chain.generate(system_instructions="s", user_content="u"), "from backup")
        backup.generate.assert_called_once_with(system_instructions="s", user_content="u")

    def test_remembers_which_provider_answered(self):
        busy = provider(error=LLMServiceUnavailableError("busy"))
        backup = provider(result="ok")
        backup.source = "Groq · test-model"
        chain = FallbackProvider([("gemini", busy), ("groq", backup)])
        chain.generate(system_instructions="s", user_content="u")
        self.assertEqual(provider_source(chain), "Groq · test-model")

    def test_stops_at_first_success(self):
        first = provider(result="ok")
        second = provider(result="unused")
        FallbackProvider([("a", first), ("b", second)]).generate(
            system_instructions="s", user_content="u"
        )
        second.generate.assert_not_called()

    def test_raises_last_error_when_all_fail(self):
        chain = FallbackProvider([
            ("a", provider(error=LLMServiceUnavailableError("busy"))),
            ("b", provider(error=LLMRateLimitError("limit"))),
        ])
        with self.assertRaises(LLMRateLimitError):
            chain.generate(system_instructions="s", user_content="u")


class FactoryChainTests(unittest.TestCase):
    def settings(self, **keys):
        return SimpleNamespace(
            LLM_PROVIDER="gemini",
            GEMINI_API_KEY="g1",
            GEMINI_MODEL="gm",
            LLM_TIMEOUT_SECONDS=10,
            GEMINI_API_KEY_2=keys.get("gemini2"),
            ANTHROPIC_API_KEY=keys.get("claude"),
            CLAUDE_MODEL="cm",
            GROQ_API_KEY=keys.get("groq"),
            GROQ_MODEL="qm",
        )

    def test_builds_chain_in_order_skipping_missing_keys(self):
        with patch("app.llm.factory.settings", self.settings(claude="c", groq="q")):
            chain = get_llm_provider()

        self.assertIsInstance(chain, FallbackProvider)
        names = [name for name, _ in chain._providers]
        self.assertEqual(names, ["gemini", "claude", "groq"])
        self.assertIsInstance(chain._providers[1][1], ClaudeProvider)
        self.assertIsInstance(chain._providers[2][1], GroqProvider)

    def test_comma_separated_keys_each_get_a_turn(self):
        with patch("app.llm.factory.settings", self.settings(groq="q1, q2,,q3")):
            chain = get_llm_provider()

        names = [name for name, _ in chain._providers]
        self.assertEqual(names, ["gemini", "groq#1", "groq#2", "groq#3"])
        self.assertEqual([p._api_key for _, p in chain._providers[1:]], ["q1", "q2", "q3"])

    def test_empty_keys_are_skipped(self):
        with patch("app.llm.factory.settings", self.settings(gemini2="", claude="", groq="")):
            self.assertNotIsInstance(get_llm_provider(), FallbackProvider)


class GroqProviderTests(unittest.TestCase):
    def call_with_status(self, status_code, body=None):
        response = MagicMock(status_code=status_code)
        response.json.return_value = body
        groq = GroqProvider(api_key="k", model="m", timeout_seconds=5)
        with patch("app.llm.groq.httpx.post", return_value=response):
            return groq.generate(system_instructions="s", user_content="u")

    def test_returns_text(self):
        body = {"choices": [{"message": {"content": "hello"}}]}
        self.assertEqual(self.call_with_status(200, body), "hello")

    def test_uses_low_reasoning_only_for_gpt_oss(self):
        body = {"choices": [{"message": {"content": "hello"}}]}
        for model, expected in [("openai/gpt-oss-120b", "low"), ("qwen/qwen3.8-27b", None)]:
            response = MagicMock(status_code=200)
            response.json.return_value = body
            groq = GroqProvider(api_key="k", model=model, timeout_seconds=5)
            with patch("app.llm.groq.httpx.post", return_value=response) as post:
                groq.generate(system_instructions="s", user_content="u")
            with self.subTest(model=model):
                self.assertEqual(post.call_args.kwargs["json"].get("reasoning_effort"), expected)

    def test_maps_errors(self):
        for status_code, error in [
            (401, LLMAuthenticationError),
            (429, LLMRateLimitError),
            (503, LLMServiceUnavailableError),
        ]:
            with self.subTest(status_code=status_code), self.assertRaises(error):
                self.call_with_status(status_code)


if __name__ == "__main__":
    unittest.main()
