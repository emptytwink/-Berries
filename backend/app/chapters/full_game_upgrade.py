"""Upgrade unmodified saved chapters without losing editorial settings."""
import hashlib
import json


# Fingerprints of the chapter bodies shipped before the full-game integration.
# Publication and editorial metadata are deliberately excluded.
LEGACY_BODIES = {
    "ch04": "ae6c42879d0b996079b011077645a5ba59b55d6ba14c59eb6fb7a43eda40b7e7",
    "ch05": "0cf2c0276c9cfa3d5c06cb7522b4e2b5369cb8e19841d4d2d3f3941315e09e72",
    "ch07": "6de585054d43582e04aede55374c07d8f9e35396b9fde2c6c3cca14a7d2c8ad4",
    "ch08": "8d858d3223352fc686769a23a89e0e8caec7f18e27dc960128db90e5e2da0ac7",
    "ch09": "b75dd5e4ba8dc9040918d67016319ea978735a1fb68a9614a47893204f8b0f8b",
}
METADATA = ("published", "title", "story", "description", "wait_seconds", "rewards")


def body_fingerprint(chapter):
    body = chapter.model_dump(mode="json")
    for field in METADATA:
        body.pop(field)
    encoded = json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def requires_full_game_review(chapter, base):
    return chapter.id in LEGACY_BODIES and chapter.exploration_version < base.exploration_version


def upgrade_full_game(saved, base):
    if saved.exploration_version >= base.exploration_version:
        return saved
    # A customized body needs an administrator's review. Never replace it silently.
    if body_fingerprint(saved) != LEGACY_BODIES.get(saved.id):
        return saved
    settings = {field: getattr(saved, field) for field in METADATA}
    return base.model_copy(deep=True, update=settings)
