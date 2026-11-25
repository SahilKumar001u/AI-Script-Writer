"""Route tests for safe outline-generation error responses."""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException, Response

from app.api.routes.creative_briefs import generate_outline
from app.llm.base import (
    LLMAuthenticationError,
    LLMEmptyResponseError,
    LLMProviderError,
    LLMServiceUnavailableError,
    LLMTimeoutError,
)
from app.schemas.outline import OutlineGenerateRequest
from app.services import outline_service


class OutlineRouteTests(unittest.TestCase):
    def test_timeout_is_returned_as_safe_gateway_timeout(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            side_effect=LLMTimeoutError("internal details"),
        ):
            with self.assertRaises(HTTPException) as raised:
                generate_outline(
                    brief_id=1,
                    payload=OutlineGenerateRequest(),
                    response=Response(),
                    db=object(),
                    current_user=SimpleNamespace(id=1),
                )
        self.assertEqual(raised.exception.status_code, 504)
        self.assertEqual(
            raised.exception.detail,
            "Outline generation took too long. Please try again.",
        )

    def test_service_unavailable_is_returned_as_safe_503(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            side_effect=LLMServiceUnavailableError("sensitive provider details"),
        ):
            with self.assertRaises(HTTPException) as raised:
                generate_outline(
                    brief_id=1,
                    payload=OutlineGenerateRequest(),
                    response=Response(),
                    db=object(),
                    current_user=SimpleNamespace(id=1),
                )
        self.assertEqual(raised.exception.status_code, 503)
        self.assertEqual(
            raised.exception.detail,
            "The AI service is temporarily unavailable. Please try again later.",
        )

    def test_provider_authentication_failure_has_actionable_safe_message(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            side_effect=LLMAuthenticationError("sensitive provider details"),
        ):
            with self.assertRaises(HTTPException) as raised:
                generate_outline(
                    brief_id=1,
                    payload=OutlineGenerateRequest(),
                    response=Response(),
                    db=object(),
                    current_user=SimpleNamespace(id=1),
                )
        self.assertEqual(raised.exception.status_code, 502)
        self.assertIn("credentials and permissions", raised.exception.detail)
        self.assertNotIn("sensitive", raised.exception.detail)

    def test_invalid_response_is_not_exposed_to_client(self):
        with patch("app.api.routes.creative_briefs.get_llm_provider", return_value=object()):
            with patch(
                "app.api.routes.creative_briefs.outline_service.generate_outline",
                side_effect=outline_service.InvalidOutlineResponseError("raw model output"),
            ):
                with self.assertRaises(HTTPException) as raised:
                    generate_outline(
                        brief_id=1,
                        payload=OutlineGenerateRequest(),
                        response=Response(),
                        db=object(),
                        current_user=SimpleNamespace(id=1),
                    )
        self.assertEqual(raised.exception.status_code, 502)
        self.assertEqual(
            raised.exception.detail,
            "The AI returned an invalid outline. Please try again.",
        )

    def test_empty_provider_response_has_a_distinct_safe_message(self):
        with patch("app.api.routes.creative_briefs.get_llm_provider", return_value=object()):
            with patch(
                "app.api.routes.creative_briefs.outline_service.generate_outline",
                side_effect=LLMEmptyResponseError("sensitive provider details"),
            ):
                with self.assertRaises(HTTPException) as raised:
                    generate_outline(
                        brief_id=1,
                        payload=OutlineGenerateRequest(),
                        response=Response(),
                        db=object(),
                        current_user=SimpleNamespace(id=1),
                    )
        self.assertEqual(raised.exception.status_code, 502)
        self.assertEqual(
            raised.exception.detail,
            "The AI returned an empty outline. Please try again.",
        )

    def test_provider_failure_is_returned_as_safe_bad_gateway_response(self):
        with patch(
            "app.api.routes.creative_briefs.get_llm_provider",
            side_effect=LLMProviderError("provider internals"),
        ):
            with self.assertRaises(HTTPException) as raised:
                generate_outline(
                    brief_id=1,
                    payload=OutlineGenerateRequest(),
                    response=Response(),
                    db=object(),
                    current_user=SimpleNamespace(id=1),
                )
        self.assertEqual(raised.exception.status_code, 502)
        self.assertEqual(
            raised.exception.detail,
            "Outline generation failed. Please try again.",
        )
