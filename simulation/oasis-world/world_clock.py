"""Local 1:1 elapsed-time reference; this module does not create an Oasis world."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import time
from typing import Callable


@dataclass(frozen=True)
class ClockSample:
    simulated_at_utc: datetime
    observed_at_utc: datetime
    elapsed_seconds: float
    wall_clock_skew_seconds: float


class RealTimeWorldClock:
    """Advance one simulated second for each monotonic elapsed second.

    There is deliberately no rate setter or fast-forward API. A wall-clock
    adjustment is recorded as skew instead of accelerating the running world.
    Session restarts/outages require an explicit gap event from the caller;
    this class never manufactures missing observations or catch-up samples.
    """

    def __init__(
        self,
        *,
        monotonic: Callable[[], float] = time.monotonic,
        utc_now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    ) -> None:
        self._monotonic = monotonic
        self._utc_now = utc_now
        self._anchor_utc = self._as_utc(utc_now())
        self._anchor_tick = monotonic()
        self._last_elapsed = 0.0

    @staticmethod
    def _as_utc(value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("World clock timestamps must be timezone-aware")
        return value.astimezone(timezone.utc)

    @property
    def rate(self) -> int:
        return 1

    def sample(self) -> ClockSample:
        elapsed = self._monotonic() - self._anchor_tick
        if elapsed < self._last_elapsed:
            raise RuntimeError("Monotonic time moved backwards; record a clock fault")
        observed = self._as_utc(self._utc_now())
        simulated = self._anchor_utc + timedelta(seconds=elapsed)
        self._last_elapsed = elapsed
        return ClockSample(simulated, observed, elapsed, (observed - simulated).total_seconds())
