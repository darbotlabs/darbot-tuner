"""Default-deny safety policy for native ``fobd`` operations."""

from .models import AccessClass


class FOBDPolicy:
    """Allow only non-mutating observation in the initial foundation."""

    _ALLOWED = frozenset({AccessClass.OBSERVE})

    def allows(self, access, *, mutating=False):
        try:
            access = AccessClass(access)
        except (TypeError, ValueError):
            return False
        return not mutating and access in self._ALLOWED

    def require(self, access, *, mutating=False):
        try:
            access = AccessClass(access)
        except (TypeError, ValueError) as exc:
            raise PermissionError("Unknown fobd operation class") from exc
        if not self.allows(access, mutating=mutating):
            kind = "mutating " if mutating else ""
            raise PermissionError(
                f"FOBD policy denies {kind}{access.value!r} operations"
            )
        return True
