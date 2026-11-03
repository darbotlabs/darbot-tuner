use std::collections::BTreeMap;
use std::fmt;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    InvalidInput,
    Unavailable,
    Unsupported,
    Disconnected,
    Timeout,
    PolicyDenied,
    IoFailure,
    DecodeFailure,
}

impl ErrorCode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::InvalidInput => "invalid_input",
            Self::Unavailable => "unavailable",
            Self::Unsupported => "unsupported",
            Self::Disconnected => "disconnected",
            Self::Timeout => "timeout",
            Self::PolicyDenied => "policy_denied",
            Self::IoFailure => "io_failure",
            Self::DecodeFailure => "decode_failure",
        }
    }

    pub fn is_transport_failure(self) -> bool {
        matches!(self, Self::Timeout | Self::Disconnected | Self::IoFailure)
    }
}

impl fmt::Display for ErrorCode {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.as_str())
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, thiserror::Error)]
#[error("{code}: {message}")]
pub struct EngineError {
    pub code: ErrorCode,
    pub message: String,
}

impl EngineError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }

    pub(crate) fn io(context: &str, error: impl fmt::Display) -> Self {
        Self::new(ErrorCode::IoFailure, format!("{context}: {error}"))
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AdapterTransport {
    BluetoothSerial,
    UsbSerial,
    Serial,
    TcpElm,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct AdapterDescriptor {
    pub id: String,
    pub display_name: String,
    pub transport: AdapterTransport,
    pub port_name: String,
    pub preferred: bool,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ConnectionState {
    Disconnected,
    Connecting,
    Connected,
    Disconnecting,
    Error,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ConnectionStatus {
    pub state: ConnectionState,
    pub adapter_id: Option<String>,
    pub protocol: Option<String>,
    pub vehicle_connected: bool,
    pub error: Option<String>,
    pub updated_at: DateTime<Utc>,
}

impl ConnectionStatus {
    pub(crate) fn disconnected() -> Self {
        Self {
            state: ConnectionState::Disconnected,
            adapter_id: None,
            protocol: None,
            vehicle_connected: false,
            error: None,
            updated_at: Utc::now(),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SignalDefinition {
    pub id: String,
    pub label: String,
    pub legacy_command: Option<String>,
    pub mode: Option<u8>,
    pub pid: Option<u8>,
    pub request: SignalRequest,
    pub provenance: Option<SignalProvenance>,
    pub unit: Option<String>,
    pub minimum_interval_ms: u64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SignalRequest {
    ObdPid {
        mode: u8,
        pid: u8,
    },
    FordDid {
        catalog_id: String,
        did: u16,
        request_can_id: u16,
        response_can_id: u16,
    },
}

impl SignalDefinition {
    pub fn obd_request(&self) -> Option<(u8, u8)> {
        match self.request {
            SignalRequest::ObdPid { mode, pid } => Some((mode, pid)),
            SignalRequest::FordDid { .. } => None,
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SignalProvenance {
    pub kind: String,
    pub source: String,
    pub license: String,
    pub validated_against_vehicle: bool,
    pub notes: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SignalState {
    Enumeration { raw: u64, label: Option<String> },
    Boolean { raw: u64, value: bool },
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ObservationQuality {
    Live,
    Stale,
    Unavailable,
    Unsupported,
    NoData,
    Error,
    Recorded,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SignalObservation {
    pub signal_id: String,
    pub source_id: Option<String>,
    pub module_id: Option<String>,
    pub observed_at: Option<DateTime<Utc>>,
    pub value: Option<f64>,
    pub unit: Option<String>,
    pub quality: ObservationQuality,
    pub reason: Option<String>,
    pub raw_hex: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub state: Option<SignalState>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provenance: Option<SignalProvenance>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct TelemetrySnapshot {
    pub schema_version: String,
    pub generated_at: DateTime<Utc>,
    pub connection: ConnectionStatus,
    pub observations: BTreeMap<String, SignalObservation>,
    pub supported_signal_ids: Vec<String>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct SignalTiming {
    pub requested_interval_ms: u64,
    pub query_count: u64,
    pub successful_sample_count: u64,
    pub last_query_finished_at: Option<DateTime<Utc>>,
    pub last_query_duration_ms: Option<u64>,
    pub last_sample_interval_ms: Option<u64>,
    pub longest_sample_interval_ms: Option<u64>,
    pub sample_age_ms: Option<u64>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct AcquisitionStatus {
    pub vehicle_connected: bool,
    pub requested_rates_are_guarantees: bool,
    pub minimum_request_spacing_ms: u64,
    pub foreground_signals: Vec<String>,
    pub signals: BTreeMap<String, SignalTiming>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct VehicleIdentity {
    pub vin: Option<String>,
    pub ecu_name: Option<String>,
    pub calibration_ids: Vec<String>,
    pub calibration_verification_numbers: Vec<String>,
    pub obd_compliance: Option<u8>,
    pub fuel_type: Option<u8>,
    pub adapter_description: Option<String>,
    pub adapter_voltage: Option<f64>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct ReadinessReport {
    pub available: bool,
    pub mil_on: Option<bool>,
    pub stored_dtc_count: Option<u8>,
    pub ignition_type: Option<String>,
    pub monitors: Vec<ReadinessMonitor>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ReadinessMonitor {
    pub id: String,
    pub label: String,
    pub supported: bool,
    pub complete: Option<bool>,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DtcStatus {
    Stored,
    Pending,
    Permanent,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct TroubleCode {
    pub code: String,
    pub status: DtcStatus,
    pub description: Option<String>,
    pub module_id: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct DiagnosticError {
    pub target: String,
    pub code: ErrorCode,
    pub message: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct DiagnosticReport {
    pub observed_at: DateTime<Utc>,
    pub connection: ConnectionStatus,
    pub vehicle: VehicleIdentity,
    pub readiness: ReadinessReport,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub drive_cycle_readiness: Option<ReadinessReport>,
    pub trouble_codes: Vec<TroubleCode>,
    pub errors: Vec<DiagnosticError>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct FreezeFrame {
    pub observed_at: DateTime<Utc>,
    pub connection: ConnectionStatus,
    pub frame_number: u8,
    /// DTC that triggered this freeze frame capture (Mode 01 PID 0x02).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trigger_dtc: Option<String>,
    /// Observations keyed by signal ID using Mode 02 data.
    pub observations: BTreeMap<String, SignalObservation>,
    pub errors: Vec<DiagnosticError>,
}

#[derive(Clone, Debug, Serialize)]
pub struct FordSignalReading {
    pub signal_id: String,
    pub source_id: Option<String>,
    pub response_can_id: u16,
    pub expected_module_id: Option<String>,
    pub observed_at: DateTime<Utc>,
    pub value: f64,
    pub state_label: Option<String>,
    pub unit: String,
    pub raw_payload_hex: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct FordReadReport {
    pub definition: crate::fobd::FordSignalDefinition,
    pub provenance: crate::fobd::FordProvenance,
    pub connection: ConnectionStatus,
    pub observations: Vec<FordSignalReading>,
    pub errors: Vec<DiagnosticError>,
    pub raw_response: Option<String>,
    pub semantic_applicability_verified: bool,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct RecordingStatus {
    pub recording: bool,
    pub session_id: Option<String>,
    pub started_at: Option<DateTime<Utc>>,
    pub sample_count: u64,
    pub interval_ms: Option<u64>,
    pub error: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct RecordingDescriptor {
    pub id: String,
    pub started_at: DateTime<Utc>,
    pub ended_at: Option<DateTime<Utc>>,
    pub sample_count: u64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct RecordedSession {
    pub descriptor: RecordingDescriptor,
    pub snapshots: Vec<TelemetrySnapshot>,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CapabilityImplementation {
    Implemented,
    Partial,
    NotImplemented,
    Blocked,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CapabilityAvailability {
    Available,
    Unavailable,
    RequiresConnection,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CapabilityAccess {
    ReadOnly,
    Blocked,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct CapabilityDescriptor {
    pub id: String,
    pub label: String,
    pub implementation: CapabilityImplementation,
    pub availability: CapabilityAvailability,
    pub access: CapabilityAccess,
    pub reason: Option<String>,
}
