"""Stable presentation order for answer options in chapter boards."""
from hashlib import sha256


def ordered_options(options, scope):
    # The order depends only on public identifiers, never on the answer.
    return sorted(options, key=lambda option: sha256(
        ("34:" + scope + ":" + (option["id"] if isinstance(option, dict) else option.id)).encode("utf-8")).digest())
