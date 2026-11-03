"""Separate passive observations from explicitly confirmed user operations."""

from .models import AccessClass


class FOBDPolicy:
    """Require operation-specific consent without retiring capability classes."""

    def allows(self, access, *, mutating=False, confirmed=False):
        try:
            access = AccessClass(access)
        except (TypeError, ValueError):
            return False
        if access == AccessClass.OBSERVE and not mutating:
            return True
        return confirmed is True

    def require(self, access, *, mutating=False, confirmed=False):
        try:
            access = AccessClass(access)
        except (TypeError, ValueError) as exc:
            raise PermissionError("Unknown fobd operation class") from exc
        if not self.allows(access, mutating=mutating, confirmed=confirmed):
            kind = "mutating " if mutating else ""
            raise PermissionError(
                f"Confirm the requested {kind}{access.value!r} operation explicitly"
            )
        return True
