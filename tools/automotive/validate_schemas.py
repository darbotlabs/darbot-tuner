"""Build-time contract validation. This module does not access a vehicle or GPU.

Install the development dependency with: python -m pip install jsonschema
Run from either repository: python tools/automotive/validate_schemas.py
"""
from __future__ import annotations

import argparse
from datetime import datetime
import json
import math
from pathlib import Path
import re
from typing import Any

from jsonschema import Draft202012Validator, FormatChecker, validators
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[2]
SCHEMAS = ROOT / "schemas" / "automotive"
EXPECTED_SCHEMAS = frozenset({
    "agent-card.schema.json", "common.schema.json", "dtc.schema.json",
    "obd1-exchange.schema.json", "obd1-profile.schema.json",
    "obd2-exchange.schema.json", "obd2-profile.schema.json",
    "observation.schema.json", "simulation-event.schema.json",
    "simulation-observation.schema.json", "stream-manifest.schema.json",
})
FORMAT_CHECKER = FormatChecker()


@FORMAT_CHECKER.checks("date-time")
def timestamp_format(value: object) -> bool:
    """Validate the profile's RFC3339 timestamp subset without optional extras."""
    if not isinstance(value, str):
        return True
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})", value):
        return False
    try:
        datetime.fromisoformat(value.upper().replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


class ContractError(ValueError):
    """A syntactically valid descriptor violates cross-field constraints."""


def reject_nonfinite_constant(value: str) -> None:
    raise ContractError(f"Non-finite JSON number: {value}")


def read_json(path: Path) -> Any:
    # Reject NaN/Infinity, which Python accepts by default but JSON does not.
    try:
        return json.loads(path.read_text(encoding="utf-8"), parse_constant=reject_nonfinite_constant)
    except json.JSONDecodeError as error:
        raise ContractError(f"{path}: invalid JSON at line {error.lineno}, column {error.colno}: {error.msg}") from error


def ensure_finite(value: Any) -> None:
    if isinstance(value, float):
        require(math.isfinite(value), "Non-finite numeric value")
    elif isinstance(value, dict):
        for child in value.values():
            ensure_finite(child)
    elif isinstance(value, list):
        for child in value:
            ensure_finite(child)


def load_schemas() -> tuple[dict[str, dict], Registry]:
    actual = {path.name for path in SCHEMAS.glob("*.schema.json")}
    require(not (EXPECTED_SCHEMAS - actual), f"Missing required schemas: {', '.join(sorted(EXPECTED_SCHEMAS - actual))}")
    schemas = {path.name: read_json(path) for path in SCHEMAS.glob("*.schema.json")}
    registry = Registry()
    for schema in schemas.values():
        Draft202012Validator.check_schema(schema)
        registry = registry.with_resource(schema["$id"], Resource.from_contents(schema))
    return schemas, registry


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ContractError(message)


def unique_by_id(items: list[dict], label: str) -> dict[str, dict]:
    mapping = {item["id"]: item for item in items}
    require(len(mapping) == len(items), f"Duplicate {label} ID")
    return mapping


def validate_dtc(dtc: dict) -> None:
    if dtc["encoding"] != "sae_j2012_2byte":
        return
    word = int(dtc["raw_hex"], 16)
    system = word >> 14
    first = (word >> 12) & 3
    code = f"{'PCBU'[system]}{first}{word & 0xFFF:03X}"
    require(dtc["code"] == code, "DTC code disagrees with raw bits")
    require(dtc["system_bits"] == system, "DTC system_bits disagrees with raw bits")
    require(dtc["first_digit_bits"] == first, "DTC first_digit_bits disagrees with raw bits")


def validate_exchange(data: dict) -> None:
    response = data["response"]
    if response["status"] != "ok":
        require(response["decoded"] is None, "Failed response must not contain decoded values")
        require(bool(response["reason"]), "Failed response requires a reason")
        for field in ("dtcs", "readiness", "supported_pids"):
            require(response.get(field) is None, f"Failed response must not contain semantic {field}")
    if data["schema_version"] == "darbot-tuner.obd1-exchange/1.0":
        return
    request = data["request"]
    # Envelopes describe reassembled diagnostic messages. Header bytes are not
    # CAN IDs, padding, ISO-TP PCI bytes or ELM text. Declared fields must agree
    # exactly with those bytes; undecoded payload is still preserved verbatim.
    request_header = request["service"] + request.get("pid", "")
    if "frame_index" in request:
        request_header += f"{request['frame_index']:02X}"
    if "raw_hex" in request:
        require(request["raw_hex"] == request_header + request["parameters_hex"],
                "Raw request disagrees with declared header or parameters")
    if response["raw_hex"]:
        require("service" in response, "Nonempty response bytes require a declared service header")
    if "service" in response:
        response_header = response["service"] + response.get("pid", "")
        if "frame_index" in response:
            response_header += f"{response['frame_index']:02X}"
        require(response["raw_hex"] == response_header + response["payload_hex"],
                "Raw response disagrees with declared header or payload")
    else:
        require(not response["payload_hex"], "Payload without a declared response header is ambiguous")
    if response["status"] == "ok":
        require("service" in response, "Successful OBD-II response requires response service")
        require(int(response["service"], 16) == int(request["service"], 16) + 0x40,
                "Response service does not match request service")
        if "pid" in request:
            require(response.get("pid") == request["pid"], "Response PID does not match request")
        if "frame_index" in request:
            require(response.get("frame_index") == request["frame_index"], "Freeze-frame index mismatch")
    for dtc in response.get("dtcs", []):
        validate_dtc(dtc)
    supported = response.get("supported_pids")
    if supported:
        word = int(supported["bitmap_hex"], 16)
        expected = [supported["base_pid"] + i + 1 for i in range(32) if word & (1 << (31 - i))]
        require(supported["supported_ids"] == expected, "Supported PID list disagrees with bitmask")
    readiness = response.get("readiness")
    if readiness:
        unique_by_id(readiness["monitors"], "readiness monitor")
        for monitor in readiness["monitors"]:
            require(monitor["supported"] or monitor["complete"] is None,
                    "Unsupported monitor completeness must be null")


def validate_stream_manifest(data: dict) -> None:
    device = data["device"]
    containers = unique_by_id(data["containers"], "container")
    streams = unique_by_id(data["streams"], "stream")
    nodes = unique_by_id(data["graph"], "graph node")
    # Each physical input allocation has exactly one owner. IPC readers do not
    # reserve duplicate input storage; their own tensors belong in workspace.
    usage = {cid: c["weights_bytes"] + c["workspace_bytes"] + c["state_bytes"]
             for cid, c in containers.items()}
    require(sum(c["allocation_bytes"] for c in containers.values()) + device["headroom_bytes"]
            <= device["available_vram_bytes"], "Aggregate VRAM allocations plus headroom exceed device availability")
    sizes = {"u8": 1, "u16": 2, "i16": 2, "u32": 4, "i32": 4, "f32": 4, "f64": 8}
    for stream in streams.values():
        rates = stream["rates_hz"]
        for name, value in rates.items():
            require(value is None or math.isfinite(value), f"Non-finite rate: {name}")
        available = rates["available"]
        require(available is None or rates["requested"] <= available,
                f"{stream['id']}: requested rate exceeds available source rate")
        native = rates["native"]
        require(native is None or rates["requested"] <= native,
                f"{stream['id']}: requested rate exceeds native source rate")
        require(native is None or available is None or available <= native,
                f"{stream['id']}: exported rate exceeds declared native source rate")
        layout, buffer = stream["layout"], stream["buffer"]
        require(len(layout["shape"]) == len(layout["strides_bytes"]), "Shape/stride dimensionality mismatch")
        if layout["dtype"] in sizes:
            span = sizes[layout["dtype"]] + sum((dim - 1) * stride for dim, stride
                in zip(layout["shape"], layout["strides_bytes"]))
            require(span <= layout["frame_bytes"], "Declared shape/strides exceed frame byte count")
        require(buffer["slot_bytes"] >= layout["frame_bytes"], "Frame exceeds buffer slot size")
        owner = buffer["owner_container_id"]
        require(owner in containers, "Input buffer owner is not a declared container")
        if buffer["memory"] in ("cuda_device", "rocm_device", "metal_shared"):
            usage[owner] += buffer["slot_count"] * buffer["slot_bytes"]
        if stream["provenance"]["kind"] == "simulated":
            require(stream["transport"]["kind"] in ("simulation", "file"), "Simulated stream must not claim a physical live transport")
            require(not stream["provenance"]["validated_against_vehicle"], "Synthetic fixture cannot claim validation against a vehicle")
    for cid, c in containers.items():
        require(usage[cid] <= c["allocation_bytes"], f"{cid}: working set exceeds container allocation")
    for node in nodes.values():
        require(node["container_id"] in containers, "Graph container is not declared")
        require(node["backend"] in device["backends"], "Graph backend is not available on declared device")
        require((node["artifact_ref"] is None) == (node["artifact_sha256"] is None), "Artifact reference and digest must be supplied together")
        for sid in node["input_streams"]:
            require(sid in streams, "Graph input stream is not declared")
            buffer = streams[sid]["buffer"]
            if buffer["owner_container_id"] != node["container_id"]:
                require(buffer["sharing"] == "immutable_readers", "Cross-container input requires immutable sharing")
                require(buffer["handle_kind"] not in ("none", "in_process"), "Cross-container input needs an exportable memory handle")
        for dependency in node["depends_on"]:
            require(dependency in nodes, "Graph dependency is not declared")
    visiting, visited = set(), set()

    def walk(nid: str) -> None:
        require(nid not in visiting, "Graph contains a dependency cycle")
        if nid in visited:
            return
        visiting.add(nid)
        for dependency in nodes[nid]["depends_on"]:
            walk(dependency)
        visiting.remove(nid)
        visited.add(nid)
    for nid in nodes:
        walk(nid)
    recording = data["recording"]
    require(not recording["enabled"] or (recording["sink"] != "none" and recording["queue_limit_bytes"] > 0),
            "Enabled recording requires a bounded sink queue")


def validate_document(document: dict, schema_name: str, schemas=None, registry=None) -> None:
    if schemas is None or registry is None:
        schemas, registry = load_schemas()
    ensure_finite(document)
    Draft202012Validator(schemas[schema_name], registry=registry, format_checker=FORMAT_CHECKER).validate(document)
    if schema_name == "dtc.schema.json":
        validate_dtc(document)
    elif schema_name in ("obd1-exchange.schema.json", "obd2-exchange.schema.json"):
        validate_exchange(document)
    elif schema_name == "obd1-profile.schema.json":
        require(document["model_years"]["minimum"] <= document["model_years"]["maximum"], "Inverted profile year range")
        unique_by_id(document["commands"], "command")
    elif schema_name == "observation.schema.json":
        require(document.get("provenance", {}).get("kind") != "simulated",
                "Native observations must not contain simulated provenance")
        require(document["source_id"] is None or not document["source_id"].startswith("simulation:"),
                "Native observations must not claim a simulation source")
    elif schema_name == "stream-manifest.schema.json":
        validate_stream_manifest(document)
    elif schema_name == "simulation-event.schema.json":
        for signal_id, observation in document["observations"].items():
            require(signal_id == observation["signal_id"], "Observation map key disagrees with signal ID")
            require(document["observed_at"] == observation["observed_at"], "Synthetic observation/event timestamp mismatch")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("document", nargs="?", type=Path)
    parser.add_argument("--schema", help="Schema filename, required for a document")
    parser.add_argument("--ndjson", action="store_true", help="Read one document per line; enforce sequence/time ordering for simulation runs")
    parser.add_argument("--ac3-schema", type=Path, help="Optional original AC3 AgentCard schema for the integration card")
    args = parser.parse_args()
    schemas, registry = load_schemas()
    if args.document:
        if not args.schema:
            parser.error("--schema is required for a document")
        if args.ndjson:
            count, previous = 0, None
            with args.document.open(encoding="utf-8") as handle:
                for line in handle:
                    doc = json.loads(line, parse_constant=reject_nonfinite_constant)
                    validate_document(doc, args.schema, schemas, registry)
                    if args.schema == "simulation-event.schema.json" and previous is not None:
                        require(doc["run_id"] == previous["run_id"], "Mixed simulation runs in one NDJSON file")
                        require(doc["sequence"] == previous["sequence"] + 1, "Simulation sequence discontinuity")
                        require(doc["monotonic_ns"] > previous["monotonic_ns"], "Simulation clock must advance")
                    previous = doc
                    count += 1
            require(count > 0, "Empty NDJSON input")
            print(f"Validated {count} documents in {args.document}")
        else:
            validate_document(read_json(args.document), args.schema, schemas, registry)
            print(f"Validated {args.document}")
        return 0
    examples = SCHEMAS / "examples"
    index = read_json(examples / "index.json")
    for filename, schema_name in index.items():
        validate_document(read_json(examples / filename), schema_name, schemas, registry)
    if args.ac3_schema:
        card = ROOT / "agentcards" / "automotive" / "darbot-tuner.agent-card.json"
        original = read_json(args.ac3_schema)
        validators.validator_for(original)(original, format_checker=FORMAT_CHECKER).validate(read_json(card))
    print(f"Validated {len(schemas)} schemas, {len(index)} examples" + (" and original AC3 card" if args.ac3_schema else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
