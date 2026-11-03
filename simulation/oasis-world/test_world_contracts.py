"""Run with: python -m unittest discover -s simulation/oasis-world -p test_*.py"""
import copy
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import unittest
from xml.etree import ElementTree

import jsonschema

from world_clock import RealTimeWorldClock

HERE = Path(__file__).resolve().parent


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.world = json.loads((HERE / "fobd.world.json").read_text(encoding="utf-8"))
        schema = json.loads((HERE / "fobd.world.schema.json").read_text(encoding="utf-8"))
        self.validator = jsonschema.Draft202012Validator(schema, format_checker=jsonschema.FormatChecker())

    def test_pending_world_is_valid_without_claiming_creation(self):
        self.validator.validate(self.world)
        self.assertIsNone(self.world["provisioning"]["worldId"])

    def test_fast_forward_is_rejected(self):
        for key, value in [("rate", 2), ("fastForwardAllowed", True), ("compressedReplayAllowed", True), ("catchUpExecution", True)]:
            with self.subTest(key=key):
                world = copy.deepcopy(self.world)
                world["time"][key] = value
                self.assertTrue(list(self.validator.iter_errors(world)))

    def test_created_world_requires_service_identity_and_receipt(self):
        world = copy.deepcopy(self.world)
        world["provisioning"]["status"] = "created-awaiting-build"
        self.assertTrue(list(self.validator.iter_errors(world)))

    def test_unprovisioned_world_cannot_claim_live_application(self):
        world = copy.deepcopy(self.world)
        world["provisioning"]["liveWorldApplied"] = True
        self.assertTrue(list(self.validator.iter_errors(world)))

    def test_unprovisioned_world_cannot_claim_live_recording(self):
        world = copy.deepcopy(self.world)
        world["telemetry"]["recordingStatus"] = "running"
        self.assertTrue(list(self.validator.iter_errors(world)))

    def test_shop_blueprint_and_svg_are_structurally_valid(self):
        schema = json.loads((HERE / "oasis-shop-blueprint.schema.json").read_text(encoding="utf-8"))
        shop = json.loads((HERE / "fobd.shop.blueprint.json").read_text(encoding="utf-8"))
        jsonschema.Draft202012Validator(schema).validate(shop)
        self.assertEqual(shop["binding"]["requestedWorldSlug"], "fobd")
        self.assertIsNone(shop["binding"]["worldId"])
        self.assertEqual(ElementTree.parse(HERE / "fobd.shop.svg").getroot().tag, "{http://www.w3.org/2000/svg}svg")

    def test_verified_coordinates_require_actual_numbers(self):
        world = copy.deepcopy(self.world)
        world["location"]["coordinateStatus"] = "verified"
        self.assertTrue(list(self.validator.iter_errors(world)))

    def test_initial_policy_cannot_enable_cellular_wake_or_control(self):
        for key in ["cellularWakeEnabled", "remoteVehicleEnrollmentEnabled", "realVehicleControlEnabled"]:
            with self.subTest(key=key):
                world = copy.deepcopy(self.world)
                world["participants"][key] = True
                self.assertTrue(list(self.validator.iter_errors(world)))

    def test_future_readiness_example_is_valid_but_control_is_rejected(self):
        schema = json.loads((HERE / "fobd.participant-join.schema.json").read_text(encoding="utf-8"))
        participant = json.loads((HERE / "fobd.participant.example.json").read_text(encoding="utf-8"))
        validator = jsonschema.Draft202012Validator(schema)
        validator.validate(participant)
        participant["realVehicleControl"] = True
        self.assertTrue(list(validator.iter_errors(participant)))


class ClockTests(unittest.TestCase):
    def test_elapsed_time_is_one_to_one_even_after_wall_clock_jump(self):
        tick = [100.0]
        wall = [datetime(2026, 11, 2, 2, 48, tzinfo=timezone.utc)]
        clock = RealTimeWorldClock(monotonic=lambda: tick[0], utc_now=lambda: wall[0])
        tick[0] += 2.5
        wall[0] += timedelta(hours=1, seconds=2.5)
        sample = clock.sample()
        self.assertEqual(clock.rate, 1)
        self.assertEqual(sample.elapsed_seconds, 2.5)
        self.assertEqual(sample.wall_clock_skew_seconds, 3600)

    def test_backward_monotonic_tick_is_a_fault(self):
        tick = [10.0]
        clock = RealTimeWorldClock(monotonic=lambda: tick[0])
        tick[0] = 11.0
        clock.sample()
        tick[0] = 10.5
        with self.assertRaises(RuntimeError):
            clock.sample()

    def test_naive_wall_time_is_rejected(self):
        with self.assertRaises(ValueError):
            RealTimeWorldClock(utc_now=lambda: datetime(2026, 11, 1))


if __name__ == "__main__":
    unittest.main()
