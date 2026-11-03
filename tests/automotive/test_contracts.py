"""Negative and positive admission tests; no hardware access."""
import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch
from jsonschema.exceptions import ValidationError

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("automotive_validator", ROOT / "tools/automotive/validate_schemas.py")
validator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(validator)


class AutomotiveContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.schemas, cls.registry = validator.load_schemas()

    def example(self, name):
        return validator.read_json(ROOT / "schemas/automotive/examples" / (name + ".json"))

    def validate(self, doc, schema):
        validator.validate_document(doc, schema + ".schema.json", self.schemas, self.registry)

    def reject(self, doc, schema):
        with self.assertRaises((validator.ContractError, ValidationError)):
            self.validate(doc, schema)

    def test_all_examples(self):
        index = self.example("index")
        for filename, schema in index.items():
            with self.subTest(filename=filename):
                validator.validate_document(validator.read_json(ROOT / "schemas/automotive/examples" / filename), schema, self.schemas, self.registry)

    def test_missing_schema_cannot_pass_partial_pack_validation(self):
        with tempfile.TemporaryDirectory() as directory:
            schema_dir = Path(directory) / "schemas"
            shutil.copytree(ROOT / "schemas/automotive", schema_dir)
            (schema_dir / "observation.schema.json").unlink()
            with patch.object(validator, "SCHEMAS", schema_dir):
                with self.assertRaisesRegex(validator.ContractError, "Missing required schemas: observation.schema.json"):
                    validator.load_schemas()

    def test_truncated_upload_reports_exact_bad_schema(self):
        with tempfile.TemporaryDirectory() as directory:
            schema_dir = Path(directory) / "schemas"
            shutil.copytree(ROOT / "schemas/automotive", schema_dir)
            malformed = schema_dir / "obd2-profile.schema.json"
            malformed.write_text('{"type":"t…732 tokens truncated…\n"}', encoding="utf-8")
            with patch.object(validator, "SCHEMAS", schema_dir):
                with self.assertRaisesRegex(validator.ContractError, "obd2-profile.schema.json: invalid JSON at line 1"):
                    validator.load_schemas()

    def test_all_ten_obd2_services_accept_raw_undecoded_payload(self):
        for n in range(1, 11):
            with self.subTest(service=n):
                doc = self.example("obd2-exchange")
                doc["request"] = {"service": f"{n:02X}", "parameters_hex": "", "access": "vehicle_write" if n in (4, 8) else "diagnose"}
                doc["response"] = {"status": "ok", "service": f"{n + 64:02X}", "raw_hex": f"{n + 64:02X}DEADBEEF", "payload_hex": "DEADBEEF", "decoded": None, "reason": None}
                if n in (1, 2, 5, 9):
                    doc["request"]["pid"] = "01"
                    doc["response"]["pid"] = "01"
                if n == 2:
                    doc["request"]["frame_index"] = doc["response"]["frame_index"] = 0
                header = doc["response"]["service"] + doc["response"].get("pid", "")
                if n == 2:
                    header += "00"
                doc["response"]["raw_hex"] = header + doc["response"]["payload_hex"]
                self.validate(doc, "obd2-exchange")

    def test_noncanonical_hex_rejected(self):
        doc = self.example("obd2-exchange")
        doc["response"]["raw_hex"] = "41 0c"
        self.reject(doc, "obd2-exchange")

    def test_clear_operation_cannot_claim_read_only(self):
        doc = self.example("obd2-exchange")
        doc["request"]["service"] = "04"
        self.reject(doc, "obd2-exchange")

    def test_response_service_pid_and_freeze_index_must_match(self):
        for field, value in [("service", "43"), ("pid", "0D"), ("frame_index", 1)]:
            doc = self.example("obd2-freeze-frame")
            doc["response"][field] = value
            self.reject(doc, "obd2-exchange")

    def test_failed_response_cannot_have_decoded_values(self):
        doc = self.example("obd2-exchange")
        doc["response"].update(status="timeout", reason="adapter timeout")
        self.reject(doc, "obd2-exchange")

    def test_failed_response_cannot_retain_semantic_fields(self):
        for field, value in [
                ("readiness", self.example("obd2-readiness")["response"]["readiness"]),
                ("supported_pids", self.example("obd2-supported-pids")["response"]["supported_pids"]),
                ("dtcs", [self.example("dtc")]), ("dtcs", [])]:
            with self.subTest(field=field, value=value):
                doc = self.example("obd2-exchange")
                doc["response"].update(status="timeout", decoded=None, reason="no response")
                doc["response"][field] = value
                self.reject(doc, "obd2-exchange")

    def test_raw_response_cannot_disagree_with_declared_header(self):
        doc = self.example("obd2-exchange")
        doc["response"].update(raw_hex="430300", payload_hex="0300")
        self.reject(doc, "obd2-exchange")

    def test_raw_response_payload_must_agree(self):
        doc = self.example("obd2-exchange")
        doc["response"]["payload_hex"] = "BEEF"
        self.reject(doc, "obd2-exchange")

    def test_raw_response_requires_header_when_nonempty(self):
        doc = self.example("obd2-exchange")
        doc["response"].update(status="error", decoded=None, reason="bad reply")
        del doc["response"]["service"]
        self.reject(doc, "obd2-exchange")

    def test_raw_negative_reply_is_preserved_without_success_semantics(self):
        doc = self.example("obd2-exchange")
        doc["response"] = {"status": "unsupported", "service": "7F", "raw_hex": "7F0111",
                           "payload_hex": "0111", "reason": "unsupported service", "decoded": None}
        self.validate(doc, "obd2-exchange")

    def test_optional_raw_request_matches_structured_header_and_parameters(self):
        doc = self.example("obd2-freeze-frame")
        doc["request"]["raw_hex"] = "020C00"
        self.validate(doc, "obd2-exchange")
        for malformed in ("010C00", "020D00", "020C01", "020C00FF"):
            doc["request"]["raw_hex"] = malformed
            self.reject(doc, "obd2-exchange")

    def test_unknown_legacy_data_survives(self):
        doc = self.example("obd1-exchange")
        doc["response"] = {"status": "ok", "raw_hex": "AABBCC", "decoded": None, "reason": None}
        self.validate(doc, "obd1-exchange")

    def test_obd1_requires_manufacturer_profile(self):
        doc = self.example("obd1-exchange")
        del doc["profile_id"]
        self.reject(doc, "obd1-exchange")

    def test_inverted_profile_years_rejected(self):
        doc = self.example("obd1-profile")
        doc["model_years"]["minimum"] = 2000
        self.reject(doc, "obd1-profile")

    def test_all_four_dtc_systems_bit_decode(self):
        for bits, system in enumerate("PCBU"):
            doc = self.example("dtc")
            doc.update(code=f"{system}0300", raw_hex=f"{(bits << 14) | 0x0300:04X}", system_bits=bits)
            self.validate(doc, "dtc")

    def test_dtc_disagreement_rejected(self):
        doc = self.example("dtc")
        doc["code"] = "C0300"
        self.reject(doc, "dtc")

    def test_pid_bitmap_mismatch_rejected(self):
        doc = self.example("obd2-supported-pids")
        doc["response"]["supported_pids"]["supported_ids"] = [1, 31]
        self.reject(doc, "obd2-exchange")

    def test_unavailable_observation_is_null_with_reason(self):
        doc = self.example("observation")
        doc.update(quality="unavailable", reason="no provider")
        self.reject(doc, "observation")
        doc["value"] = None
        self.validate(doc, "observation")

    def test_native_disconnected_and_no_data_observations(self):
        self.validate(self.example("observation-disconnected"), "observation")
        self.validate(self.example("observation-no-data"), "observation")

    def test_native_live_requires_actual_source_time_and_numeric_value(self):
        for field in ("source_id", "observed_at", "value"):
            with self.subTest(field=field):
                doc = self.example("observation")
                doc["quality"] = "live"
                doc[field] = None
                self.reject(doc, "observation")
        for nonnumeric in ("2000", {"rpm": 2000}, True, [2000]):
            doc = self.example("observation")
            doc["value"] = nonnumeric
            self.reject(doc, "observation")

    def test_native_missing_value_and_no_data_require_reason(self):
        doc = self.example("observation-no-data")
        doc["reason"] = None
        self.reject(doc, "observation")
        doc = self.example("observation-no-data")
        doc["value"] = 0
        self.reject(doc, "observation")
        doc = self.example("observation-disconnected")
        doc["quality"] = "recorded"
        doc["reason"] = None
        self.reject(doc, "observation")

    def test_invalid_timestamp_rejected(self):
        doc = self.example("observation")
        doc["observed_at"] = "yesterday"
        self.reject(doc, "observation")

    def test_infinite_numeric_value_rejected(self):
        doc = self.example("observation")
        doc["value"] = float("inf")
        self.reject(doc, "observation")

    def test_eight_gib_per_container_is_ceiling(self):
        doc = self.example("stream-manifest")
        doc["containers"][0]["allocation_bytes"] += 1
        self.reject(doc, "stream-manifest")

    def test_two_full_containers_need_headroom(self):
        doc = self.example("stream-manifest")
        doc["device"]["available_vram_bytes"] = 16 * 1024 ** 3
        self.reject(doc, "stream-manifest")

    def test_buffer_footprint_charged_to_owner(self):
        doc = self.example("stream-manifest")
        doc["containers"][0]["workspace_bytes"] = 8 * 1024 ** 3
        self.reject(doc, "stream-manifest")

    def test_source_cannot_be_polled_faster_than_exported(self):
        doc = self.example("stream-manifest")
        doc["streams"][0]["rates_hz"]["requested"] = 1000
        self.reject(doc, "stream-manifest")

    def test_known_native_rate_is_bound_when_exported_rate_unknown(self):
        doc = self.example("stream-manifest")
        doc["streams"][0]["rates_hz"].update(native=30, available=None, requested=1000)
        self.reject(doc, "stream-manifest")

    def test_invalid_stride_span_rejected(self):
        doc = self.example("stream-manifest")
        doc["streams"][0]["layout"]["strides_bytes"][0] = 100000
        self.reject(doc, "stream-manifest")

    def test_small_buffer_slot_rejected(self):
        doc = self.example("stream-manifest")
        doc["streams"][0]["buffer"]["slot_bytes"] = 1
        self.reject(doc, "stream-manifest")

    def test_cross_container_requires_exportable_handle(self):
        doc = self.example("stream-manifest")
        doc["streams"][0]["buffer"]["handle_kind"] = "in_process"
        self.reject(doc, "stream-manifest")

    def test_cycle_rejected(self):
        doc = self.example("stream-manifest")
        doc["graph"][0]["depends_on"] = [doc["graph"][1]["id"]]
        doc["graph"][1]["depends_on"] = [doc["graph"][0]["id"]]
        self.reject(doc, "stream-manifest")

    def test_missing_stream_rejected(self):
        doc = self.example("stream-manifest")
        doc["graph"][0]["input_streams"] = ["nonexistent"]
        self.reject(doc, "stream-manifest")

    def test_unsupported_backend_rejected(self):
        doc = self.example("stream-manifest")
        doc["graph"][0]["backend"] = "mlx"
        self.reject(doc, "stream-manifest")

    def test_synthetic_transport_cannot_claim_live_can(self):
        doc = self.example("stream-manifest")
        doc["streams"][0]["transport"]["kind"] = "can"
        self.reject(doc, "stream-manifest")

    def test_duplicate_container_rejected(self):
        doc = self.example("stream-manifest")
        doc["containers"][1]["id"] = doc["containers"][0]["id"]
        self.reject(doc, "stream-manifest")

    def test_control_authority_requires_gateway(self):
        doc = self.example("stream-manifest")
        doc["authority"] = "vehicle_control"
        self.reject(doc, "stream-manifest")

    def test_unknown_schema_field_rejected(self):
        doc = self.example("stream-manifest")
        doc["pretend_gpu_is_running"] = True
        self.reject(doc, "stream-manifest")

    def test_synthetic_observation_cannot_enter_native_live_schema(self):
        doc = self.example("simulation-observation")
        self.validate(doc, "simulation-observation")
        self.reject(doc, "observation")

    def test_native_live_label_cannot_hide_simulated_provenance(self):
        doc = self.example("observation")
        doc["quality"] = "live"
        doc["provenance"] = {"kind": "simulated", "source": "fixture", "validated_against_vehicle": False}
        self.reject(doc, "observation")

    def test_native_live_label_cannot_hide_simulated_source(self):
        doc = self.example("observation")
        doc["quality"] = "live"
        doc["source_id"] = "simulation:track"
        self.reject(doc, "observation")

    def test_simulator_false_live_provenance_rejected(self):
        doc = self.example("simulation-event")
        doc["provenance"]["validated_against_real_vehicle"] = True
        self.reject(doc, "simulation-event")

    def test_simulator_cannot_claim_neural_prediction(self):
        doc = self.example("simulation-event")
        doc["predictions"]["neural_inference"] = True
        self.reject(doc, "simulation-event")

    def test_simulator_signal_map_key_must_match(self):
        doc = self.example("simulation-event")
        doc["observations"]["simulation.vehicle_speed"]["signal_id"] = "simulation.engine_speed"
        self.reject(doc, "simulation-event")


if __name__ == "__main__":
    unittest.main()
