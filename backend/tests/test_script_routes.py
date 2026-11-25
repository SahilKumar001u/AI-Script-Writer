"""Route tests for safe script-generation error responses."""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException, Response

from app.api.routes.creative_briefs import generate_script
from app.llm.base import (
    LLMAuthenticationError,
    LLMEmptyResponseError,
    LLMProviderError,
    LLMServiceUnavailableError,
    LLMTimeoutError,
)
from app.schemas.script import ScriptGenerateRequest
from app.services import script_service


class ScriptRouteTests(unittest.TestCase):
    def test_timeout_is_returned_as_safe_gateway_timeout(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            side_effect=LLMTimeoutError("internal details"),
        ):
            with self.assertRaises(HTTPException) as raised:
                generate_script(
                    brief_id=1,
                    payload=ScriptGenerateRequest(),
                    response=Response(),
                    db=object(),
                    current_user=SimpleNamespace(id=1),
                )
        self.assertEqual(raised.exception.status_code, 504)
        self.assertEqual(raised.exception.detail, "LLM request timed out")

    def test_service_unavailable_is_returned_as_safe_503(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            side_effect=LLMServiceUnavailableError("sensitive provider details"),
        ):
            with self.assertRaises(HTTPException) as raised:
                generate_script(
                    brief_id=1,
                    payload=ScriptGenerateRequest(),
                    response=Response(),
                    db=object(),
                    current_user=SimpleNamespace(id=1),
                )
        self.assertEqual(raised.exception.status_code, 503)
        self.assertIn("temporarily unavailable", raised.exception.detail)
        self.assertNotIn("sensitive", raised.exception.detail)

    def test_provider_authentication_failure_has_actionable_safe_message(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            side_effect=LLMAuthenticationError("sensitive provider details"),
        ):
            with self.assertRaises(HTTPException) as raised:
                generate_script(
                    brief_id=1,
                    payload=ScriptGenerateRequest(),
                    response=Response(),
                    db=object(),
                    current_user=SimpleNamespace(id=1),
                )
        self.assertEqual(raised.exception.status_code, 502)
        self.assertIn("credentials and permissions", raised.exception.detail)
        self.assertNotIn("sensitive", raised.exception.detail)

    def test_invalid_provider_result_is_not_exposed_to_client(self):
        with patch("app.api.routes.creative_briefs.get_llm_provider", return_value=object()):
            with patch(
                "app.api.routes.creative_briefs.script_service.generate_script",
                side_effect=script_service.InvalidScriptResponseError("raw model output"),
            ):
                with self.assertRaises(HTTPException) as raised:
                    generate_script(
                        brief_id=1,
                        payload=ScriptGenerateRequest(),
                        response=Response(),
                        db=object(),
                        current_user=SimpleNamespace(id=1),
                    )
        self.assertEqual(raised.exception.status_code, 502)
        self.assertEqual(raised.exception.detail, "LLM returned no usable script")

    def test_provider_failure_is_returned_as_safe_bad_gateway_response(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            side_effect=LLMProviderError("provider internals"),
        ):
            with self.assertRaises(HTTPException) as raised:
                generate_script(
                    brief_id=1,
                    payload=ScriptGenerateRequest(),
                    response=Response(),
                    db=object(),
                    current_user=SimpleNamespace(id=1),
                )
        self.assertEqual(raised.exception.status_code, 502)
        self.assertEqual(raised.exception.detail, "LLM provider request failed")

    def test_empty_provider_response_is_distinguished_from_invalid_script(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            return_value=object(),
        ):
            with patch(
                "app.api.routes.creative_briefs.script_service.generate_script",
                side_effect=LLMEmptyResponseError("internal provider details"),
            ):
                with self.assertRaises(HTTPException) as raised:
                    generate_script(
                        brief_id=1,
                        payload=ScriptGenerateRequest(),
                        response=Response(),
                        db=object(),
                        current_user=SimpleNamespace(id=1),
                    )

        self.assertEqual(raised.exception.status_code, 502)
        self.assertEqual(raised.exception.detail, "LLM returned an empty response")
