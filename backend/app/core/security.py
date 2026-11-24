"""Password hashing for the backend.

PBKDF2-HMAC-SHA256 via stdlib (no bcrypt build friction), 200k iterations.
Format stored in ``users.password_hash``:
    ``pbkdf2_sha256$<iterations>$<salt_hex>$<hash_hex>``

Demo-mode note: seeded demo accounts share a documented password; the hash is
still produced with the same pipeline so production auth behaves identically.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets

_ALGO = "pbkdf2_sha256"
_ITERATIONS = 200_000
_SALT_BYTES = 16


def hash_password(password: str, *, iterations: int = _ITERATIONS) -> str:
    salt = secrets.token_bytes(_SALT_BYTES)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return f"{_ALGO}${iterations}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iterations_s, salt_hex, hash_hex = stored.split("$")
        if algo != _ALGO:
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
        # constant-time compare
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, int(iterations_s)
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False