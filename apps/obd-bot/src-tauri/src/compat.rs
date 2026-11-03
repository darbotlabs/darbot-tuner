mod projections;
mod status_query;

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use obd_bot_core::{ConnectionStatus, DiagnosticReport, SignalDefinition};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    assets,
    error::{ApiError, ApiJson},
    server::AppState,
};

pub(crate) fn routes() -> Router<AppState> {
    Router::new()
        .route("/api/status", get(status))
        .route("/api/devices", get(devices))
        .route("/api/scan", post(scan))
        .route("/api/connect", post(connect))
        .route("/api/disconnect", post(disconnect))
        .route("/api/command", post(command))
        .route("/api/read_data", post(read_data))
        .route("/api/live-data", get(live_data))
        .route("/api/sensors", get(sensors))
        .route("/api/vehicle-details", get(vehicle_details))
        .route("/api/telemetry/snapshot", get(snapshot))
        .route("/api/telemetry/log/start", post(start_logging))
        .route("/api/telemetry/log/stop", post(stop_logging))
        .route("/api/telemetry/log/status", get(logging_status))
        .route("/api/fobd/capabilities", get(fobd_capabilities))
        .route("/api/fobd/topology", get(fobd_topology))
        .route("/api/fobd/modules", get(fobd_modules))
        .route("/api/fobd/snapshot", post(fobd_snapshot))
        .route("/api/fobd/modules/{module_key}/dtcs", get(module_dtcs))
        .route(
            "/api/fobd/modules/{module_key}/dtcs/clear",
            post(vehicle_write_denied),
        )
        .route("/api/dtc/clear", post(vehicle_write_denied))
        .route("/api/canbus/inject", post(vehicle_write_denied))
        .route("/api/holley/send", post(vehicle_write_denied))
        .route("/api/launch/androbd", post(external_unavailable))
        .route("/api/launch/freediag", post(external_unavailable))
        .route("/api/androbd", post(external_unavailable))
        .route("/api/tools/launch", post(external_unavailable))
        .route(
            "/api/tools/car_info",
            get(car_info_capability).post(external_unavailable),
        )
        .route(
            "/api/tools/obd_info",
            get(obd_info_capability).post(external_unavailable),
        )
        .route("/api/carinfo", get(car_info_capability))
        .route("/api/obdinfo", get(obd_info_capability))
        .route(
            "/api/tools/comprehensive_scan",
            post(comprehensive_unavailable),
        )
        .route("/api/tools/vehicle_info", get(tools_vehicle_info))
        .route("/api/tools/capabilities", get(tools_capabilities))
        .route("/api/holley/status", get(holley_status))
        .route("/api/holley/connect", post(holley_unavailable))
        .route("/api/holley/disconnect", post(holley_unavailable))
        .route("/api/canbus/scan", get(can_unavailable))
        .route("/api/canbus/monitor", post(can_unavailable))
        .route("/api/canbus/analyze", get(can_unavailable))
        .route("/api/canbus/tools", get(can_references))
        .route("/api/analysis/summary", post(summary))
        .route("/api/nlweb/analyze", post(summary))
        .route("/api/llm/analyze", post(summary))
        .route("/api/nlweb/capabilities", get(status_query_capabilities))
        .route("/api/mcp/integrate", post(mcp_unavailable))
}

async fn status(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let status = state.read(|engine| engine.connection_status()).await?;
    Ok(Json(projections::connection(
        &status,
        &state.adapter_cache(),
    )))
}

fn project_devices(devices: &[obd_bot_core::AdapterDescriptor]) -> Vec<Value> {
    devices
        .iter()
        .map(|adapter| {
            let adapter = json!(adapter);
            json!({
                "id": adapter["id"],
                "port": adapter["port_name"],
                "name": adapter["display_name"],
                "description": adapter["display_name"],
                "transport": adapter["transport"],
                "preferred": adapter["preferred"]
            })
        })
        .collect()
}

async fn devices(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let devices = state.discover_adapters().await?;
    Ok(Json(json!({"devices": project_devices(&devices)})))
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct ScanRequest {
    #[serde(default)]
    nearby: bool,
}

async fn scan(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<ScanRequest>,
) -> Result<Json<Value>, ApiError> {
    let devices = state.discover_adapters().await?;
    Ok(Json(json!({
        "devices": project_devices(&devices),
        "discovery": "native_serial_port_enumeration",
        "nearby_requested": input.nearby,
        "nearby_scan_available": false,
        "reason": if input.nearby {
            Some("Unpaired Bluetooth inquiry is not implemented; results are actual serial/paired adapter enumeration")
        } else { None }
    })))
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct ConnectRequest {
    port: Option<String>,
}

async fn connect(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<ConnectRequest>,
) -> Result<Json<Value>, ApiError> {
    let devices = state.discover_adapters().await?;
    let adapter_id = if let Some(port) = input.port {
        if port.trim().is_empty() || port.len() > 256 {
            return Err(ApiError::invalid(
                "port must identify a discovered serial adapter",
            ));
        }
        let device = devices.iter().map(|device| json!(device)).find(|device| {
            device["port_name"]
                .as_str()
                .is_some_and(|name| name.eq_ignore_ascii_case(port.trim()))
                || device["id"].as_str() == Some(port.as_str())
        });
        Some(
            device
                .and_then(|device| device["id"].as_str().map(str::to_owned))
                .ok_or_else(|| {
                    ApiError::invalid(
                        "The selected port is not a discovered native adapter; scan adapters again",
                    )
                })?,
        )
    } else {
        None
    };
    let connection = state
        .operate(move |engine| engine.connect(adapter_id))
        .await?;
    Ok(Json(projections::connection(&connection, &devices)))
}

async fn disconnect(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let connection = state.operate(|engine| engine.disconnect()).await?;
    Ok(Json(projections::connection(
        &connection,
        &state.adapter_cache(),
    )))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CommandRequest {
    command: String,
    confirmed: Option<bool>,
}

fn signal_id_for_command(definitions: &[SignalDefinition], command: &str) -> Option<String> {
    definitions.iter().find_map(|definition| {
        let definition = json!(definition);
        (definition["legacy_command"].as_str() == Some(command))
            .then(|| definition["id"].as_str().map(str::to_owned))
            .flatten()
    })
}

async fn command(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<CommandRequest>,
) -> Result<Json<Value>, ApiError> {
    let _ = input.confirmed;
    Ok(Json(dispatch_command(&state, &input.command).await?))
}

async fn dispatch_command(state: &AppState, command: &str) -> Result<Value, ApiError> {
    let command = command.trim().to_ascii_uppercase();
    if command.is_empty() || command.len() > 64 {
        return Err(ApiError::invalid(
            "A registered read-only OBD command name is required",
        ));
    }
    if command.starts_with("CLEAR")
        || command.starts_with("WRITE")
        || command.starts_with("SET_")
        || command.starts_with("RESET")
        || command.starts_with("OUTPUT")
        || command.starts_with("SECURITY")
        || command.starts_with("PROGRAM")
        || command.starts_with("ERASE")
    {
        return Err(ApiError::policy_denied(
            "Vehicle-changing commands are blocked by native read-only policy, including when confirmed",
        ));
    }
    if let Some(signal_id) = signal_id_for_command(&state.definitions, &command) {
        let observation = state
            .operate(move |engine| engine.request_observation(&signal_id))
            .await?;
        let observation = json!(observation);
        let received = observation["quality"].as_str() == Some("live")
            && !observation["value"].is_null()
            && !observation["observed_at"].is_null();
        return Ok(json!({
            "command": command,
            "response": if received { observation["value"].clone() } else { Value::Null },
            "response_received": received,
            "status": if received { json!("response_received") } else { observation["quality"].clone() },
            "observation": observation
        }));
    }
    let dtc_status = match command.as_str() {
        "GET_DTC" => Some("stored"),
        "GET_CURRENT_DTC" => Some("pending"),
        "GET_PERMANENT_DTC" => Some("permanent"),
        _ => None,
    };
    let identity_field = match command.as_str() {
        "VIN" => Some("vin"),
        "ECU_NAME" => Some("ecu_name"),
        "CALIBRATION_ID" => Some("calibration_ids"),
        "CVN" => Some("calibration_verification_numbers"),
        "ELM_VERSION" => Some("adapter_description"),
        "ELM_VOLTAGE" => Some("adapter_voltage"),
        _ => None,
    };
    if dtc_status.is_none() && identity_field.is_none() && command != "STATUS" {
        return Err(ApiError::new(
            StatusCode::NOT_IMPLEMENTED,
            "unsupported",
            format!("Command {command:?} is not registered by the native signal/diagnostic facade; raw commands are not accepted"),
        ));
    }
    let report = state.operate(|engine| engine.read_diagnostics()).await?;
    if let Some(dtc_status) = dtc_status {
        let dtcs = projections::dtcs(&report, dtc_status);
        let available = dtcs["available"].as_bool() == Some(true);
        return Ok(json!({
            "command": command,
            "response": dtcs["dtcs"],
            "response_received": available,
            "status": if available { "response_received" } else { "unavailable" },
            "diagnostics": dtcs
        }));
    }
    let report = json!(report);
    let value = if let Some(field) = identity_field {
        report["vehicle"][field].clone()
    } else if report["readiness"]["available"].as_bool() == Some(true) {
        report["readiness"].clone()
    } else {
        Value::Null
    };
    let received = !value.is_null() && !value.as_array().is_some_and(|value| value.is_empty());
    Ok(json!({
        "command": command,
        "response": if received { value } else { Value::Null },
        "response_received": received,
        "status": if received { "response_received" } else { "unavailable" },
        "timestamp": if received { report["observed_at"].clone() } else { Value::Null },
        "timestamp_kind": "diagnostic_report",
        "errors": report["errors"]
    }))
}

async fn read_data(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let command = dispatch_command(&state, "RPM").await?;
    Ok(Json(json!({
        "response": command["response"],
        "status": command["status"],
        "observation": command["observation"]
    })))
}

#[derive(Default, Deserialize)]
struct SnapshotQuery {
    profile: Option<String>,
}

fn validate_profile(profile: Option<&str>) -> Result<&str, ApiError> {
    let profile = profile.unwrap_or("live");
    if matches!(profile, "live" | "full") {
        Ok(profile)
    } else {
        Err(ApiError::invalid(
            "Telemetry profile must be 'live' or 'full'",
        ))
    }
}

async fn cached_snapshot(state: &AppState, profile: &str) -> Result<Value, ApiError> {
    let snapshot = state.read(|engine| engine.snapshot()).await?;
    Ok(projections::snapshot(
        &snapshot,
        &state.definitions,
        &state.adapter_cache(),
        profile,
    ))
}

async fn snapshot(
    State(state): State<AppState>,
    Query(input): Query<SnapshotQuery>,
) -> Result<Json<Value>, ApiError> {
    let profile = validate_profile(input.profile.as_deref())?;
    Ok(Json(cached_snapshot(&state, profile).await?))
}

async fn live_data(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let snapshot = cached_snapshot(&state, "live").await?;
    let obd = &snapshot["streams"]["obd2"];
    Ok(Json(json!({
        "connected": obd["connection"]["connected"],
        "connection": obd["connection"],
        "timestamp": snapshot["timestamp"],
        "sensors": obd["samples"],
        "errors": obd["errors"],
        "acquisition": "cached_native_observations"
    })))
}

async fn sensors(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let snapshot = cached_snapshot(&state, "full").await?;
    let obd = &snapshot["streams"]["obd2"];
    let count = obd["samples"]
        .as_object()
        .map(|samples| {
            samples
                .values()
                .filter(|sample| !sample["value"].is_null())
                .count()
        })
        .unwrap_or(0);
    Ok(Json(json!({
        "data": obd["samples"],
        "count": count,
        "errors": obd["errors"],
        "supported_commands": obd["supported_commands"],
        "excluded_commands": obd["excluded_commands"],
        "acquisition": "cached_native_observations"
    })))
}

async fn read_vehicle_details(state: &AppState) -> Result<Value, ApiError> {
    let report = state.operate(|engine| engine.read_diagnostics()).await?;
    Ok(projections::vehicle_details(
        &report,
        &state.adapter_cache(),
    ))
}

async fn vehicle_details(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    Ok(Json(read_vehicle_details(&state).await?))
}

async fn tools_vehicle_info(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    Ok(Json(json!({
        "vehicle_info": read_vehicle_details(&state).await?
    })))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct LoggingRequest {
    #[serde(default = "default_interval")]
    interval: f64,
    profile: Option<String>,
}

fn default_interval() -> f64 {
    1.0
}

fn logging_profile(state: &AppState) -> String {
    state
        .logging_profile
        .read()
        .map(|profile| profile.clone())
        .unwrap_or_else(|_| "live".to_owned())
}

async fn start_logging(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<LoggingRequest>,
) -> Result<Json<Value>, ApiError> {
    let profile = validate_profile(input.profile.as_deref())?.to_owned();
    if !input.interval.is_finite() || !(0.2..=3600.0).contains(&input.interval) {
        return Err(ApiError::invalid(
            "Logging interval must be between 0.2 and 3600 seconds",
        ));
    }
    if !state
        .read(|engine| engine.connection_status().vehicle_connected)
        .await?
    {
        return Err(ApiError::new(
            StatusCode::CONFLICT,
            "disconnected",
            "Connect to a validated OBD-II vehicle before logging",
        ));
    }
    let interval_ms = (input.interval * 1000.0).round() as u64;
    let status = state
        .operate(move |engine| engine.start_recording(interval_ms))
        .await?;
    if let Ok(mut stored) = state.logging_profile.write() {
        *stored = profile.clone();
    }
    Ok(Json(projections::logging(&status, &profile)))
}

async fn stop_logging(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let status = state.operate(|engine| engine.stop_recording()).await?;
    Ok(Json(projections::logging(
        &status,
        &logging_profile(&state),
    )))
}

async fn logging_status(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let status = state.read(|engine| engine.recording_status()).await?;
    Ok(Json(projections::logging(
        &status,
        &logging_profile(&state),
    )))
}

fn fobd_capability_payload(
    connection: &ConnectionStatus,
    native: Value,
    state: &AppState,
) -> Value {
    let connected = connection.vehicle_connected;
    json!({
        "schema_version": "1.0",
        "provider": "fobd",
        "mode": "read_only",
        "implementation": "native_compatibility_projection",
        "coverage": projections::COVERAGE,
        "connected": connected,
        "connection": projections::connection(connection, &state.adapter_cache()),
        "capabilities": {
            "generic_obd2_read": {
                "state": "implemented",
                "implementation": "native_projection",
                "implemented_scope": "schema1_projection_only",
                "availability": if connected { "available" } else { "disconnected" },
                "access": "observe",
                "reason": "Projection of the existing native OBD-II owner, not an enhanced Ford module scan"
            },
            "ford_enhanced_modules": {
                "state": "unavailable",
                "implementation": "not_implemented",
                "availability": "unavailable",
                "reason": "No enhanced module discovery or multi-bus scan is implemented; the separate native Ford signal catalog is not a discovered topology"
            },
            "ford_signal_query": {
                "state": "partial",
                "implementation": "native_source_attributed_uds22",
                "availability": if connected { "requires_supported_can_route" } else { "disconnected" },
                "catalog_endpoint": "/api/v1/fobd/catalog",
                "query_endpoint": "/api/v1/fobd/query",
                "automatic_acquisition": false,
                "vehicle_applicability_verified": false,
                "reason": "Twelve source-attributed 2017 F-150-family definitions; explicit reads retain actual CAN responder and source provenance. Not full Raptor, BCM, MS-CAN or FORScan coverage"
            },
            "vehicle_writes": {
                "state": "policy_denied",
                "implementation": "blocked",
                "availability": "policy_denied",
                "reason": "Vehicle-changing operations are blocked, including clear-DTC"
            }
        },
        "native_capabilities": native
    })
}

async fn fobd_capabilities(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let (connection, capabilities) = state
        .read(|engine| (engine.connection_status(), engine.capabilities()))
        .await?;
    Ok(Json(fobd_capability_payload(
        &connection,
        json!(capabilities),
        &state,
    )))
}

fn fobd_topology_payload(connection: &ConnectionStatus, state: &AppState) -> Value {
    let connected = connection.vehicle_connected;
    json!({
        "schema_version": "1.0",
        "provider": "fobd",
        "coverage": projections::COVERAGE,
        "adapter": projections::connection(connection, &state.adapter_cache()),
        "available": connected,
        "status": if connected { "connected" } else { "disconnected" },
        "reason": if connected { Value::Null } else { json!("No validated native OBD-II vehicle connection") },
        "discovery": "logical_generic_powertrain_projection",
        "enhanced_module_discovery": false,
        "buses": if connected { json!([{
            "key": "obd2",
            "protocol": connection.protocol,
            "capability_source": "validated native generic OBD-II connection only",
            "hs_can": "unprobed",
            "ms_can": "unprobed"
        }]) } else { json!([]) },
        "modules": if connected { json!([{
            "key": "obd2_powertrain",
            "name": "Generic OBD-II logical powertrain",
            "bus": "obd2",
            "protocol": connection.protocol,
            "provider": "obd-bot-core",
            "coverage": projections::COVERAGE,
            "ford_enhanced": false,
            "address": null,
            "discovery": "logical_generic_powertrain_projection"
        }]) } else { json!([]) }
    })
}

async fn fobd_topology(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let connection = state.read(|engine| engine.connection_status()).await?;
    Ok(Json(fobd_topology_payload(&connection, &state)))
}

async fn fobd_modules(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let connection = state.read(|engine| engine.connection_status()).await?;
    let topology = fobd_topology_payload(&connection, &state);
    Ok(Json(json!({
        "provider": "fobd",
        "available": topology["available"],
        "status": topology["status"],
        "coverage": projections::COVERAGE,
        "modules": topology["modules"],
        "reason": topology["reason"],
        "enhanced_module_discovery": false
    })))
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct FobdSnapshotRequest {
    commands: Option<Vec<String>>,
}

async fn fobd_snapshot(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<FobdSnapshotRequest>,
) -> Result<Json<Value>, ApiError> {
    if let Some(commands) = &input.commands {
        if commands.len() > state.definitions.len() {
            return Err(ApiError::invalid("Too many snapshot commands"));
        }
        for command in commands {
            if signal_id_for_command(&state.definitions, &command.to_ascii_uppercase()).is_none() {
                return Err(ApiError::new(
                    StatusCode::NOT_IMPLEMENTED,
                    "unsupported",
                    format!("Snapshot command {command:?} is not in the native signal definitions"),
                ));
            }
        }
    }
    let snapshot = cached_snapshot(&state, "live").await?;
    let mut fobd = snapshot["streams"]["fobd"].clone();
    if let Some(commands) = input.commands {
        for field in ["samples", "errors"] {
            if let Some(values) = fobd["modules"]["obd2_powertrain"][field].as_object_mut() {
                values.retain(|name, _| {
                    commands
                        .iter()
                        .any(|command| command.eq_ignore_ascii_case(name))
                });
            }
        }
    }
    Ok(Json(fobd))
}

async fn module_dtcs(
    State(state): State<AppState>,
    Path(module_key): Path<String>,
) -> Result<Json<Value>, ApiError> {
    if module_key != "obd2_powertrain" {
        return Err(ApiError::not_found(
            "Only the generic logical powertrain projection is available; enhanced module discovery is not implemented",
        ));
    }
    let report: DiagnosticReport = state.operate(|engine| engine.read_diagnostics()).await?;
    Ok(Json(projections::dtcs(&report, "stored")))
}

fn external_capability(label: &str) -> Value {
    json!({
        "label": label,
        "available": false,
        "launch_available": false,
        "native": false,
        "implementation": "external_baseline_not_native",
        "status": "unavailable",
        "reason": "External executable/script launchers are migration baselines, not part of the native runtime; no subprocess will be started"
    })
}

fn external_capabilities() -> Value {
    json!({
        "androbd": external_capability("AndrOBD"),
        "freediag": external_capability("FreeDiag"),
        "car_info": external_capability("Car information script"),
        "obd_info": external_capability("OBD information script"),
        "holley": external_capability("Holley application")
    })
}

async fn car_info_capability() -> Json<Value> {
    Json(external_capability("Car information script"))
}

async fn obd_info_capability() -> Json<Value> {
    Json(external_capability("OBD information script"))
}

async fn tools_capabilities(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let (connection, native) = state
        .read(|engine| (engine.connection_status(), engine.capabilities()))
        .await?;
    Ok(Json(json!({
        "runtime": "rust",
        "capabilities": {
            "obd2": projections::connection(&connection, &state.adapter_cache()),
            "fobd": fobd_capability_payload(&connection, json!(native), &state),
            "canbus": projections::unavailable_stream("canbus", "No native raw CAN provider is implemented"),
            "external": external_capabilities(),
            "native": native
        }
    })))
}

async fn holley_status() -> Json<Value> {
    Json(json!({
        "available": false,
        "connected": false,
        "bluetooth_connected": false,
        "protocol_validated": false,
        "native": false,
        "implementation": "not_implemented",
        "status": "unavailable",
        "reason": "No validated native Holley BLE/RFCOMM transport or protocol is implemented"
    }))
}

async fn external_unavailable() -> ApiError {
    ApiError::unavailable(
        "External tool launching is not part of the native runtime; AndrOBD, FreeDiag, scripts and vendor applications will not be started",
    )
}

async fn comprehensive_unavailable() -> ApiError {
    ApiError::unavailable(
        "An external comprehensive scan is not a native feature; use /api/v1/diagnostics for the implemented read-only generic OBD-II report",
    )
}

async fn holley_unavailable() -> ApiError {
    ApiError::unavailable("No native Holley transport or validated protocol is implemented")
}

async fn can_unavailable() -> ApiError {
    ApiError::unavailable(
        "Native raw CAN interface discovery, monitoring and traffic analysis are not implemented; the CAN catalog is reference material only",
    )
}

async fn vehicle_write_denied() -> ApiError {
    ApiError::policy_denied(
        "Vehicle-changing operations, including DTC clearing, CAN injection and raw vendor messages, are blocked by native read-only policy",
    )
}

async fn can_references() -> Result<Json<Value>, ApiError> {
    Ok(Json(json!({
        "kind": "reference_only",
        "executable": false,
        "native_tools_available": false,
        "reference": "/reference/canbus",
        "catalog": assets::reference_catalog()?
    })))
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct SummaryRequest {
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    query: Option<String>,
}

async fn summary(
    State(state): State<AppState>,
    ApiJson(input): ApiJson<SummaryRequest>,
) -> Result<Json<Value>, ApiError> {
    if input.message.is_some() && input.query.is_some() && input.message != input.query {
        return Err(ApiError::invalid(
            "Supply message or query, not conflicting values",
        ));
    }
    let message = input.message.or(input.query).unwrap_or_default();
    if message.len() > 4096 {
        return Err(ApiError::invalid(
            "Summary messages are limited to 4096 bytes",
        ));
    }
    let (snapshot, capabilities) = state
        .read(|engine| (engine.snapshot(), engine.capabilities()))
        .await?;
    Ok(Json(status_query::answer(
        &message,
        &json!(snapshot),
        &json!(state.definitions.as_ref()),
        &json!(capabilities),
        chrono::Utc::now(),
    )))
}

async fn status_query_capabilities() -> Json<Value> {
    Json(status_query::capabilities())
}

async fn mcp_unavailable() -> ApiError {
    ApiError::unavailable(
        "A native MCP server is not implemented; the loopback /api/v1 HTTP contract is available without a Python manifest or subprocess",
    )
}
