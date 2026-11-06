use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use obd_bot_core::{
    AcquisitionStatus, AdapterDescriptor, CapabilityDescriptor, ConnectionStatus, DiagnosticReport,
    FreezeFrame, RecordedSession, RecordingDescriptor, RecordingStatus, SignalDefinition,
    TelemetrySnapshot,
};
use serde::Deserialize;

use crate::{
    error::{ApiError, ApiJson},
    server::AppState,
};

pub(crate) fn routes() -> Router<AppState> {
    Router::new()
        .route("/api/v1/adapters", get(adapters))
        .route(
            "/api/v1/connection",
            get(connection).post(connect).delete(disconnect),
        )
        .route("/api/v1/signals", get(signals))
        .route("/api/v1/cards", get(cards))
        .route("/api/v1/cards/compose", post(compose_cards))
        .route("/api/v1/signals/query", post(query_signal))
        .route("/api/v1/snapshot", get(snapshot))
        .route("/api/v1/analysis/summary", get(telemetry_summary))
        .route("/api/v1/analysis/status", post(status_query))
        .route("/api/v1/acquisition", get(acquisition))
        .route("/api/v1/fobd/catalog", get(ford_catalog))
        .route("/api/v1/fobd/query", post(ford_query))
        .route(
            "/api/v1/fobd/acquisition",
            get(ford_acquisition).post(configure_ford_acquisition),
        )
        .route("/api/v1/can/trace/import", post(import_can_trace))
        .route("/api/v1/can/trace/analyze", post(analyze_can_trace))
        .route("/api/v1/capabilities", get(capabilities))
        .route("/api/v1/diagnostics", get(diagnostics))
        .route(
            "/api/v1/diagnostics/freeze-frame/{frame}",
            get(freeze_frame),
        )
        .route("/api/v1/recordings", get(recordings).post(start_recording))
        .route("/api/v1/recordings/status", get(recording_status))
        .route("/api/v1/recordings/stop", post(stop_recording))
        .route("/api/v1/recordings/{id}/export.csv", get(export_recording))
        .route("/api/v1/recordings/{id}", get(recording))
        .route("/api/v1/recordings/{id}/analysis", get(recording_analysis))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StatusQuestion {
    message: String,
}

async fn status_query(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<StatusQuestion>,
) -> Result<Json<obd_bot_core::analysis::StatusAnswer>, ApiError> {
    let definitions = state.definitions.clone();
    let snapshot = state.read(|engine| engine.snapshot()).await?;
    Ok(Json(obd_bot_core::analysis::status_query(
        &snapshot,
        &definitions,
        &input.message,
    )?))
}

async fn recording_analysis(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<obd_bot_core::analysis::RecordingAnalysis>, ApiError> {
    validate_recording_id(&id)?;
    Ok(Json(
        state
            .operate(move |engine| {
                engine
                    .recording(&id)
                    .map(|session| obd_bot_core::analysis::analyze_recording(&session))
            })
            .await
            .map_err(recording_error)?,
    ))
}

async fn telemetry_summary(
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let snapshot = state.read(|engine| engine.snapshot()).await?;
    let mut lines = vec![format!(
        "Cached native observations at {}. Vehicle connected: {}.",
        snapshot.generated_at.to_rfc3339(),
        snapshot.connection.vehicle_connected
    )];
    for observation in snapshot.observations.values() {
        if snapshot.connection.vehicle_connected
            && observation.quality == obd_bot_core::ObservationQuality::Live
        {
            if let Some(value) = observation.value {
                lines.push(format!(
                    "{}: {} {} (responder {})",
                    observation.signal_id,
                    value,
                    observation.unit.as_deref().unwrap_or(""),
                    observation.module_id.as_deref().unwrap_or("unattributed")
                ));
            }
        }
    }
    lines.push("No new vehicle query, inferred diagnosis, or free-text question interpretation was performed.".into());
    Ok(Json(
        serde_json::json!({"summary": lines.join("\n"), "source": "native_cached_snapshot"}),
    ))
}

async fn adapters(State(state): State<AppState>) -> Result<Json<Vec<AdapterDescriptor>>, ApiError> {
    let adapters = state.discover_adapters().await?;
    Ok(Json(adapters))
}

async fn connection(State(state): State<AppState>) -> Result<Json<ConnectionStatus>, ApiError> {
    Ok(Json(state.read(|engine| engine.connection_status()).await?))
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct ConnectRequest {
    adapter_id: Option<String>,
}

async fn connect(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<ConnectRequest>,
) -> Result<Json<ConnectionStatus>, ApiError> {
    if input
        .adapter_id
        .as_ref()
        .is_some_and(|id| id.is_empty() || id.len() > 256)
    {
        return Err(ApiError::invalid(
            "adapter_id must be a non-empty adapter identifier",
        ));
    }
    Ok(Json(
        state
            .operate(move |engine| engine.connect(input.adapter_id))
            .await?,
    ))
}

async fn disconnect(State(state): State<AppState>) -> Result<Json<ConnectionStatus>, ApiError> {
    Ok(Json(state.operate(|engine| engine.disconnect()).await?))
}

async fn signals(State(state): State<AppState>) -> Json<Vec<SignalDefinition>> {
    Json(state.definitions.as_ref().clone())
}

async fn cards(State(state): State<AppState>) -> Json<Vec<obd_bot_core::SignalCard>> {
    Json(obd_bot_core::signal_cards(&state.definitions))
}

async fn compose_cards(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<obd_bot_core::ComposeCards>,
) -> Result<Json<obd_bot_core::CardDeck>, ApiError> {
    // Definition-only composition; intentionally never calls the adapter owner.
    Ok(Json(obd_bot_core::compose_cards(
        &state.definitions,
        input,
    )?))
}

#[cfg(test)]
mod card_tests {
    use super::*;
    use std::sync::Arc;

    #[tokio::test]
    async fn schema_cards_use_native_definitions_without_acquisition_or_private_data() {
        let directory = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("test-data")
            .join(format!("schema-cards-{}", std::process::id()));
        let engine = Arc::new(obd_bot_core::ObdBot::new(directory.clone()).unwrap());
        let state = AppState::new(engine.clone(), "127.0.0.1:8766".parse().unwrap(), true);
        let catalog = cards(State(state.clone())).await.0;
        assert_eq!(catalog.len(), engine.signal_definitions().len());
        let ids = [
            "obd2.engine_speed",
            "fobd.transmission.fluid_temperature/7E8",
            "fobd.transmission.fluid_temperature/7E9",
        ];
        let deck = compose_cards(
            State(state),
            ApiJson(obd_bot_core::ComposeCards {
                signal_ids: ids.map(str::to_owned).to_vec(),
                context: obd_bot_core::CardContext {
                    vehicle_view: Some("2017 Raptor".into()),
                    drive_mode_view: Some("Sport".into()),
                },
            }),
        )
        .await
        .unwrap()
        .0;
        assert_eq!(deck.cards.len(), 3);
        let snapshot = serde_json::to_value(engine.snapshot()).unwrap();
        for card in &deck.cards {
            let observation = snapshot.pointer(&card.binding.observation_pointer).unwrap();
            assert_eq!(observation["signal_id"], card.binding.signal_id);
            assert!(observation["value"].is_null());
        }
        assert_eq!(snapshot["connection"]["vehicle_connected"], false);
        assert!(!engine.recording_status().recording);
        assert!(engine
            .acquisition_status()
            .signals
            .values()
            .all(|timing| timing.query_count == 0));
        let serialized = serde_json::to_value(deck).unwrap();
        assert_eq!(serialized["acquisition"], "none");
        assert_eq!(serialized["context_is_vehicle_detection"], false);
        assert!(serialized.get("observations").is_none());
        drop(engine);
        std::fs::remove_dir_all(directory).unwrap();
    }
}

async fn query_signal(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<FordQueryRequest>,
) -> Result<Json<obd_bot_core::SignalObservation>, ApiError> {
    Ok(Json(
        state
            .operate(move |engine| engine.request_observation(&input.signal_id))
            .await?,
    ))
}

async fn snapshot(State(state): State<AppState>) -> Result<Json<TelemetrySnapshot>, ApiError> {
    Ok(Json(state.read(|engine| engine.snapshot()).await?))
}

async fn acquisition(State(state): State<AppState>) -> Result<Json<AcquisitionStatus>, ApiError> {
    Ok(Json(
        state.read(|engine| engine.acquisition_status()).await?,
    ))
}

async fn ford_catalog() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "provenance": obd_bot_core::fobd::PROVENANCE,
        "signals": obd_bot_core::fobd::definitions(),
        "expected_modules": obd_bot_core::fobd::MODULES,
        "modules_are_discovered": false,
        "automatic_acquisition": false,
        "opt_in_acquisition": true,
        "ms_can_switching": false,
        "vehicle_applicability_verified": false
    }))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FordQueryRequest {
    signal_id: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FordAcquisitionRequest {
    signal_ids: Vec<String>,
}

async fn ford_acquisition(
    State(state): State<AppState>,
) -> Result<Json<obd_bot_core::FordAcquisitionStatus>, ApiError> {
    Ok(Json(
        state
            .read(|engine| engine.ford_acquisition_status())
            .await?,
    ))
}

async fn configure_ford_acquisition(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<FordAcquisitionRequest>,
) -> Result<Json<obd_bot_core::FordAcquisitionStatus>, ApiError> {
    Ok(Json(
        state
            .operate(move |engine| engine.configure_ford_acquisition(input.signal_ids))
            .await?,
    ))
}

async fn ford_query(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<FordQueryRequest>,
) -> Result<Json<obd_bot_core::FordReadReport>, ApiError> {
    Ok(Json(
        state
            .operate(move |engine| engine.read_ford_signal(&input.signal_id))
            .await?,
    ))
}

async fn capabilities(
    State(state): State<AppState>,
) -> Result<Json<Vec<CapabilityDescriptor>>, ApiError> {
    Ok(Json(state.read(|engine| engine.capabilities()).await?))
}

// No State/engine access: importing a recording cannot acquire an adapter,
// publish live observations or change the current recording session.
async fn import_can_trace(
    headers: HeaderMap,
    body: String,
) -> Result<Json<obd_bot_core::can_trace::CanTrace>, ApiError> {
    let content_type = headers
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok());
    if content_type
        .and_then(|value| value.split(';').next())
        .map(str::trim)
        != Some("text/plain")
    {
        return Err(ApiError::new(StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_media_type", "Supply a UTF-8 compact CAN log as text/plain; no filename or filesystem path is accepted"));
    }
    obd_bot_core::can_trace::parse_compact_log(&body)
        .map(Json)
        .map_err(|error| {
            use obd_bot_core::can_trace::CanTraceImportErrorCode;
            let code = match error.code {
                CanTraceImportErrorCode::InputTooLarge => "input_too_large",
                CanTraceImportErrorCode::RecordLimitExceeded => "record_limit_exceeded",
            };
            ApiError::new(StatusCode::BAD_REQUEST, code, error.message)
        })
}

async fn diagnostics(State(state): State<AppState>) -> Result<Json<DiagnosticReport>, ApiError> {
    Ok(Json(
        state.operate(|engine| engine.read_diagnostics()).await?,
    ))
}

async fn freeze_frame(
    State(state): State<AppState>,
    Path(frame): Path<u8>,
) -> Result<Json<FreezeFrame>, ApiError> {
    Ok(Json(
        state
            .operate(move |engine| engine.read_freeze_frame(frame))
            .await?,
    ))
}

// No State/engine access: analyzing a log cannot acquire an adapter,
// publish live observations or change the current recording session.
async fn analyze_can_trace(
    headers: HeaderMap,
    body: String,
) -> Result<Json<obd_bot_core::can_trace::CanTraceAnalysis>, ApiError> {
    let content_type = headers
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok());
    if content_type
        .and_then(|value| value.split(';').next())
        .map(str::trim)
        != Some("text/plain")
    {
        return Err(ApiError::new(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "unsupported_media_type",
            "Supply a UTF-8 compact CAN log as text/plain; no filename or filesystem path is accepted",
        ));
    }
    let trace = obd_bot_core::can_trace::parse_compact_log(&body).map_err(|error| {
        use obd_bot_core::can_trace::CanTraceImportErrorCode;
        let code = match error.code {
            CanTraceImportErrorCode::InputTooLarge => "input_too_large",
            CanTraceImportErrorCode::RecordLimitExceeded => "record_limit_exceeded",
        };
        ApiError::new(StatusCode::BAD_REQUEST, code, error.message)
    })?;
    Ok(Json(obd_bot_core::can_trace::analyze(&trace)))
}

async fn recordings(
    State(state): State<AppState>,
) -> Result<Json<Vec<RecordingDescriptor>>, ApiError> {
    Ok(Json(state.operate(|engine| engine.recordings()).await?))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RecordingRequest {
    interval_ms: u64,
}

async fn start_recording(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<RecordingRequest>,
) -> Result<Json<RecordingStatus>, ApiError> {
    if !(200..=3_600_000).contains(&input.interval_ms) {
        return Err(ApiError::invalid(
            "interval_ms must be between 200 and 3600000",
        ));
    }
    Ok(Json(
        state
            .operate(move |engine| engine.start_recording(input.interval_ms))
            .await?,
    ))
}

async fn stop_recording(State(state): State<AppState>) -> Result<Json<RecordingStatus>, ApiError> {
    Ok(Json(state.operate(|engine| engine.stop_recording()).await?))
}

async fn recording_status(
    State(state): State<AppState>,
) -> Result<Json<RecordingStatus>, ApiError> {
    Ok(Json(state.read(|engine| engine.recording_status()).await?))
}

fn validate_recording_id(id: &str) -> Result<(), ApiError> {
    if id.is_empty()
        || id.len() > 128
        || !id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
    {
        return Err(ApiError::invalid(
            "Invalid recording ID; filesystem paths are not accepted",
        ));
    }
    Ok(())
}

fn recording_error(mut error: ApiError) -> ApiError {
    if error.code == "unavailable" {
        error.status = StatusCode::NOT_FOUND;
    }
    error
}

async fn recording(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<RecordedSession>, ApiError> {
    validate_recording_id(&id)?;
    Ok(Json(
        state
            .operate(move |engine| engine.recording(&id))
            .await
            .map_err(recording_error)?,
    ))
}

async fn export_recording(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, ApiError> {
    validate_recording_id(&id)?;
    let filename = format!("attachment; filename=\"{id}.csv\"");
    let csv = state
        .operate(move |engine| engine.export_csv(&id))
        .await
        .map_err(recording_error)?;
    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8".to_owned()),
            (header::CONTENT_DISPOSITION, filename),
        ],
        csv,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn can_import_remains_offline_and_preserves_line_errors() {
        let mut headers = HeaderMap::new();
        headers.insert(
            header::CONTENT_TYPE,
            "text/plain; charset=utf-8".parse().unwrap(),
        );
        let Json(trace) = import_can_trace(headers, "(42.000009) can0 123#01\ninvalid line".into())
            .await
            .unwrap();
        assert!(!trace.is_live);
        assert_eq!(trace.records.len(), 1);
        assert_eq!(trace.errors.len(), 1);
        assert_eq!(trace.errors[0].line_number, 2);
        assert_eq!(trace.records[0].timestamp.microseconds, 9);
        assert_eq!(
            import_can_trace(HeaderMap::new(), "{}".into())
                .await
                .unwrap_err()
                .status,
            StatusCode::UNSUPPORTED_MEDIA_TYPE
        );
    }

    #[test]
    fn recording_ids_cannot_select_local_paths() {
        for id in [
            "..",
            ".",
            "C:\\data",
            "../recording",
            "a/b",
            "a%2fb",
            "a.csv",
            "",
        ] {
            assert!(validate_recording_id(id).is_err(), "{id}");
        }
        assert!(validate_recording_id("obd-20261102_001").is_ok());
    }
}
