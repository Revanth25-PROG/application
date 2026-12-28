"""Sample JWT authentication service module."""

from datetime import datetime, timedelta, timezone
from typing import Optional

import hashlib
import hmac


class AuthService:
    """Handles password hashing verification and signed token lifecycle."""

    def __init__(self, secret_key: str, access_ttl_minutes: int = 30):
        self.secret_key = secret_key.encode("utf-8")
        self.access_ttl = timedelta(minutes=access_ttl_minutes)

    def hash_password(self, password: str, salt: str) -> str:
        """Compute deterministic PBKDF2-HMAC-SHA256 digest for storage."""
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            iterations=100_000,
        )
        return dk.hex()

    def verify_password(self, password: str, salt: str, expected_hex: str) -> bool:
        """Constant-time password verification to prevent timing attacks."""
        candidate = self.hash_password(password, salt)
        return hmac.compare_digest(candidate, expected_hex)

    def create_session_expiry(self) -> datetime:
        """Return UTC expiry timestamp for a newly issued access token."""
        return datetime.now(timezone.utc) + self.access_ttl

    def is_expired(self, expires_at: datetime, now: Optional[datetime] = None) -> bool:
        current = now or datetime.now(timezone.utc)
        return current >= expires_at
