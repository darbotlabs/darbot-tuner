//! Bounded natural-language selection of cached facts, not a model or diagnosis.
//! This module has no adapter, HTTP client, process, or vehicle-command access.

use std::collections::BTreeSet;

use chrono::{DateTime, Utc};
use serde_json::{json, Map, Value};

const CURRENT_LIMIT_MS: i64 = 30_000;
const TRANSMISSION: &[&str] = &[
    "transmission",
    "transmissions",
    "gear",
    "gears",
    "gearbox",
    "shifting",
    "shift",
    "converter",
    "slip",
    "10r80",
    "tcm",
    "prndl",
];
const BODY: &[&str] = &[
    "body", "bcm", "bdycm", "door", "doors", "light", "lights", "lighting", "lock", "locks",
    "window", "windows", "wiper", "wipers", "tire", "tires", "tpms",
];
const CONNECTION: &[&str] = &[
    "connection",
    "connected",
    "adapter",
    "bluetooth",
    "port",
    "protocol",
    "com",
];
const MODULE_NAMES: &[&str] = &[
    "pcm", "ecm", "tcm", "bcm", "bdycm", "abs", "apim", "ipc", "ddm", "pdm", "sccm", "pscm", "tccm",
];
const DIAGNOSIS: &[&str] = &[
    "healthy", "normal", "why", "cause", "fault", "problem", "diagnose", "fix", "good", "bad",
    "smooth", "slipping", "wrong", "safe", "safety", "health",
];

fn words(text: &str) -> Vec<String> {
    text.to_lowercase()
        .split(|character: char| !character.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_owned)
        .collect()
}

fn has_any(words: &[String], options: &[&str]) -> bool {
    words.iter().any(|word| options.contains(&word.as_str()))
}

fn phrase(query: &[String], text: &str) -> bool {
    let target = words(text);
    !target.is_empty() && query.windows(target.len()).any(|part| part == target)
}

fn definition_words(definition: &Value) -> Vec<String> {
    words(&format!(
        "{} {}",
        definition["id"].as_str().unwrap_or(""),
        definition["label"].as_str().unwrap_or("")
    ))
}

pub(super) fn capabilities() -> Value {
    json!({
        "available": true,
        "status": "implemented",
        "provider": "obd-bot-core",
        "implementation": "deterministic_native_status_query",
        "endpoint": "/api/analysis/summary",
        "compatibility_aliases": ["/api/nlweb/analyze", "/api/llm/analyze"],
        "nlweb_protocol_implemented": false,
        "mcp_protocol_implemented": false,
        "model_provider": null,
        "diagnostic_inference": false,
        "vehicle_requests": false,
        "external_data_transmission": false,
        "scopes": ["whole_vehicle_status", "connection", "modules", "transmission", "body", "selected_signals"],
        "examples": ["Show vehicle status", "Is the adapter connected?", "Show RPM and coolant temperature", "How is the transmission shifting?", "Show BCM status", "Which modules are reported?"],
        "reason": "Legacy route compatibility only. Queries select cached native evidence; this is not a Microsoft NLWeb server, LLM, diagnostic verdict, or source of missing vehicle data."
    })
}

pub(super) fn answer(
    message: &str,
    snapshot: &Value,
    definitions: &Value,
    native_capabilities: &Value,
    now: DateTime<Utc>,
) -> Value {
    let query = words(message);
    let definitions: Vec<&Value> = definitions.as_array().into_iter().flatten().collect();
    let transmission = has_any(&query, TRANSMISSION);
    let body = has_any(&query, BODY);
    let connection_only = has_any(&query, CONNECTION);
    let requested_modules: BTreeSet<&str> = query
        .iter()
        .map(String::as_str)
        .filter(|word| MODULE_NAMES.contains(word))
        .collect();
    let modules = has_any(&query, &["modules", "module", "topology", "network"])
        || !requested_modules.is_empty();
    let diagnosis = has_any(&query, DIAGNOSIS)
        || transmission
            && has_any(&query, &["how"])
            && has_any(&query, &["shifting", "look", "looks", "performing"]);
    let action = has_any(
        &query,
        &[
            "clear", "erase", "reset", "flash", "program", "disable", "enable", "unlock", "write",
        ],
    );
    let whole = query.is_empty()
        || [
            "vehicle status",
            "full status",
            "whole vehicle",
            "all sensors",
            "all signals",
            "all readings",
            "all telemetry",
            "everything",
            "overview",
        ]
        .iter()
        .any(|text| phrase(&query, text))
        || query == ["status"];
    let mut selected = BTreeSet::new();
    let mut recognized_words = BTreeSet::new();
    for word in [
        "show",
        "me",
        "the",
        "a",
        "an",
        "current",
        "latest",
        "live",
        "cached",
        "please",
        "what",
        "whats",
        "is",
        "are",
        "was",
        "were",
        "how",
        "does",
        "do",
        "my",
        "our",
        "this",
        "that",
        "of",
        "for",
        "from",
        "and",
        "or",
        "with",
        "on",
        "in",
        "to",
        "can",
        "you",
        "tell",
        "read",
        "reading",
        "readings",
        "data",
        "status",
        "look",
        "looks",
        "like",
        "full",
        "all",
        "whole",
        "vehicle",
        "car",
        "truck",
        "raptor",
        "ford",
        "sensors",
        "signals",
        "telemetry",
        "overview",
        "everything",
        "which",
        "reported",
        "available",
        "modules",
        "module",
        "topology",
        "network",
        "rpm",
        "revs",
        "tachometer",
        "mph",
        "kph",
        "kmh",
        "coolant",
        "temp",
        "temperature",
        "battery",
        "voltage",
        "fuel",
        "level",
        "throttle",
        "load",
        "speed",
        "engine",
        "road",
    ]
    .iter()
    .chain(TRANSMISSION)
    .chain(BODY)
    .chain(CONNECTION)
    .chain(MODULE_NAMES)
    .chain(DIAGNOSIS)
    {
        recognized_words.insert((*word).to_owned());
    }
    for definition in &definitions {
        let Some(id) = definition["id"].as_str() else {
            continue;
        };
        let label = definition["label"].as_str().unwrap_or("");
        let command = definition["legacy_command"].as_str().unwrap_or("");
        recognized_words.extend(definition_words(definition));
        recognized_words.extend(words(command));
        let alias = match id {
            "obd2.engine_speed" => {
                has_any(&query, &["rpm", "revs", "tachometer"]) || phrase(&query, "engine speed")
            }
            "obd2.vehicle_speed" => {
                has_any(&query, &["mph", "kph", "kmh"])
                    || has_any(&query, &["speed"]) && !phrase(&query, "engine speed")
            }
            "obd2.coolant_temperature" => has_any(&query, &["coolant"]),
            "obd2.control_module_voltage" => has_any(&query, &["battery", "voltage"]),
            "obd2.engine_load" => has_any(&query, &["load"]),
            "obd2.throttle_position" => has_any(&query, &["throttle"]),
            _ => false,
        };
        let scope = whole
            || transmission
                && (has_any(&definition_words(definition), TRANSMISSION)
                    || [
                        "obd2.engine_speed",
                        "obd2.vehicle_speed",
                        "obd2.engine_load",
                        "obd2.throttle_position",
                    ]
                    .contains(&id))
            || body && has_any(&definition_words(definition), BODY)
            || !requested_modules.is_empty()
                && snapshot["observations"][id]["module_id"]
                    .as_str()
                    .is_some_and(|module| {
                        words(module)
                            .iter()
                            .any(|word| requested_modules.contains(word.as_str()))
                    });
        let command_match = phrase(&query, command)
            && !(id == "obd2.vehicle_speed"
                && phrase(&query, "engine speed")
                && !phrase(&query, "vehicle speed")
                && !phrase(&query, "road speed"));
        if scope || alias || phrase(&query, id) || phrase(&query, label) || command_match {
            selected.insert(id.to_owned());
        }
    }
    let unmatched: BTreeSet<&str> = query
        .iter()
        .map(String::as_str)
        .filter(|word| !recognized_words.contains(*word))
        .collect();
    let recognized = !action
        && (whole || transmission || body || connection_only || modules || !selected.is_empty());
    if action || !recognized {
        selected.clear();
    }
    let interpretation = if action {
        "unsupported_operation"
    } else if !recognized {
        "unrecognized"
    } else if !unmatched.is_empty() {
        "partial"
    } else {
        "recognized"
    };
    let mut scopes = Vec::new();
    if whole {
        scopes.push("whole_vehicle_status");
    }
    if transmission {
        scopes.push("transmission");
    }
    if body {
        scopes.push("body");
    }
    if modules {
        scopes.push("modules");
    }
    if connection_only {
        scopes.push("connection");
    }
    if !selected.is_empty() && scopes.is_empty() {
        scopes.push("selected_signals");
    }

    let connected = snapshot["connection"]["vehicle_connected"].as_bool() == Some(true);
    let mut facts = Map::new();
    let mut observations = Map::new();
    let mut lines = Vec::new();
    if action {
        lines.push("This endpoint reports cached status only. No requested vehicle operation was executed.".to_owned());
    } else if !recognized {
        lines.push("I could not map this question to a supported status request. Try vehicle status, adapter connection, modules, transmission, BCM, or a registered signal name.".to_owned());
    } else {
        if interpretation == "partial" {
            lines.push(format!(
                "Only recognized status terms were interpreted; unmatched terms: {}.",
                unmatched.iter().copied().collect::<Vec<_>>().join(", ")
            ));
        }
        lines.push(format!(
            "Cached connection: {} / adapter {} / protocol {}.",
            snapshot["connection"]["state"]
                .as_str()
                .unwrap_or("unknown"),
            snapshot["connection"]["adapter_id"]
                .as_str()
                .unwrap_or("not reported"),
            snapshot["connection"]["protocol"]
                .as_str()
                .unwrap_or("not reported")
        ));
    }
    for id in &selected {
        let Some(definition) = definitions
            .iter()
            .find(|definition| definition["id"].as_str() == Some(id.as_str()))
        else {
            continue;
        };
        let source = &snapshot["observations"][id];
        let age_ms = source["observed_at"]
            .as_str()
            .and_then(|value| DateTime::parse_from_rfc3339(value).ok())
            .map(|value| now.signed_duration_since(value).num_milliseconds());
        let source_quality = source["quality"].as_str().unwrap_or("unavailable");
        let fresh = age_ms.is_some_and(|age| (-5000..=CURRENT_LIMIT_MS).contains(&age));
        let readable = connected
            && source_quality == "live"
            && fresh
            && !source["value"].is_null()
            && source["source_id"].as_str().is_some();
        let quality = if !connected {
            "unavailable"
        } else if source_quality == "live" && !fresh {
            "stale"
        } else if source_quality == "live" && !readable {
            "unavailable"
        } else {
            source_quality
        };
        let reason = if !connected {
            Some("Vehicle connection is not currently verified".to_owned())
        } else if source_quality == "live" && !fresh {
            Some(
                "Observation time is missing, invalid, in the future, or older than 30 seconds"
                    .to_owned(),
            )
        } else if source_quality == "live" && !readable {
            Some("Observation value or source identity is missing".to_owned())
        } else {
            source["reason"].as_str().map(str::to_owned)
        };
        let evidence = json!({
            "signal_id": id, "label": definition["label"],
            "value": if readable { source["value"].clone() } else { Value::Null },
            "unit": source.get("unit").unwrap_or(&definition["unit"]),
            "quality": quality, "source_quality": source_quality, "reason": reason,
            "timestamp": source["observed_at"], "observed_at": source["observed_at"], "age_ms": age_ms,
            "source_id": source["source_id"], "module_id": source["module_id"],
            "raw_hex": source["raw_hex"], "provenance": source["provenance"],
            "state": source["state"],
            "source_path": format!("observations[{}]", json!(id)),
            "definition": definition,
        });
        let label = definition["label"].as_str().unwrap_or(id);
        if readable {
            let display_value = if source["state"]["kind"] == "enumeration" {
                source["state"]["label"]
                    .as_str()
                    .map(|label| format!("{label} (code {})", source["state"]["raw"]))
                    .unwrap_or_else(|| {
                        format!("unknown enumeration code {}", source["state"]["raw"])
                    })
            } else if source["state"]["kind"] == "boolean" {
                format!(
                    "{} (raw {})",
                    source["state"]["value"], source["state"]["raw"]
                )
            } else {
                evidence["value"].to_string()
            };
            lines.push(format!(
                "- {label}: {} {} (observed {}; source {}; module {}).",
                display_value,
                evidence["unit"].as_str().unwrap_or(""),
                evidence["observed_at"].as_str().unwrap_or("not reported"),
                evidence["source_id"].as_str().unwrap_or("not reported"),
                evidence["module_id"].as_str().unwrap_or("not attributed")
            ));
            if source["provenance"]["validated_against_vehicle"] == false {
                lines.push("  Decoder definition is source-attributed but not validated against this vehicle/calibration.".into());
            }
            let key = definition["legacy_command"]
                .as_str()
                .filter(|value| !value.is_empty())
                .unwrap_or(id);
            let key = if facts.contains_key(key) {
                id.as_str()
            } else {
                key
            };
            facts.insert(key.to_owned(), evidence.clone());
        } else {
            lines.push(format!(
                "- {label}: {quality}{}.",
                reason
                    .as_deref()
                    .map(|value| format!(" / {value}"))
                    .unwrap_or_default()
            ));
        }
        observations.insert(id.clone(), evidence);
    }
    let module_ids: BTreeSet<&str> = snapshot["observations"]
        .as_object()
        .into_iter()
        .flat_map(|map| map.values())
        .filter_map(|observation| observation["module_id"].as_str())
        .filter(|module| {
            requested_modules.is_empty()
                || words(module)
                    .iter()
                    .any(|word| requested_modules.contains(word.as_str()))
        })
        .collect();
    let mut gaps = Vec::new();
    if recognized && (whole || modules || body || transmission) {
        for capability in native_capabilities.as_array().into_iter().flatten() {
            let id = capability["id"].as_str().unwrap_or("");
            if (id.starts_with("fobd.")
                || whole && ["uds", "j2534", "can.raw_capture", "can.isotp"].contains(&id))
                && capability["implementation"].as_str() != Some("implemented")
            {
                gaps.push(capability.clone());
            }
        }
        if modules || whole {
            lines.push(if module_ids.is_empty() {
                "No physical module identities are attributed in the cached observations. Generic OBD connectivity is not a full module scan.".to_owned()
            } else { format!("Module IDs present in cached observations: {}. This is not proof of an exhaustive topology scan.", module_ids.iter().copied().collect::<Vec<_>>().join(", ")) });
        }
        if transmission {
            lines.push("Transmission context is not a shift-quality assessment. Gear, temperature, converter slip, shift timing and drive mode require their own verified signals; engine RPM and road speed do not substitute for them.".to_owned());
        }
        if body {
            lines.push("Body/BCM status requires individually decoded module signals. Generic engine telemetry does not report door, lock, lighting, window or wiper states.".to_owned());
        }
        for gap in &gaps {
            lines.push(format!(
                "Coverage gap: {} / {}.",
                gap["label"].as_str().unwrap_or("unimplemented capability"),
                gap["reason"]
                    .as_str()
                    .unwrap_or("No implementation evidence")
            ));
        }
    }
    if recognized && !selected.is_empty() && facts.is_empty() {
        lines.push("No current validated readings match this request.".to_owned());
    }
    if diagnosis {
        lines.push("This request also asks for interpretation or diagnosis, which this status endpoint does not perform.".to_owned());
    }
    lines.push("No diagnostic inference, vehicle request, or vehicle-setting change was made. Values retain their reported source units.".to_owned());
    json!({
        "provider": "obd-bot-core", "kind": "observed_telemetry_summary",
        "implementation": "deterministic_native_status_query",
        "message": message, "timestamp": snapshot["generated_at"],
        "interpretation": {"status": interpretation, "understood": interpretation == "recognized", "scopes": scopes,
            "unmatched_terms": unmatched, "diagnosis_requested": diagnosis},
        "diagnostic_inference": false, "model_provider": null, "nlweb_protocol_implemented": false,
        "vehicle_requests": false, "external_data_transmission": false,
        "connection": snapshot["connection"], "module_ids_in_observations": module_ids,
        "requested_module_names": requested_modules,
        "complete_module_inventory": false, "full_vehicle_status_verified": false,
        "facts": facts, "observations": observations, "coverage_gaps": gaps,
        "summary": lines.join("\n")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture() -> (Value, Value, Value, DateTime<Utc>) {
        let now = "2026-11-02T23:00:00Z".parse().unwrap();
        let snapshot = json!({"schema_version":"2.0","generated_at":"2026-11-02T23:00:00Z",
        "connection":{"state":"connected","vehicle_connected":true,"adapter_id":"serial:COM3","protocol":"can"},
        "observations":{
            "obd2.engine_speed":{"value":1500.0,"unit":"revolutions_per_minute","quality":"live","observed_at":"2026-11-02T22:59:59Z","source_id":"serial:COM3","module_id":null,"raw_hex":"410C1770"},
            "obd2.vehicle_speed":{"value":40.0,"unit":"kilometer_per_hour","quality":"live","observed_at":"2026-11-02T22:59:59Z","source_id":"serial:COM3","module_id":null},
            "obd2.coolant_temperature":{"value":90.0,"unit":"degree_Celsius","quality":"live","observed_at":"2026-11-02T22:59:59Z","source_id":"serial:COM3","module_id":null}
        }});
        let definitions = json!([
            {"id":"obd2.engine_speed","label":"Engine speed","legacy_command":"RPM"},
            {"id":"obd2.vehicle_speed","label":"Vehicle speed","legacy_command":"SPEED"},
            {"id":"obd2.coolant_temperature","label":"Coolant temperature","legacy_command":"COOLANT_TEMP"}
        ]);
        let capabilities = json!([{"id":"fobd.enhanced_diagnostics","label":"Ford enhanced-module diagnostics","implementation":"not_implemented","reason":"No verified Ford module decoder"}]);
        (snapshot, definitions, capabilities, now)
    }

    #[test]
    fn selected_signals_keep_provenance_without_unrequested_facts() {
        let (snapshot, definitions, capabilities, now) = fixture();
        let result = answer(
            "Show RPM and coolant temperature",
            &snapshot,
            &definitions,
            &capabilities,
            now,
        );
        assert_eq!(result["interpretation"]["status"], "recognized");
        assert_eq!(result["facts"].as_object().unwrap().len(), 2);
        assert!(result["facts"].get("SPEED").is_none());
        assert_eq!(result["facts"]["RPM"]["source_id"], "serial:COM3");
        assert_eq!(result["facts"]["RPM"]["raw_hex"], "410C1770");
        assert_eq!(result["diagnostic_inference"], false);
    }

    #[test]
    fn unknown_or_write_request_never_claims_understanding_or_execution() {
        let (snapshot, definitions, capabilities, now) = fixture();
        for query in ["tell me a joke", "clear codes"] {
            let result = answer(query, &snapshot, &definitions, &capabilities, now);
            assert_eq!(result["interpretation"]["understood"], false);
            assert!(result["facts"].as_object().unwrap().is_empty());
            assert_eq!(result["vehicle_requests"], false);
        }
    }

    #[test]
    fn transmission_request_reports_context_and_gaps_not_gear_or_diagnosis() {
        let (snapshot, definitions, capabilities, now) = fixture();
        let result = answer(
            "How does transmission shifting look?",
            &snapshot,
            &definitions,
            &capabilities,
            now,
        );
        assert_eq!(result["interpretation"]["status"], "recognized");
        assert_eq!(result["facts"].as_object().unwrap().len(), 2);
        assert_eq!(result["coverage_gaps"].as_array().unwrap().len(), 1);
        assert_eq!(result["full_vehicle_status_verified"], false);
        assert!(result["summary"]
            .as_str()
            .unwrap()
            .contains("not a shift-quality assessment"));
    }

    #[test]
    fn body_and_module_queries_do_not_invent_physical_modules() {
        let (snapshot, definitions, capabilities, now) = fixture();
        let result = answer(
            "Show BCM module status",
            &snapshot,
            &definitions,
            &capabilities,
            now,
        );
        assert!(result["facts"].as_object().unwrap().is_empty());
        assert!(result["module_ids_in_observations"]
            .as_array()
            .unwrap()
            .is_empty());
        assert_eq!(result["complete_module_inventory"], false);
        assert!(!result["coverage_gaps"].as_array().unwrap().is_empty());
    }

    #[test]
    fn stale_disconnected_and_unattributed_source_values_are_not_current_facts() {
        let (mut snapshot, definitions, capabilities, now) = fixture();
        snapshot["observations"]["obd2.engine_speed"]["observed_at"] =
            json!("2026-11-02T22:59:00Z");
        let result = answer("RPM", &snapshot, &definitions, &capabilities, now);
        assert!(result["facts"].as_object().unwrap().is_empty());
        assert_eq!(
            result["observations"]["obd2.engine_speed"]["quality"],
            "stale"
        );
        snapshot["connection"]["vehicle_connected"] = json!(false);
        let result = answer("speed", &snapshot, &definitions, &capabilities, now);
        assert!(result["facts"].as_object().unwrap().is_empty());
        snapshot["connection"]["vehicle_connected"] = json!(true);
        snapshot["observations"]["obd2.vehicle_speed"]["source_id"] = Value::Null;
        let result = answer("speed", &snapshot, &definitions, &capabilities, now);
        assert!(result["facts"].as_object().unwrap().is_empty());
    }

    #[test]
    fn partial_terms_are_explicit_and_no_protocol_or_model_is_claimed() {
        let (snapshot, definitions, capabilities, now) = fixture();
        let result = answer(
            "RPM and unicorns",
            &snapshot,
            &definitions,
            &capabilities,
            now,
        );
        assert_eq!(result["interpretation"]["status"], "partial");
        assert_eq!(result["interpretation"]["understood"], false);
        assert_eq!(result["nlweb_protocol_implemented"], false);
        assert!(result["model_provider"].is_null());
        assert_eq!(result["facts"].as_object().unwrap().len(), 1);
    }

    #[test]
    fn engine_speed_is_not_mistaken_for_vehicle_speed() {
        let (snapshot, definitions, capabilities, now) = fixture();
        let result = answer("engine speed", &snapshot, &definitions, &capabilities, now);
        assert_eq!(result["facts"].as_object().unwrap().len(), 1);
        assert!(result["facts"].get("RPM").is_some());
    }

    #[test]
    fn named_module_query_requires_real_module_attribution() {
        let (snapshot, definitions, capabilities, now) = fixture();
        let result = answer(
            "Show PCM status",
            &snapshot,
            &definitions,
            &capabilities,
            now,
        );
        assert_eq!(result["interpretation"]["status"], "recognized");
        assert_eq!(result["requested_module_names"], json!(["pcm"]));
        assert!(result["facts"].as_object().unwrap().is_empty());
        assert!(result["module_ids_in_observations"]
            .as_array()
            .unwrap()
            .is_empty());
    }

    #[test]
    fn shift_timing_status_is_not_a_diagnostic_question() {
        let (snapshot, definitions, capabilities, now) = fixture();
        let result = answer(
            "Show transmission shift timing",
            &snapshot,
            &definitions,
            &capabilities,
            now,
        );
        assert_eq!(result["interpretation"]["diagnosis_requested"], false);
        assert_eq!(super::capabilities()["nlweb_protocol_implemented"], false);
        assert_eq!(super::capabilities()["mcp_protocol_implemented"], false);
    }
}
