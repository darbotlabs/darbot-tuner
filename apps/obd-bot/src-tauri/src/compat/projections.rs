use obd_bot_core::{
    AdapterDescriptor, ConnectionStatus, DiagnosticReport, RecordingStatus, SignalDefinition,
    TelemetrySnapshot,
};
use serde_json::{json, Map, Value};

pub(super) const COVERAGE: &str = "generic_obd2_powertrain_only";

pub(super) fn connection(status: &ConnectionStatus, adapters: &[AdapterDescriptor]) -> Value {
    connection_value(&json!(status), adapters)
}

fn connection_value(status: &Value, adapters: &[AdapterDescriptor]) -> Value {
    let connected = status["vehicle_connected"].as_bool().unwrap_or(false);
    let device = adapters
        .iter()
        .map(|adapter| json!(adapter))
        .find(|adapter| !status["adapter_id"].is_null() && adapter["id"] == status["adapter_id"]);
    json!({
        "connected": connected,
        "vehicle_connected": connected,
        "status": if connected { "connected" } else { "disconnected" },
        "state": status["state"],
        "port": if connected { device.as_ref().map(|device| device["port_name"].clone()) } else { None },
        "protocol": status["protocol"],
        "adapter_status": status["state"],
        "adapter_id": status["adapter_id"],
        "device": device,
        "error": status["error"],
        "updated_at": status["updated_at"],
        "runtime": "rust",
        "provider": "obd-bot-core"
    })
}

pub(super) fn snapshot(
    snapshot: &TelemetrySnapshot,
    definitions: &[SignalDefinition],
    adapters: &[AdapterDescriptor],
    profile: &str,
) -> Value {
    let native = json!(snapshot);
    let definitions: Vec<Value> = definitions
        .iter()
        .map(|definition| json!(definition))
        .collect();
    snapshot_value(&native, &definitions, adapters, profile)
}

fn snapshot_value(
    native: &Value,
    definitions: &[Value],
    adapters: &[AdapterDescriptor],
    profile: &str,
) -> Value {
    let connected = native["connection"]["vehicle_connected"].as_bool() == Some(true);
    let supported_ids = native["supported_signal_ids"].as_array();
    let mut supported_commands = Vec::new();
    let mut samples = Map::new();
    let mut errors = Map::new();
    for definition in definitions {
        let (Some(id), Some(command)) = (
            definition["id"].as_str(),
            definition["legacy_command"].as_str(),
        ) else {
            continue;
        };
        let supported =
            supported_ids.is_some_and(|ids| ids.iter().any(|value| value.as_str() == Some(id)));
        if supported {
            supported_commands.push(command.to_owned());
        }
        let observation = &native["observations"][id];
        let quality = observation["quality"].as_str().unwrap_or(if !connected {
            "unavailable"
        } else if supported {
            "no_data"
        } else {
            "unsupported"
        });
        let is_live = connected
            && quality == "live"
            && !observation["observed_at"].is_null()
            && !observation["value"].is_null();
        let reason = observation["reason"].as_str().unwrap_or(if !connected {
            "No validated native vehicle connection"
        } else if !supported {
            "This signal has not been reported supported by the active vehicle"
        } else {
            "No current observation is available"
        });
        samples.insert(
            command.to_owned(),
            json!({
                "value": if is_live { observation["value"].clone() } else { Value::Null },
                "unit": observation.get("unit").filter(|unit| !unit.is_null()).unwrap_or(&definition["unit"]),
                "timestamp": observation["observed_at"],
                "observed_at": observation["observed_at"],
                "signal_id": id,
                "source_id": observation["source_id"],
                "module_id": observation["module_id"],
                "quality": quality,
                "reason": if is_live { Value::Null } else { json!(reason) },
                "retained_value": if is_live { Value::Null } else { observation["value"].clone() },
                "raw_hex": observation["raw_hex"],
                "mode": definition["mode"],
                "pid": definition["pid"]
            }),
        );
        if !is_live {
            errors.insert(command.to_owned(), json!(format!("{quality}: {reason}")));
        }
    }
    supported_commands.sort();
    supported_commands.dedup();
    let connection = connection_value(&native["connection"], adapters);
    let obd = json!({
        "available": connected,
        "status": if connected { "connected" } else { "disconnected" },
        "provider": "obd-bot-core",
        "source": "obd-bot-core",
        "timestamp": native["generated_at"],
        "connection": connection,
        "query_scope": "cached_native_observations",
        "reason": if connected { Value::Null } else {
            native["connection"]["error"].as_str().map_or_else(
                || json!("No validated native OBD-II vehicle connection"),
                |reason| json!(reason))
        },
        "supported_commands": supported_commands,
        "excluded_commands": ["CLEAR_DTC"],
        "samples": samples,
        "errors": errors
    });
    let mut ford = fobd_snapshot(&obd);
    let enhanced = enhanced_stream(native, definitions, false);
    ford["samples"] = enhanced["samples"].clone();
    ford["enhanced_observations_available"] = enhanced["available"].clone();
    ford["enhanced_coverage"] = enhanced["reason"].clone();
    json!({
        "schema_version": "1.0",
        "native_schema_version": native["schema_version"],
        "timestamp": native["generated_at"],
        "profile": profile,
        "runtime": "rust",
        "acquisition": "cached_native_observations",
        "streams": {
            "obd2": obd,
            "fobd": ford,
            "canbus": unavailable_stream("canbus", "Raw CAN interface discovery and monitoring are not implemented in the native engine"),
            "bcm": enhanced_stream(native, definitions, true)
        }
    })
}

fn enhanced_stream(native: &Value, definitions: &[Value], body: bool) -> Value {
    let connected = native["connection"]["vehicle_connected"].as_bool() == Some(true);
    let mut samples = Map::new();
    let mut available = false;
    for definition in definitions {
        let Some(id) = definition["id"].as_str() else {
            continue;
        };
        if definition["request"]["kind"] != "ford_did" || id.starts_with("fobd.bcm.") != body {
            continue;
        }
        let observation = &native["observations"][id];
        let live = connected && observation["quality"] == "live" && !observation["value"].is_null();
        available |= live;
        samples.insert(id.replace(['.', '/'], "_"), json!({
            "value": if live { observation["value"].clone() } else { Value::Null },
            "retained_value": if live { Value::Null } else { observation["value"].clone() },
            "unit": definition["unit"], "label": definition["label"],
            "timestamp": observation["observed_at"], "observed_at": observation["observed_at"],
            "signal_id": id, "source_id": observation["source_id"], "module_id": observation["module_id"],
            "source_path": format!("observations[{}]", json!(id)), "request": definition["request"],
            "quality": observation["quality"], "reason": observation["reason"],
            "raw_hex": observation["raw_hex"], "state": observation["state"],
            "provenance": observation["provenance"]
        }));
    }
    json!({"available": available, "status": if available {"partial"} else {"unavailable"},
        "provider": "obd-bot-core / source-attributed Ford reads", "samples": samples,
        "automatic_acquisition": false, "complete_module_inventory": false,
        "reason": "Catalog-scoped read results only; F-150 captures do not establish Raptor calibration applicability or full module coverage"})
}

pub(super) fn unavailable_stream(provider: &str, reason: &str) -> Value {
    json!({
        "available": false,
        "status": "unavailable",
        "implementation": "not_implemented",
        "provider": provider,
        "reason": reason,
        "timestamp": null,
        "samples": {},
        "errors": {}
    })
}

pub(super) fn fobd_snapshot(obd: &Value) -> Value {
    let available = obd["connection"]["connected"].as_bool() == Some(true);
    json!({
        "schema_version": "1.0",
        "provider": "fobd",
        "implementation": "native_compatibility_projection",
        "timestamp": obd["timestamp"],
        "available": available,
        "status": if available { "connected" } else { "unavailable" },
        "mode": "read_only",
        "coverage": COVERAGE,
        "reason": if available { Value::Null } else { obd["reason"].clone() },
        "topology": {
            "module": "obd2_powertrain",
            "ford_enhanced": false,
            "discovery": "logical_generic_powertrain_projection"
        },
        "modules": if available { json!({
            "obd2_powertrain": {
                "provider": "obd-bot-core",
                "protocol": obd["connection"]["protocol"],
                "timestamp": obd["timestamp"],
                "samples": obd["samples"],
                "errors": obd["errors"],
                "supported_commands": obd["supported_commands"]
            }
        }) } else { json!({}) }
    })
}

pub(super) fn logging(status: &RecordingStatus, profile: &str) -> Value {
    let status = json!(status);
    json!({
        "running": status["recording"],
        "session_id": status["session_id"],
        "path": status["session_id"].as_str().map(|id| format!("/api/v1/recordings/{id}")),
        "records_written": status["sample_count"],
        "last_error": status["error"],
        "started_at": status["started_at"],
        "profile": profile,
        "interval_seconds": status["interval_ms"].as_f64().map(|interval| interval / 1000.0),
        "format": "native_semantic_recording",
        "acquisition": "cached_native_observations"
    })
}

pub(super) fn vehicle_details(report: &DiagnosticReport, adapters: &[AdapterDescriptor]) -> Value {
    let report = json!(report);
    let mut samples = Map::new();
    for (command, field) in [
        ("VIN", "vin"),
        ("ECU_NAME", "ecu_name"),
        ("CALIBRATION_ID", "calibration_ids"),
        ("CVN", "calibration_verification_numbers"),
        ("OBD_COMPLIANCE", "obd_compliance"),
        ("FUEL_TYPE", "fuel_type"),
        ("ELM_VERSION", "adapter_description"),
        ("ELM_VOLTAGE", "adapter_voltage"),
    ] {
        let value = &report["vehicle"][field];
        let is_missing =
            value.is_null() || value.as_array().is_some_and(|values| values.is_empty());
        samples.insert(
            command.to_owned(),
            json!({
                "value": if is_missing { Value::Null } else { value.clone() },
                "unit": if field == "adapter_voltage" { json!("volt") } else { Value::Null },
                "timestamp": if is_missing { Value::Null } else { report["observed_at"].clone() },
                "timestamp_kind": "diagnostic_report",
                "quality": if is_missing { "unavailable" } else { "live" }
            }),
        );
    }
    let errors: Map<String, Value> = report["errors"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|error| {
            Some((
                error["target"].as_str()?.to_owned(),
                json!({
                    "code": error["code"],
                    "message": error["message"]
                }),
            ))
        })
        .collect();
    json!({
        "source": "obd-bot-core",
        "timestamp": report["observed_at"],
        "connection": connection_value(&report["connection"], adapters),
        "samples": samples,
        "errors": errors,
        "vehicle": report["vehicle"],
        "readiness": report["readiness"],
        "trouble_codes": report["trouble_codes"],
        "coverage": COVERAGE,
        "excluded_commands": ["CLEAR_DTC"]
    })
}

pub(super) fn dtcs(report: &DiagnosticReport, status: &str) -> Value {
    dtcs_value(&json!(report), status)
}

fn dtcs_value(report: &Value, status: &str) -> Value {
    let target = match status {
        "pending" => "pending_dtc",
        "permanent" => "permanent_dtc",
        _ => "stored_dtc",
    };
    let error = report["errors"]
        .as_array()
        .into_iter()
        .flatten()
        .find(|error| error["target"].as_str() == Some(target));
    let available =
        report["connection"]["vehicle_connected"].as_bool() == Some(true) && error.is_none();
    let codes: Vec<Value> = report["trouble_codes"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|code| code["status"].as_str() == Some(status))
        .map(|code| json!([code["code"], code["description"]]))
        .collect();
    json!({
        "schema_version": "1.0",
        "provider": "fobd",
        "source": "obd-bot-core",
        "timestamp": report["observed_at"],
        "available": available,
        "status": if available { "ok" } else { "unavailable" },
        "coverage": "generic_emissions_powertrain_only",
        "module": "obd2_powertrain",
        "dtc_status": status,
        "dtcs": if available { json!(codes) } else { Value::Null },
        "connection": report["connection"],
        "reason": if available { Value::Null } else {
            error.map(|error| error["message"].clone())
                .unwrap_or_else(|| json!("No validated native vehicle connection"))
        },
        "error": error,
        "diagnostic_inference": false
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn schema_one_uses_definitions_and_preserves_zero_without_freshening_samples() {
        let native = json!({
            "schema_version": "2.0",
            "generated_at": "2026-11-02T03:00:00Z",
            "connection": {"vehicle_connected": true, "state": "connected"},
            "supported_signal_ids": ["semantic.not_a_legacy_label", "semantic.stale"],
            "observations": {
                "semantic.not_a_legacy_label": {
                    "value": 0.0, "unit": "percent", "quality": "live",
                    "observed_at": "2026-11-02T02:59:58Z", "source_id": "serial:actual"
                },
                "semantic.stale": {
                    "value": 27.0, "unit": "percent", "quality": "stale",
                    "observed_at": "2026-11-02T02:55:00Z", "reason": "Connection lost"
                }
            }
        });
        let definitions = [
            json!({"id":"semantic.not_a_legacy_label","legacy_command":"THROTTLE_POS"}),
            json!({"id":"semantic.stale","legacy_command":"ENGINE_LOAD"}),
            json!({"id":"semantic.missing","legacy_command":"MAF"}),
        ];
        let projected = snapshot_value(&native, &definitions, &[], "live");
        let samples = &projected["streams"]["obd2"]["samples"];
        assert_eq!(samples["THROTTLE_POS"]["value"], 0.0);
        assert_eq!(samples["THROTTLE_POS"]["timestamp"], "2026-11-02T02:59:58Z");
        assert!(samples["ENGINE_LOAD"]["value"].is_null());
        assert_eq!(samples["ENGINE_LOAD"]["retained_value"], 27.0);
        assert!(samples["MAF"]["value"].is_null());
        assert!(samples["MAF"]["timestamp"].is_null());
        assert_eq!(samples["MAF"]["quality"], "unsupported");
        assert_eq!(
            projected["streams"]["fobd"]["topology"]["ford_enhanced"],
            false
        );
    }

    #[test]
    fn adapter_state_alone_never_projects_a_vehicle_connection() {
        let status = json!({"state":"connected","adapter_id":"adapter","vehicle_connected":false});
        assert_eq!(connection_value(&status, &[])["connected"], false);
    }

    #[test]
    fn unavailable_dtc_modes_are_not_projected_as_successful_empty_scans() {
        let report = json!({
            "observed_at": "2026-11-02T03:00:00Z",
            "connection": {"vehicle_connected": true},
            "trouble_codes": [],
            "errors": [{
                "target": "permanent_dtc",
                "code": "unsupported",
                "message": "Permanent-code mode is unsupported"
            }]
        });
        let stored = dtcs_value(&report, "stored");
        assert_eq!(stored["available"], true);
        assert_eq!(stored["dtcs"], json!([]));
        let permanent = dtcs_value(&report, "permanent");
        assert_eq!(permanent["available"], false);
        assert!(permanent["dtcs"].is_null());
        assert_eq!(permanent["error"]["code"], "unsupported");
    }
}
