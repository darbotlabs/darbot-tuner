//! Evidence-only cached status and recording analysis; no transport or model calls.
use crate::{
    EngineError, ErrorCode, ObservationQuality, RecordedSession, SignalDefinition,
    SignalObservation, TelemetrySnapshot,
};
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Serialize)]
pub struct StatusFact {
    pub observation_pointer: String,
    pub observation: SignalObservation,
}

#[derive(Debug, Serialize)]
pub struct StatusAnswer {
    pub interpretation: &'static str,
    pub scope: String,
    pub summary: String,
    pub facts: Vec<StatusFact>,
    pub observed_response_module_ids: BTreeSet<String>,
    pub exhaustive_module_scan: bool,
    pub missing_implementations: Vec<&'static str>,
    pub vehicle_queries_issued: u32,
    pub nlweb_protocol_implemented: bool,
}

pub fn status_query(
    snapshot: &TelemetrySnapshot,
    definitions: &[SignalDefinition],
    question: &str,
) -> Result<StatusAnswer, EngineError> {
    if question.len() > 2048 {
        return Err(EngineError::new(
            ErrorCode::InvalidInput,
            "Status question exceeds 2048 bytes",
        ));
    }
    let query = question.to_lowercase();
    let words: BTreeSet<_> = query
        .split(|c: char| !c.is_alphanumeric())
        .filter(|s| !s.is_empty())
        .collect();
    let has = |terms: &[&str]| terms.iter().any(|term| words.contains(term));
    let write_request = has(&[
        "clear", "erase", "program", "flash", "unlock", "disable", "reset", "write",
    ]);
    let transmission = has(&[
        "transmission",
        "gear",
        "gears",
        "converter",
        "slip",
        "shifting",
        "shift",
        "tcm",
    ]);
    let body = has(&[
        "body", "bcm", "door", "doors", "lock", "locks", "lights", "tires", "battery",
    ]);
    let connection = has(&["connection", "connected", "adapter", "bluetooth"]);
    let modules = has(&["modules", "module", "topology"]);
    let all = query.trim().is_empty()
        || has(&["all", "vehicle", "everything"])
        || (!transmission && !body && !connection && !modules && has(&["status", "summary"]));
    let scope = if all {
        "vehicle"
    } else if transmission && body {
        "transmission_and_body"
    } else if transmission {
        "transmission"
    } else if body {
        "body"
    } else if connection {
        "connection"
    } else if modules {
        "observed_modules"
    } else {
        "matched_signals"
    };
    let ids: BTreeSet<_> = definitions
        .iter()
        .filter(|definition| {
            all || transmission && definition.id.starts_with("fobd.transmission.")
                || body && definition.id.starts_with("fobd.bcm.")
                || !transmission
                    && !body
                    && !connection
                    && !modules
                    && (query.contains(&definition.id)
                        || query.contains(&definition.label.to_lowercase())
                        || has(&["rpm"]) && definition.id == "obd2.engine_speed"
                        || has(&["mph", "speed"]) && definition.id == "obd2.vehicle_speed")
        })
        .map(|definition| definition.id.as_str())
        .collect();
    let facts = if write_request {
        Vec::new()
    } else {
        snapshot
            .observations
            .iter()
            .filter(|(id, _)| ids.contains(id.as_str()))
            .map(|(id, observation)| StatusFact {
                observation_pointer: crate::observation_pointer(id),
                observation: observation.clone(),
            })
            .collect::<Vec<_>>()
    };
    let mut missing = Vec::new();
    if transmission || all {
        missing.extend([
            "Vehicle/calibration-qualified transmission definitions",
            "Converter slip and input/output shaft-speed definitions",
            "Measured shift-event timing and detected drive mode",
        ]);
    }
    if body || all {
        missing.push("Full body status bitfields and qualified bus routing");
    }
    if modules || all {
        missing.push("Exhaustive physical module identification and topology");
    }
    let interpretation = if write_request {
        "operation_not_performed"
    } else if facts.is_empty() && !connection && !modules && !transmission && !body && !all {
        "unrecognized"
    } else {
        "bounded_cached_fact_selection"
    };
    let mut lines = vec![format!(
        "Cached {scope} status at {}. Vehicle connected: {}.",
        snapshot.generated_at.to_rfc3339(),
        snapshot.connection.vehicle_connected
    )];
    for fact in &facts {
        let obs = &fact.observation;
        let current = snapshot.connection.vehicle_connected
            && obs.quality == ObservationQuality::Live
            && obs
                .observed_at
                .is_some_and(|stamp| stamp <= snapshot.generated_at)
            && obs.value.is_some_and(f64::is_finite);
        if current {
            lines.push(format!(
                "{}: {} {}{}",
                obs.signal_id,
                obs.value.unwrap(),
                obs.unit.as_deref().unwrap_or(""),
                obs.state
                    .as_ref()
                    .map(|state| format!(" ({state:?})"))
                    .unwrap_or_default()
            ));
        } else {
            lines.push(format!(
                "{}: {:?}; {}",
                obs.signal_id,
                obs.quality,
                obs.reason
                    .as_deref()
                    .unwrap_or("No current verified reading")
            ));
        }
    }
    if interpretation == "unrecognized" {
        lines.push("Question not recognized; no answer was inferred.".into());
    }
    if write_request {
        lines.push(
            "No vehicle operation was performed. This endpoint only selects cached facts.".into(),
        );
    }
    lines.extend(
        missing
            .iter()
            .map(|item| format!("Missing implementation/qualification: {item}.")),
    );
    lines.push(
        "Deterministic native fact selection, not an LLM, NLWeb, diagnosis or new vehicle query."
            .into(),
    );
    let modules = snapshot
        .observations
        .values()
        .chain(snapshot.module_observations.values().flatten())
        .filter(|obs| obs.raw_hex.is_some() && obs.observed_at.is_some())
        .filter_map(|obs| obs.module_id.clone())
        .collect();
    Ok(StatusAnswer {
        interpretation,
        scope: scope.into(),
        summary: lines.join("\n"),
        facts,
        observed_response_module_ids: modules,
        exhaustive_module_scan: false,
        missing_implementations: missing,
        vehicle_queries_issued: 0,
        nlweb_protocol_implemented: false,
    })
}

#[derive(Default, Debug, Serialize)]
pub struct RecordedSignalStats {
    pub signal_id: String,
    pub module_id: Option<String>,
    pub unique_samples: usize,
    pub usable_snapshot_occurrences: usize,
    pub minimum_value: Option<f64>,
    pub maximum_value: Option<f64>,
    pub median_cached_age_ms: Option<u64>,
    pub p95_cached_age_ms: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct RecordingAnalysis {
    pub session_id: String,
    pub snapshot_count: usize,
    pub signals: Vec<RecordedSignalStats>,
    pub limitations: &'static str,
}

pub fn analyze_recording(session: &RecordedSession) -> RecordingAnalysis {
    type ResponderKey = (String, Option<String>);
    type TimedReadings<'a> = Vec<(&'a SignalObservation, u64)>;
    let mut groups: BTreeMap<ResponderKey, TimedReadings<'_>> = BTreeMap::new();
    for snapshot in &session.snapshots {
        // Use actual responder rows when present; don't count the dashboard alias twice.
        for (id, selected) in &snapshot.observations {
            let observations = snapshot
                .module_observations
                .get(id)
                .filter(|items| !items.is_empty())
                .map(|items| items.as_slice())
                .unwrap_or(std::slice::from_ref(selected));
            for observation in observations {
                let rows = groups
                    .entry((id.clone(), observation.module_id.clone()))
                    .or_default();
                if !matches!(
                    observation.quality,
                    ObservationQuality::Live | ObservationQuality::Recorded
                ) || !observation.value.is_some_and(f64::is_finite)
                {
                    continue;
                }
                let Some(stamp) = observation.observed_at else {
                    continue;
                };
                let age = snapshot
                    .generated_at
                    .signed_duration_since(stamp)
                    .num_milliseconds();
                if let Ok(age) = u64::try_from(age) {
                    rows.push((observation, age));
                }
            }
        }
    }
    let signals = groups
        .into_iter()
        .map(|((signal_id, module_id), rows)| {
            let mut ages: Vec<_> = rows.iter().map(|(_, age)| *age).collect();
            ages.sort_unstable();
            let unique: BTreeSet<_> = rows.iter().filter_map(|(obs, _)| obs.observed_at).collect();
            let values = rows.iter().filter_map(|(obs, _)| obs.value);
            RecordedSignalStats {
                signal_id,
                module_id,
                usable_snapshot_occurrences: rows.len(),
                unique_samples: unique.len(),
                minimum_value: values.clone().reduce(f64::min),
                maximum_value: values.reduce(f64::max),
                median_cached_age_ms: ages.get(ages.len() / 2).copied(),
                p95_cached_age_ms: ages
                    .get((ages.len() * 95 / 100).min(ages.len().saturating_sub(1)))
                    .copied(),
            }
        })
        .collect();
    RecordingAnalysis { session_id: session.descriptor.id.clone(), snapshot_count: session.snapshots.len(), signals,
        limitations: "Cached age is not adapter round-trip or complete acquisition cadence. Snapshot recordings can omit intervening samples. Missing transmission observations cannot establish gear, converter slip, shift duration or transmission health." }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn snapshot() -> TelemetrySnapshot {
        TelemetrySnapshot {
            schema_version: "2.0".into(),
            generated_at: chrono::Utc::now(),
            connection: crate::ConnectionStatus::disconnected(),
            observations: BTreeMap::new(),
            module_observations: BTreeMap::new(),
            supported_signal_ids: Vec::new(),
        }
    }
    #[test]
    fn missing_data_and_unrecognized_requests_never_imply_healthy_or_nlweb() {
        let snap = snapshot();
        let answer = status_query(
            &snap,
            &crate::signals::all_definitions(),
            "transmission and BCM status",
        )
        .unwrap();
        assert!(!answer.missing_implementations.is_empty());
        assert_eq!(answer.interpretation, "bounded_cached_fact_selection");
        assert!(!answer.nlweb_protocol_implemented);
        assert_eq!(answer.vehicle_queries_issued, 0);
        assert!(status_query(&snap, &[], &"x".repeat(2049)).is_err());
        assert_eq!(
            status_query(&snap, &[], "flash transmission")
                .unwrap()
                .interpretation,
            "operation_not_performed"
        );
        assert_eq!(
            status_query(&snap, &[], "purple bananas")
                .unwrap()
                .interpretation,
            "unrecognized"
        );
    }

    #[test]
    fn recording_analysis_preserves_responders_and_excludes_future_or_failed_values() {
        let mut snap = snapshot();
        let id = "obd2.engine_speed";
        let reading = SignalObservation {
            signal_id: id.into(),
            source_id: Some("offline-regression".into()),
            module_id: Some("7E8".into()),
            observed_at: Some(snap.generated_at - chrono::Duration::milliseconds(120)),
            value: Some(1000.0),
            unit: Some("revolutions_per_minute".into()),
            quality: ObservationQuality::Recorded,
            reason: None,
            raw_hex: None,
            state: None,
            provenance: None,
        };
        let mut other = reading.clone();
        other.module_id = Some("7E9".into());
        other.value = Some(1001.0);
        snap.observations.insert(id.into(), reading.clone());
        snap.module_observations
            .insert(id.into(), vec![reading, other]);
        let mut invalid = snap.clone();
        invalid.module_observations.get_mut(id).unwrap()[0].quality = ObservationQuality::Error;
        invalid.module_observations.get_mut(id).unwrap()[1].observed_at =
            Some(snap.generated_at + chrono::Duration::seconds(1));
        let session = RecordedSession {
            descriptor: crate::RecordingDescriptor {
                id: "offline-analysis-regression".into(),
                started_at: snap.generated_at,
                ended_at: Some(snap.generated_at),
                sample_count: 3,
            },
            snapshots: vec![snap.clone(), snap, invalid],
        };
        let analysis = analyze_recording(&session);
        assert_eq!(analysis.signals.len(), 2);
        for stats in &analysis.signals {
            assert_eq!(stats.unique_samples, 1);
            assert_eq!(stats.usable_snapshot_occurrences, 2);
            assert_eq!(stats.median_cached_age_ms, Some(120));
        }
        assert_eq!(analysis.signals[0].minimum_value, Some(1000.0));
        assert_eq!(analysis.signals[1].minimum_value, Some(1001.0));
    }

    #[test]
    fn status_fact_has_exact_pointer_and_does_not_promote_disconnected_values() {
        let mut snap = snapshot();
        let id = "fobd.transmission.current_gear/7E8";
        snap.observations.insert(
            id.into(),
            SignalObservation {
                signal_id: id.into(),
                source_id: None,
                module_id: Some("7E8".into()),
                observed_at: Some(snap.generated_at),
                value: Some(3.0),
                unit: Some("gear".into()),
                quality: ObservationQuality::Stale,
                reason: Some("Previous connection".into()),
                raw_hex: Some("621E1203".into()),
                state: None,
                provenance: None,
            },
        );
        let answer =
            status_query(&snap, &crate::signals::all_definitions(), "transmission").unwrap();
        assert_eq!(
            answer.facts[0].observation_pointer,
            "/observations/fobd.transmission.current_gear~17E8"
        );
        assert!(answer.summary.contains("Previous connection"));
        assert!(!answer.summary.contains(": 3 gear"));
        assert_eq!(answer.observed_response_module_ids.len(), 1);
    }
}
