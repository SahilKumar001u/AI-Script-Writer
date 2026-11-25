"""Tests for optional Creative Brief key points during create and update."""

import unittest

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import CreativeBrief, User
from app.schemas.creative_brief import CreativeBriefCreate, CreativeBriefUpdate
from app.services.creative_brief_service import (
    create_creative_brief,
    update_creative_brief,
)
from app.validators.creative_brief import validate_create, validate_update


class CreativeBriefValidationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.owner = User(
            name="Brief Test",
            email="brief-test@example.com",
            password_hash="hash",
        )
        self.db.add(self.owner)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def _create_payload(self, **overrides):
        payload = {
            "topic": "A difficult farewell",
            "genre": "Drama",
            "output_format": "Short Film / Screenplay",
            "language": "English",
            "tone": "Reflective",
            "target_audience": "Adults",
            "duration": "10 minutes",
            "characters": "Maya",
            "setting": "Train station",
            "detail_level": "Detailed",
        }
        return {**payload, **overrides}

    def test_create_accepts_omitted_key_points_and_persists_empty_text(self):
        request = CreativeBriefCreate.model_validate(self._create_payload())
        data = validate_create(request.model_dump())

        brief = create_creative_brief(self.db, self.owner.id, data)

        self.assertEqual(brief.key_points, "")

    def test_create_accepts_blank_key_points_and_persists_empty_text(self):
        request = CreativeBriefCreate.model_validate(
            self._create_payload(key_points="")
        )
        data = validate_create(request.model_dump())

        brief = create_creative_brief(self.db, self.owner.id, data)

        self.assertEqual(brief.key_points, "")

    def test_create_preserves_provided_key_points(self):
        request = CreativeBriefCreate.model_validate(
            self._create_payload(key_points="A final conversation changes their plans")
        )
        data = validate_create(request.model_dump())

        brief = create_creative_brief(self.db, self.owner.id, data)

        self.assertEqual(brief.key_points, "A final conversation changes their plans")

    def test_update_allows_clearing_key_points(self):
        request = CreativeBriefCreate.model_validate(
            self._create_payload(key_points="A final conversation")
        )
        brief = create_creative_brief(
            self.db, self.owner.id, validate_create(request.model_dump())
        )
        update = CreativeBriefUpdate(key_points="").model_dump(
            exclude_unset=True, exclude_none=True
        )

        updated = update_creative_brief(
            self.db, brief.id, self.owner.id, validate_update(update)
        )

        self.assertEqual(updated.key_points, "")
