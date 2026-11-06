use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, SyncSender, TrySendError};
use std::sync::{Arc, Mutex, RwLock};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use chrono::Utc;

use crate::polling::PollScheduler;
use crate::protocol::{ElmConnection, OperationContext};
use crate::recording::Recorder;
use crate::{
    AcquisitionStatus, AdapterDescriptor, CapabilityAccess, CapabilityAvailability,
    CapabilityDescriptor, CapabilityImplementation, ConnectionState, ConnectionStatus,
    DiagnosticError, DiagnosticReport, EngineError, ErrorCode, FordReadReport, FordSignalReading,
    FreezeFrame, ObservationQuality, RecordedSession, RecordingDescriptor, RecordingStatus,
    SignalDefinition, SignalObservation, SignalTiming, TelemetrySnapshot,
};

const QUEUE_CAPACITY: usize = 16;
const QUERY_TIMEOUT: Duration = Duration::from_millis(1500);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(30);
const DIAGNOSTIC_TIMEOUT: Duration = Duration::from_secs(23);
const CONNECTION_FRESHNESS: Duration = Duration::from_secs(15);
const HEALTH_INTERVAL: Duration = Duration::from_secs(10);

struct CachedState {
    connection: ConnectionStatus,
    observations: BTreeMap<String, SignalObservation>,
    module_observations: BTreeMap<String, Vec<SignalObservation>>,
    observation_times: BTreeMap<String, Instant>,
    supported: BTreeSet<String>,
    last_vehicle_response: Option<Instant>,
    timings: BTreeMap<String, SignalTiming>,
    last_successful_samples: BTreeMap<String, Instant>,
    last_query_started: BTreeMap<String, Instant>,
    ford_polling: crate::ford_acquisition::FordPolling,
}

impl CachedState {
    fn new() -> Self {
        Self {
            connection: ConnectionStatus::disconnected(),
            observations: empty_observations("No validated vehicle connection"),
            module_observations: BTreeMap::new(),
            observation_times: BTreeMap::new(),
            supported: BTreeSet::new(),
            last_vehicle_response: None,
            timings: crate::signals::all_definitions()
                .into_iter()
                .map(|definition| {
                    (
                        definition.id,
                        SignalTiming {
                            requested_interval_ms: definition.minimum_interval_ms,
                            ..SignalTiming::default()
                        },
                    )
                })
                .collect(),
            last_successful_samples: BTreeMap::new(),
            last_query_started: BTreeMap::new(),
            ford_polling: crate::ford_acquisition::FordPolling::default(),
        }
    }

    fn query_due(&self, id: &str, interval_ms: u64, now: Instant) -> bool {
        self.last_query_started.get(id).is_none_or(|started| {
            now.saturating_duration_since(*started) >= Duration::from_millis(interval_ms)
        })
    }
}

struct Shared {
    data_dir: PathBuf,
    state: RwLock<CachedState>,
    recorder: Mutex<Recorder>,
    generation: AtomicU64,
    shutdown: AtomicBool,
    owner_alive: AtomicBool,
    next_request: AtomicU64,
    active_request: AtomicU64,
}

impl Shared {
    fn connection_status(&self) -> ConnectionStatus {
        let state = self
            .state
            .read()
            .unwrap_or_else(|poison| poison.into_inner());
        self.effective_connection(&state)
    }

    fn effective_connection(&self, state: &CachedState) -> ConnectionStatus {
        let mut connection = state.connection.clone();
        if connection.vehicle_connected {
            let expired = state
                .last_vehicle_response
                .is_none_or(|last| last.elapsed() > CONNECTION_FRESHNESS);
            if expired || !self.owner_alive.load(Ordering::Acquire) {
                connection.state = ConnectionState::Error;
                connection.vehicle_connected = false;
                connection.error = Some(
                    "The live vehicle-response freshness deadline expired or its serial owner stopped"
                        .into(),
                );
            }
        }
        connection
    }

    fn snapshot(&self) -> TelemetrySnapshot {
        let state = self
            .state
            .read()
            .unwrap_or_else(|poison| poison.into_inner());
        let connection = self.effective_connection(&state);
        let mut observations = state.observations.clone();
        let mut module_observations = state.module_observations.clone();
        for definition in crate::signals::all_definitions() {
            for observation in observations.get_mut(&definition.id).into_iter().chain(
                module_observations
                    .get_mut(&definition.id)
                    .into_iter()
                    .flatten(),
            ) {
                if observation.value.is_none() {
                    continue;
                }
                let maximum_age = Duration::from_millis(
                    definition.minimum_interval_ms.saturating_mul(3).max(10_000),
                );
                let old = state
                    .observation_times
                    .get(&definition.id)
                    .is_none_or(|observed| observed.elapsed() > maximum_age);
                if !connection.vehicle_connected || old {
                    observation.quality = ObservationQuality::Stale;
                    observation.reason = Some(if !connection.vehicle_connected {
                        "Cached value from a previous live response; the vehicle is not currently connected"
                            .into()
                    } else {
                        "The cached signal exceeded its freshness deadline; its original observation timestamp is preserved"
                            .into()
                    });
                }
            }
        }
        TelemetrySnapshot {
            schema_version: "2.0".into(),
            generated_at: Utc::now(),
            connection,
            observations,
            module_observations,
            supported_signal_ids: state.supported.iter().cloned().collect(),
        }
    }

    fn mark_vehicle_response(&self) {
        let mut state = self
            .state
            .write()
            .unwrap_or_else(|poison| poison.into_inner());
        state.last_vehicle_response = Some(Instant::now());
    }

    fn stop_recording(&self, reason: &str) {
        self.recorder
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .stop_with_reason(reason);
    }
}

enum Request {
    Connect(Option<String>),
    Disconnect,
    Observe(String),
    Diagnostics,
    FordObserve(String),
    FordAcquisition(Vec<String>),
    FreezeFrame(u8),
}

enum Reply {
    Connection(ConnectionStatus),
    Observation(SignalObservation),
    Diagnostics(DiagnosticReport),
    FordObservation(FordReadReport),
    FordAcquisition(crate::FordAcquisitionStatus),
    FreezeFrame(FreezeFrame),
}

struct Envelope {
    id: u64,
    request: Request,
    generation: u64,
    deadline: Instant,
    response: mpsc::Sender<Result<Reply, EngineError>>,
}

/// One native acquisition owner. All telemetry consumers read its shared cache.
pub struct ObdBot {
    shared: Arc<Shared>,
    sender: SyncSender<Envelope>,
    owner: Option<JoinHandle<()>>,
}

impl ObdBot {
    pub fn new(data_dir: PathBuf) -> Result<Self, EngineError> {
        let recorder = Recorder::open(&data_dir)?;
        let data_dir = std::fs::canonicalize(data_dir).map_err(|error| {
            EngineError::io("Could not resolve the native recording directory", error)
        })?;
        let shared = Arc::new(Shared {
            data_dir,
            state: RwLock::new(CachedState::new()),
            recorder: Mutex::new(recorder),
            generation: AtomicU64::new(0),
            shutdown: AtomicBool::new(false),
            owner_alive: AtomicBool::new(true),
            next_request: AtomicU64::new(1),
            active_request: AtomicU64::new(0),
        });
        let (sender, receiver) = mpsc::sync_channel(QUEUE_CAPACITY);
        let owner_state = Arc::clone(&shared);
        let owner = thread::Builder::new()
            .name("obd-bot-serial-owner".into())
            .spawn(move || {
                let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                    owner_loop(&owner_state, receiver);
                }));
                if result.is_err() {
                    let error = EngineError::new(
                        ErrorCode::IoFailure,
                        "The exclusive serial owner stopped unexpectedly; restart the native service",
                    );
                    publish_closed(&owner_state, Some(&error));
                }
                owner_state.owner_alive.store(false, Ordering::Release);
            })
            .map_err(|error| EngineError::io("Could not start the exclusive serial owner", error))?;
        Ok(Self {
            shared,
            sender,
            owner: Some(owner),
        })
    }

    pub fn discover_adapters(&self) -> Result<Vec<AdapterDescriptor>, EngineError> {
        crate::discovery::discover()
    }

    pub fn connection_status(&self) -> ConnectionStatus {
        self.shared.connection_status()
    }

    pub fn acquisition_status(&self) -> AcquisitionStatus {
        let state = self
            .shared
            .state
            .read()
            .unwrap_or_else(|poison| poison.into_inner());
        let mut signals = state.timings.clone();
        for (id, timing) in &mut signals {
            timing.sample_age_ms = state
                .last_successful_samples
                .get(id)
                .map(|sample| duration_ms(sample.elapsed()));
        }
        AcquisitionStatus {
            vehicle_connected: self.shared.effective_connection(&state).vehicle_connected,
            requested_rates_are_guarantees: false,
            minimum_request_spacing_ms: 50,
            foreground_signals: vec!["obd2.engine_speed".into(), "obd2.vehicle_speed".into()],
            signals,
        }
    }

    pub fn connect(&self, adapter_id: Option<String>) -> Result<ConnectionStatus, EngineError> {
        if adapter_id
            .as_ref()
            .is_some_and(|id| id.is_empty() || id.len() > 256)
        {
            return Err(EngineError::new(
                ErrorCode::InvalidInput,
                "adapter_id must be an ID returned by native adapter discovery",
            ));
        }
        match self.execute(Request::Connect(adapter_id), CONNECT_TIMEOUT)? {
            Reply::Connection(status) => Ok(status),
            _ => Err(internal_reply_error()),
        }
    }

    pub fn disconnect(&self) -> Result<ConnectionStatus, EngineError> {
        self.cancel("An explicit disconnect was requested");
        self.shared
            .recorder
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .stop()?;
        match self.execute(Request::Disconnect, Duration::from_secs(2))? {
            Reply::Connection(status) => Ok(status),
            _ => Err(internal_reply_error()),
        }
    }

    pub fn snapshot(&self) -> TelemetrySnapshot {
        self.shared.snapshot()
    }

    pub fn signal_definitions(&self) -> Vec<SignalDefinition> {
        crate::signals::all_definitions()
    }

    pub fn request_observation(&self, signal_id: &str) -> Result<SignalObservation, EngineError> {
        if let Some(definition) = crate::fobd::signal_definitions()
            .into_iter()
            .find(|definition| definition.id == signal_id)
        {
            if let crate::SignalRequest::FordDid { catalog_id, .. } = definition.request {
                self.read_ford_signal(&catalog_id)?;
                return self
                    .snapshot()
                    .observations
                    .get(signal_id)
                    .cloned()
                    .ok_or_else(internal_reply_error);
            }
        }
        if !crate::signals::definitions()
            .iter()
            .any(|definition| definition.id == signal_id)
        {
            return Err(EngineError::new(
                ErrorCode::InvalidInput,
                "Unknown semantic signal ID; use signal_definitions(), not labels or legacy commands",
            ));
        }
        if !self.connection_status().vehicle_connected {
            return Err(EngineError::new(
                ErrorCode::Disconnected,
                "No validated live vehicle connection is available",
            ));
        }
        match self.execute(Request::Observe(signal_id.into()), Duration::from_secs(3))? {
            Reply::Observation(observation) => Ok(observation),
            _ => Err(internal_reply_error()),
        }
    }

    pub fn read_diagnostics(&self) -> Result<DiagnosticReport, EngineError> {
        if !self.connection_status().vehicle_connected {
            return Err(EngineError::new(
                ErrorCode::Disconnected,
                "Connect to a validated vehicle before reading diagnostics",
            ));
        }
        match self.execute(Request::Diagnostics, DIAGNOSTIC_TIMEOUT)? {
            Reply::Diagnostics(report) => Ok(report),
            _ => Err(internal_reply_error()),
        }
    }

    pub fn read_freeze_frame(&self, frame: u8) -> Result<FreezeFrame, EngineError> {
        if !self.connection_status().vehicle_connected {
            return Err(EngineError::new(
                ErrorCode::Disconnected,
                "Connect to a validated vehicle before reading freeze-frame data",
            ));
        }
        match self.execute(Request::FreezeFrame(frame), DIAGNOSTIC_TIMEOUT)? {
            Reply::FreezeFrame(ff) => Ok(ff),
            _ => Err(internal_reply_error()),
        }
    }

    /// An explicit, source-attributed Ford read. Never guesses a DID or switches buses.
    pub fn read_ford_signal(&self, signal_id: &str) -> Result<FordReadReport, EngineError> {
        if crate::fobd::lookup(signal_id).is_none() {
            return Err(EngineError::new(
                ErrorCode::InvalidInput,
                "Unknown Ford signal ID; use the source-attributed native Ford catalog",
            ));
        }
        if !self.connection_status().vehicle_connected {
            return Err(EngineError::new(
                ErrorCode::Disconnected,
                "Connect to the vehicle before requesting a Ford signal",
            ));
        }
        match self.execute(
            Request::FordObserve(signal_id.into()),
            Duration::from_secs(5),
        )? {
            Reply::FordObservation(report) => Ok(report),
            _ => Err(internal_reply_error()),
        }
    }

    pub fn recording_status(&self) -> RecordingStatus {
        self.shared
            .recorder
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .status()
    }

    pub fn start_recording(&self, interval_ms: u64) -> Result<RecordingStatus, EngineError> {
        let mut recorder = self
            .shared
            .recorder
            .lock()
            .unwrap_or_else(|poison| poison.into_inner());
        let snapshot = self.snapshot();
        recorder.start(interval_ms, &snapshot)
    }

    pub fn ford_acquisition_status(&self) -> crate::FordAcquisitionStatus {
        let state = self
            .shared
            .state
            .read()
            .unwrap_or_else(|poison| poison.into_inner());
        state
            .ford_polling
            .status(self.shared.effective_connection(&state).vehicle_connected)
    }

    /// Explicitly select enhanced channels for this connection only. No bus changes.
    pub fn configure_ford_acquisition(
        &self,
        ids: Vec<String>,
    ) -> Result<crate::FordAcquisitionStatus, EngineError> {
        match self.execute(Request::FordAcquisition(ids), Duration::from_secs(5))? {
            Reply::FordAcquisition(status) => Ok(status),
            _ => Err(internal_reply_error()),
        }
    }

    pub fn stop_recording(&self) -> Result<RecordingStatus, EngineError> {
        self.shared
            .recorder
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .stop()
    }

    pub fn recordings(&self) -> Result<Vec<RecordingDescriptor>, EngineError> {
        crate::recording::list(&self.shared.data_dir)
    }

    pub fn recording(&self, id: &str) -> Result<RecordedSession, EngineError> {
        crate::recording::load(&self.shared.data_dir, id)
    }

    pub fn export_csv(&self, id: &str) -> Result<String, EngineError> {
        crate::recording::export_csv(&self.shared.data_dir, id)
    }

    pub fn capabilities(&self) -> Vec<CapabilityDescriptor> {
        use CapabilityAvailability::{Available, RequiresConnection, Unavailable};
        use CapabilityImplementation::{Blocked, Implemented, NotImplemented, Partial};
        let connection = self.connection_status();
        let connected = connection.vehicle_connected;
        let ford = ford_read_availability(&connection);
        let live = if connected {
            Available
        } else {
            RequiresConnection
        };
        let mut capabilities = Vec::new();
        for (id, label, implementation, availability, reason) in [
            ("native.serial_discovery", "Native serial adapter discovery", Implemented, Available, "Discovery identifies OS serial interfaces, not vehicle connectivity"),
            ("obd2.telemetry", "Read-only generic OBD-II telemetry", Implemented, live, "36 approved decoders; actual availability follows vehicle-supported PID bitmaps and real replies"),
            ("obd2.readiness", "Generic emissions readiness", Implemented, live, "Mode 01 PIDs 01 and 41; drive-cycle reserved fields stay absent and unsupported monitors remain explicit"),
            ("obd2.trouble_codes", "Stored, pending, and permanent DTC reads", Implemented, live, "Modes 03, 07, and 0A; no dictionary or repair claim; per-mode errors remain visible"),
            ("obd2.vehicle_identity", "Available generic vehicle identity", Implemented, live, "Read advertised Mode 09 identity; no inferred VIN, calibration, or ECU identity"),
            ("recording.sqlite", "Durable native telemetry recording", Implemented, live, "Requires fresh real cached observations; bounded to 10000 snapshots or 64 MiB per recording"),
            ("recording.replay", "Explicit offline recorded-session replay", Implemented, Available, "Loads saved observations without vehicle I/O; recorded data never establishes a live connection"),
            ("recording.csv", "Native recorded-observation CSV export", Implemented, Available, "Exports an existing recording UUID only"),
            ("fobd.enhanced_diagnostics", "Ford source-attributed signal reads", Partial, ford, "Requires negotiated 11-bit 500k CAN. Explicit UDS22 reads and opt-in continuous acquisition for 12 source-attributed F-150 definitions, with per-responder widgets/recording and individual failed-channel suspension. Selection clears on disconnect. Public 2017-family captures are not Raptor/calibration validation. No full topology, MS-CAN switching or FORScan parity"),
            ("holley.ble", "Holley BLE diagnostics", NotImplemented, Unavailable, "No native Holley BLE transport or verified protocol implementation"),
            ("j2534", "J2534 pass-through", NotImplemented, Unavailable, "No native pass-through provider is implemented"),
            ("can.raw_capture", "Raw CAN capture", NotImplemented, Unavailable, "No independent CAN interface or capture owner is implemented"),
            ("can.trace_import", "Offline compact CAN log import and analysis", Implemented, Available, "CAN-005+012: bounded can-utils compact log inspection with per-ID statistical analysis. Classical/RTR/FD frames, per-line errors, frame counts, timing, and payload change stats. Recorded provenance only; no adapter access, capture, bus replay, DBC or ASC/PCAP import"),
            ("can.isotp", "General ISO-TP transport", NotImplemented, Unavailable, "Limited ELM OBD response normalization is not a general ISO-TP transport"),
            ("uds", "UDS diagnostics", Partial, ford, "Requires negotiated 11-bit 500k CAN. Catalog-scoped Ford service22 reads only. General UDS sessions, module discovery and security access are not implemented"),
            ("obd2.freeze_frame", "Freeze-frame diagnostics", Implemented, live, "Mode 02 catalog reads matched to frame and causal-DTC responder; per-responder observations and partial-read errors retained"),
            ("native.tcp_elm", "Wi-Fi / TCP ELM adapters", Implemented, Available, "TCP ELM adapter via tcp:host:port adapter_id; same read-only OBD policy as serial"),
            ("obd2.custom_definitions", "Custom PID definitions and conversions", NotImplemented, Unavailable, "AndrOBD parity ADB-014/015: native decoding is a fixed reviewed catalog, not a user definition importer"),
            ("obd2.dtc_descriptions", "Generic trouble-code descriptions", Partial, Available, "Static English OBD-II generic P0xxx/C0xxx/B0xxx/U0xxx descriptions; no localized or manufacturer dictionary"),
            ("native.extension_providers", "GPS, inertial and MQTT extension providers", NotImplemented, Unavailable, "AndrOBD parity ADB-025..028: agent cards and plugin manifests are definitions, not running sensor or broker providers"),
            ("can.dbc", "DBC signal decoding", NotImplemented, Unavailable, "CAN-007: no native signed/endian/multiplexed DBC decoder is implemented"),
            ("can.j1939", "J1939 diagnostics", NotImplemented, Unavailable, "CAN-011: generic OBD-II support does not implement PGN/SPN or J1939 transport semantics"),
            ("freediag.legacy_protocols", "FreeDiag legacy protocol coverage", NotImplemented, Unavailable, "ELM generic OBD negotiation is not a native FreeDiag protocol implementation"),
            ("vehicle.mutation", "Vehicle-changing operations", Blocked, Unavailable, "Clear-DTC, output control, raw CAN injection, configuration, security access, and firmware writes are denied"),
        ] {
            capabilities.push(CapabilityDescriptor {
                id: id.into(),
                label: label.into(),
                implementation,
                availability,
                access: if implementation == Blocked { CapabilityAccess::Blocked } else { CapabilityAccess::ReadOnly },
                reason: Some(reason.into()),
            });
        }
        capabilities
    }

    fn execute(&self, request: Request, timeout: Duration) -> Result<Reply, EngineError> {
        if self.shared.shutdown.load(Ordering::Acquire)
            || !self.shared.owner_alive.load(Ordering::Acquire)
        {
            return Err(EngineError::new(
                ErrorCode::Unavailable,
                "The native serial owner is not running",
            ));
        }
        let (response, receiver) = mpsc::channel();
        let id = self.shared.next_request.fetch_add(1, Ordering::Relaxed);
        let envelope = Envelope {
            id,
            request,
            generation: self.shared.generation.load(Ordering::Acquire),
            deadline: Instant::now() + timeout,
            response,
        };
        match self.sender.try_send(envelope) {
            Ok(()) => {}
            Err(TrySendError::Full(_)) => return Err(EngineError::new(ErrorCode::Unavailable, "The bounded serial request queue is full; retry after the current operation finishes")),
            Err(TrySendError::Disconnected(_)) => return Err(EngineError::new(ErrorCode::Unavailable, "The exclusive serial owner has stopped")),
        }
        match receiver.recv_timeout(timeout + Duration::from_millis(200)) {
            Ok(result) => result,
            Err(RecvTimeoutError::Timeout) => {
                if self.shared.active_request.load(Ordering::Acquire) == id {
                    self.cancel("An active public request timed out; the old serial owner must release its handle before another connection");
                }
                Err(EngineError::new(
                    ErrorCode::Timeout,
                    "The bounded native request deadline expired; cancellation was requested",
                ))
            }
            Err(RecvTimeoutError::Disconnected) => Err(EngineError::new(
                ErrorCode::Unavailable,
                "The serial owner stopped before returning a response",
            )),
        }
    }

    fn cancel(&self, reason: &str) {
        self.shared.generation.fetch_add(1, Ordering::AcqRel);
        let mut state = self
            .shared
            .state
            .write()
            .unwrap_or_else(|poison| poison.into_inner());
        state.connection.state = ConnectionState::Disconnecting;
        state.connection.vehicle_connected = false;
        state.connection.error = Some(reason.into());
        state.connection.updated_at = Utc::now();
    }
}

impl Drop for ObdBot {
    fn drop(&mut self) {
        self.shared.shutdown.store(true, Ordering::Release);
        self.shared.generation.fetch_add(1, Ordering::AcqRel);
        if let Some(owner) = self.owner.take() {
            let deadline = Instant::now() + Duration::from_secs(1);
            while !owner.is_finished() && Instant::now() < deadline {
                thread::sleep(Duration::from_millis(5));
            }
            if owner.is_finished() {
                let _ = owner.join();
            }
        }
    }
}

fn owner_loop(shared: &Shared, receiver: Receiver<Envelope>) {
    let definitions = crate::signals::definitions();
    let mut connection: Option<ElmConnection> = None;
    let mut generation = shared.generation.load(Ordering::Acquire);
    let mut scheduler = PollScheduler::new(definitions.len(), Instant::now());
    let mut next_health = Instant::now() + HEALTH_INTERVAL;
    while !shared.shutdown.load(Ordering::Acquire) {
        let current_generation = shared.generation.load(Ordering::Acquire);
        if current_generation != generation {
            connection = None;
            publish_closed(shared, None);
            generation = current_generation;
            scheduler = PollScheduler::new(definitions.len(), Instant::now());
        }
        let wait = connection
            .as_ref()
            .map_or(Duration::from_millis(50), |active| {
                scheduler.wait_time(
                    &definitions,
                    &active.supported_pids,
                    next_health,
                    Instant::now(),
                )
            });
        match receiver.recv_timeout(wait) {
            Ok(envelope) => {
                if envelope.generation != shared.generation.load(Ordering::Acquire) {
                    let _ = envelope.response.send(Err(EngineError::new(
                        ErrorCode::Disconnected,
                        "The queued request was cancelled before it could access the adapter",
                    )));
                } else if Instant::now() >= envelope.deadline {
                    let _ = envelope.response.send(Err(EngineError::new(
                        ErrorCode::Timeout,
                        "The queued request expired before serial access",
                    )));
                } else {
                    shared.active_request.store(envelope.id, Ordering::Release);
                    generation = envelope.generation;
                    let context = OperationContext {
                        deadline: envelope.deadline,
                        generation,
                        current_generation: &shared.generation,
                        shutdown: &shared.shutdown,
                    };
                    let result = match envelope.request {
                        Request::Connect(requested) => {
                            let reply = connect_owned(shared, &mut connection, requested, &context);
                            if reply.is_ok() {
                                scheduler = PollScheduler::new(definitions.len(), Instant::now());
                                next_health = Instant::now() + HEALTH_INTERVAL;
                            }
                            reply
                        }
                        Request::Disconnect => {
                            connection = None;
                            publish_closed(shared, None);
                            Ok(Reply::Connection(shared.connection_status()))
                        }
                        Request::Observe(id) => {
                            let index = definitions
                                .iter()
                                .position(|definition| definition.id == id)
                                .unwrap();
                            let definition = &definitions[index];
                            let started = Instant::now();
                            scheduler.started(started);
                            observe_owned(shared, &mut connection, definition, &context).map(
                                |observation| {
                                    scheduler.completed(index, definition, started);
                                    Reply::Observation(observation)
                                },
                            )
                        }
                        Request::Diagnostics => {
                            diagnostics_owned(shared, &mut connection, &context)
                        }
                        Request::FreezeFrame(frame) => {
                            freeze_frame_owned(shared, &mut connection, frame, &context)
                        }
                        Request::FordObserve(id) => {
                            scheduler.started(Instant::now());
                            ford_observe_owned(shared, &mut connection, &id, &context)
                        }
                        Request::FordAcquisition(ids) => {
                            let status = shared.connection_status();
                            if !ids.is_empty()
                                && ford_read_availability(&status)
                                    != CapabilityAvailability::Available
                            {
                                Err(EngineError::new(ErrorCode::Unavailable,
                                    "Connect on 11-bit 500-kbit CAN before selecting enhanced acquisition"))
                            } else {
                                let mut state = shared
                                    .state
                                    .write()
                                    .unwrap_or_else(|poison| poison.into_inner());
                                state.ford_polling.replace(&ids, Instant::now()).map(|()| {
                                    Reply::FordAcquisition(
                                        state.ford_polling.status(status.vehicle_connected),
                                    )
                                })
                            }
                        }
                    };
                    let _ = envelope.response.send(result);
                    shared.active_request.store(0, Ordering::Release);
                }
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => break,
        }
        if connection.is_some() && shared.generation.load(Ordering::Acquire) == generation {
            if Instant::now() >= next_health {
                let context = OperationContext {
                    deadline: Instant::now() + QUERY_TIMEOUT,
                    generation,
                    current_generation: &shared.generation,
                    shutdown: &shared.shutdown,
                };
                let health = connection
                    .as_mut()
                    .unwrap()
                    .query(1, Some(0), QUERY_TIMEOUT, &context)
                    .and_then(|response| {
                        let (_, bytes) = response.require_payload(1, Some(0))?;
                        crate::protocol::supported_pids(0, &bytes).map(|_| ())
                    });
                match health {
                    Ok(()) => shared.mark_vehicle_response(),
                    Err(error)
                        if error.code.is_transport_failure()
                            || !shared.connection_status().vehicle_connected =>
                    {
                        close_failed(shared, &mut connection, &error);
                    }
                    Err(error) => tracing::warn!(code = %error.code, error = %error.message,
                        "Health response unavailable; retaining the connection only while other verified vehicle responses remain fresh"),
                }
                next_health = Instant::now() + HEALTH_INTERVAL;
            }
            let ford_id = shared
                .state
                .read()
                .unwrap_or_else(|poison| poison.into_inner())
                .ford_polling
                .select(Instant::now());
            if let Some(id) = ford_id.filter(|_| connection.is_some()) {
                scheduler.started(Instant::now());
                let context = OperationContext {
                    deadline: Instant::now() + Duration::from_secs(5),
                    generation,
                    current_generation: &shared.generation,
                    shutdown: &shared.shutdown,
                };
                let result = ford_observe_owned(shared, &mut connection, &id, &context);
                let report = match &result {
                    Ok(Reply::FordObservation(report)) => Ok(report),
                    Err(error) => Err(error),
                    _ => unreachable!("Ford observation reply"),
                };
                shared
                    .state
                    .write()
                    .unwrap_or_else(|poison| poison.into_inner())
                    .ford_polling
                    .completed(&id, report, Instant::now());
            } else if let Some(active) = connection.as_ref() {
                let selected =
                    scheduler.select(&definitions, &active.supported_pids, Instant::now());
                if let Some(index) = selected {
                    let definition = &definitions[index];
                    let started = Instant::now();
                    scheduler.started(started);
                    let context = OperationContext {
                        deadline: Instant::now() + QUERY_TIMEOUT,
                        generation,
                        current_generation: &shared.generation,
                        shutdown: &shared.shutdown,
                    };
                    let _ = observe_owned(shared, &mut connection, definition, &context);
                    scheduler.completed(index, definition, started);
                    shared
                        .state
                        .write()
                        .unwrap_or_else(|poison| poison.into_inner())
                        .ford_polling
                        .generic_completed();
                }
            }
        }
        let snapshot = shared.snapshot();
        shared
            .recorder
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .tick(&snapshot);
    }
    drop(connection);
    publish_closed(shared, None);
}

fn connect_owned(
    shared: &Shared,
    connection: &mut Option<ElmConnection>,
    requested: Option<String>,
    context: &OperationContext<'_>,
) -> Result<Reply, EngineError> {
    if connection.is_some() {
        let status = shared.connection_status();
        if status.vehicle_connected
            && requested
                .as_ref()
                .is_none_or(|id| Some(id) == status.adapter_id.as_ref())
        {
            return Ok(Reply::Connection(status));
        }
        return Err(EngineError::new(
            ErrorCode::Unavailable,
            "Disconnect the existing exclusive serial owner before selecting another adapter",
        ));
    }
    let adapter = crate::discovery::select(requested.as_deref())?;
    context.check()?;
    {
        let mut state = shared
            .state
            .write()
            .unwrap_or_else(|poison| poison.into_inner());
        *state = CachedState::new();
        state.connection.state = ConnectionState::Connecting;
        state.connection.adapter_id = Some(adapter.id.clone());
        state.connection.updated_at = Utc::now();
    }
    tracing::info!(adapter_id = %adapter.id, "Opening the exclusive native ELM serial owner");
    match ElmConnection::connect(&adapter, context) {
        Ok(connected) => {
            context.check()?;
            let mut state = shared
                .state
                .write()
                .unwrap_or_else(|poison| poison.into_inner());
            state.connection = ConnectionStatus {
                state: ConnectionState::Connected,
                adapter_id: Some(adapter.id.clone()),
                protocol: Some(connected.protocol.clone()),
                vehicle_connected: true,
                error: None,
                updated_at: Utc::now(),
            };
            state.last_vehicle_response = Some(Instant::now());
            for observation in state.observations.values_mut() {
                observation.source_id = Some(adapter.id.clone());
                observation.reason = Some(if observation.signal_id.starts_with("fobd.") {
                    "Not read yet: this Ford channel requires an explicit enhanced read; vehicle applicability is not verified".into()
                } else {
                    "Waiting for the first supported-PID response from the native acquisition owner"
                        .into()
                });
            }
            for definition in crate::signals::definitions() {
                let (_, pid) = definition.obd_request().expect("generic catalog entry");
                if connected.supported_pids.contains(&pid) {
                    state.supported.insert(definition.id.clone());
                } else {
                    let known = connected.support_status(pid) == Some(false);
                    if let Some(observation) = state.observations.get_mut(&definition.id) {
                        observation.source_id = Some(adapter.id.clone());
                        observation.quality = if known {
                            ObservationQuality::Unsupported
                        } else {
                            ObservationQuality::Unavailable
                        };
                        observation.reason = Some(if known {
                            "This vehicle's supported-PID bitmap does not advertise this signal"
                                .into()
                        } else {
                            "The signal's supported-PID page could not be established".into()
                        });
                    }
                }
            }
            drop(state);
            *connection = Some(connected);
            Ok(Reply::Connection(shared.connection_status()))
        }
        Err(error) => {
            close_failed(shared, connection, &error);
            Err(error)
        }
    }
}

fn observe_owned(
    shared: &Shared,
    connection: &mut Option<ElmConnection>,
    definition: &SignalDefinition,
    context: &OperationContext<'_>,
) -> Result<SignalObservation, EngineError> {
    context.check()?;
    if connection.is_none() || !shared.connection_status().vehicle_connected {
        return Err(EngineError::new(
            ErrorCode::Disconnected,
            "No validated live vehicle connection is available",
        ));
    }
    {
        let state = shared
            .state
            .read()
            .unwrap_or_else(|poison| poison.into_inner());
        // Match the scheduler's start-to-start contract. Using response time here
        // skipped a due request and reset its deadline for another full interval.
        if !state.query_due(
            &definition.id,
            definition.minimum_interval_ms,
            Instant::now(),
        ) {
            if let Some(observation) = state.observations.get(&definition.id) {
                return Ok(observation.clone());
            }
        }
    }
    let source = shared.connection_status().adapter_id;
    let active = connection.as_mut().unwrap();
    let (mode, pid) = definition.obd_request().ok_or_else(|| {
        EngineError::new(ErrorCode::InvalidInput, "Expected a generic OBD request")
    })?;
    if !active.supported_pids.contains(&pid) {
        return Ok(shared.snapshot().observations[&definition.id].clone());
    }
    let query_started = Instant::now();
    shared
        .state
        .write()
        .unwrap_or_else(|poison| poison.into_inner())
        .last_query_started
        .insert(definition.id.clone(), query_started);
    let response = active.query(mode, Some(pid), QUERY_TIMEOUT, context);
    {
        let mut state = shared
            .state
            .write()
            .unwrap_or_else(|poison| poison.into_inner());
        let timing = state.timings.entry(definition.id.clone()).or_default();
        timing.requested_interval_ms = definition.minimum_interval_ms;
        timing.query_count = timing.query_count.saturating_add(1);
        timing.last_query_finished_at = Some(Utc::now());
        timing.last_query_duration_ms = Some(duration_ms(query_started.elapsed()));
    }
    let module_observations = match response {
        Ok(response) => decode_generic_responses(definition, &response, source.clone()),
        Err(error) if !error.code.is_transport_failure() => {
            vec![missing_observation(definition, source, &error)]
        }
        Err(error) => {
            close_failed(shared, connection, &error);
            publish_signal_failure(shared, definition, source, &error);
            return Err(error);
        }
    };
    let mut observation = module_observations
        .iter()
        .find(|observation| observation.value.is_some())
        .unwrap_or(&module_observations[0])
        .clone();
    if observation.value.is_some() {
        shared.mark_vehicle_response();
    }
    if module_observations.len() > 1 {
        let selection = "Dashboard selection: first successfully decoded response; all responders retained in module_observations";
        observation.reason = Some(match observation.reason {
            Some(reason) => format!("{reason}; {selection}"),
            None => selection.into(),
        });
    }
    let mut state = shared
        .state
        .write()
        .unwrap_or_else(|poison| poison.into_inner());
    if observation.value.is_some() {
        let now = Instant::now();
        let interval = state
            .last_successful_samples
            .insert(definition.id.clone(), now)
            .map(|previous| duration_ms(now.duration_since(previous)));
        let timing = state.timings.entry(definition.id.clone()).or_default();
        timing.successful_sample_count = timing.successful_sample_count.saturating_add(1);
        timing.last_sample_interval_ms = interval;
        timing.longest_sample_interval_ms = timing.longest_sample_interval_ms.max(interval);
        state.observation_times.insert(definition.id.clone(), now);
    } else {
        state.observation_times.remove(&definition.id);
    }
    state
        .observations
        .insert(definition.id.clone(), observation.clone());
    state
        .module_observations
        .insert(definition.id.clone(), module_observations);
    Ok(observation)
}

fn decode_generic_responses(
    definition: &SignalDefinition,
    response: &crate::protocol::ParsedResponse,
    source: Option<String>,
) -> Vec<SignalObservation> {
    let (mode, pid) = definition.obd_request().expect("generic definition");
    let payloads = response.payloads(mode, Some(pid));
    if payloads.is_empty() {
        let error = response
            .require_payload(mode, Some(pid))
            .expect_err("no positive payloads");
        return vec![missing_observation(definition, source, &error)];
    }
    payloads
        .into_iter()
        .map(|(module, bytes)| {
            let mut observation = match crate::signals::decode(pid, &bytes) {
                Ok(value) => SignalObservation {
                    signal_id: definition.id.clone(),
                    source_id: source.clone(),
                    module_id: module.clone(),
                    observed_at: Some(Utc::now()),
                    value: Some(value),
                    unit: definition.unit.clone(),
                    quality: ObservationQuality::Live,
                    reason: (!response.issues.is_empty()).then(|| response.issues.join("; ")),
                    raw_hex: Some(response.raw_hex.clone()),
                    state: None,
                    provenance: None,
                },
                Err(error) => missing_observation(definition, source.clone(), &error),
            };
            observation.module_id = module;
            observation.raw_hex = Some(response.raw_hex.clone());
            observation
        })
        .collect()
}

fn diagnostics_owned(
    shared: &Shared,
    connection: &mut Option<ElmConnection>,
    context: &OperationContext<'_>,
) -> Result<Reply, EngineError> {
    context.check()?;
    let status = shared.connection_status();
    if !status.vehicle_connected || connection.is_none() {
        return Err(EngineError::new(
            ErrorCode::Disconnected,
            "Connect to a validated vehicle before reading diagnostics",
        ));
    }
    let (mut report, fatal, observed) =
        crate::diagnostics::collect(connection.as_mut().unwrap(), context, status);
    if let Some(error) = fatal {
        close_failed(shared, connection, &error);
    } else if observed {
        shared.mark_vehicle_response();
    }
    report.connection = shared.connection_status();
    Ok(Reply::Diagnostics(report))
}

fn freeze_frame_owned(
    shared: &Shared,
    connection: &mut Option<ElmConnection>,
    frame: u8,
    context: &OperationContext<'_>,
) -> Result<Reply, EngineError> {
    context.check()?;
    let status = shared.connection_status();
    if !status.vehicle_connected || connection.is_none() {
        return Err(EngineError::new(
            ErrorCode::Disconnected,
            "Connect to a validated vehicle before reading freeze-frame data",
        ));
    }
    let (mut report, fatal, observed) =
        crate::diagnostics::read_freeze_frame(connection.as_mut().unwrap(), context, status, frame);
    if let Some(error) = fatal {
        close_failed(shared, connection, &error);
    } else if observed {
        shared.mark_vehicle_response();
    }
    report.connection = shared.connection_status();
    Ok(Reply::FreezeFrame(report))
}

fn ford_observe_owned(
    shared: &Shared,
    connection: &mut Option<ElmConnection>,
    signal_id: &str,
    context: &OperationContext<'_>,
) -> Result<Reply, EngineError> {
    context.check()?;
    let status = shared.connection_status();
    let definition = *crate::fobd::lookup(signal_id)
        .ok_or_else(|| EngineError::new(ErrorCode::InvalidInput, "Unknown Ford signal ID"))?;
    let active = connection
        .as_mut()
        .filter(|_| status.vehicle_connected)
        .ok_or_else(|| {
            EngineError::new(
                ErrorCode::Disconnected,
                "No validated live vehicle connection",
            )
        })?;
    let query_started = Instant::now();
    let response = active.query_ford(&definition, QUERY_TIMEOUT, context);
    let mut report = FordReadReport {
        definition,
        provenance: crate::fobd::PROVENANCE,
        connection: status.clone(),
        observations: Vec::new(),
        errors: Vec::new(),
        raw_response: None,
        semantic_applicability_verified: false,
    };
    match response {
        Ok(response) => {
            report.raw_response = Some(response.raw_hex);
            for issue in response.issues {
                report.errors.push(DiagnosticError {
                    target: signal_id.into(),
                    code: ErrorCode::DecodeFailure,
                    message: issue,
                });
            }
            for frame in response.frames {
                let response_id = frame
                    .module_id
                    .as_deref()
                    .and_then(|id| u16::from_str_radix(id, 16).ok());
                let Some(response_id) = response_id else {
                    report.errors.push(DiagnosticError { target: signal_id.into(), code: ErrorCode::DecodeFailure,
                        message: "Ford data requires an actual CAN responder identity; unattributed payload ignored".into() });
                    continue;
                };
                match crate::fobd::decode(&definition, response_id, &frame.bytes) {
                    Ok(decoded) => report.observations.push(FordSignalReading {
                        signal_id: definition.id.into(),
                        source_id: status.adapter_id.clone(),
                        response_can_id: response_id,
                        expected_module_id: decoded.module_id.map(str::to_owned),
                        observed_at: Utc::now(),
                        value: decoded.value,
                        state_label: decoded.label.map(str::to_owned),
                        unit: definition.unit.into(),
                        raw_payload_hex: frame
                            .bytes
                            .iter()
                            .map(|byte| format!("{byte:02X}"))
                            .collect(),
                    }),
                    Err(error) => report.errors.push(DiagnosticError {
                        target: format!("{signal_id}/{response_id:03X}"),
                        code: error.code,
                        message: error.message,
                    }),
                }
            }
            if !report.observations.is_empty() {
                shared.mark_vehicle_response();
            }
            if report.observations.is_empty() && report.errors.is_empty() {
                report.errors.push(DiagnosticError {
                    target: signal_id.into(),
                    code: ErrorCode::Unavailable,
                    message: "No matching Ford response was received on the active bus".into(),
                });
            }
        }
        Err(error) => {
            if error.code.is_transport_failure() {
                close_failed(shared, connection, &error);
            }
            report.errors.push(DiagnosticError {
                target: signal_id.into(),
                code: error.code,
                message: error.message,
            });
        }
    }
    report.connection = shared.connection_status();
    {
        let mut state = shared
            .state
            .write()
            .unwrap_or_else(|poison| poison.into_inner());
        cache_ford_report(&mut state, &report, query_started.elapsed());
    }
    Ok(Reply::FordObservation(report))
}

fn cache_ford_report(state: &mut CachedState, report: &FordReadReport, query_duration: Duration) {
    let now = Instant::now();
    for response_id in report.definition.response_ids {
        let id = crate::fobd::observation_id(report.definition.id, *response_id);
        let reading = report
            .observations
            .iter()
            .find(|reading| reading.response_can_id == *response_id);
        let timing = state.timings.entry(id.clone()).or_default();
        timing.requested_interval_ms = report.definition.minimum_interval_ms;
        timing.query_count = timing.query_count.saturating_add(1);
        timing.last_query_finished_at = Some(Utc::now());
        timing.last_query_duration_ms = Some(duration_ms(query_duration));
        let observation = if let Some(reading) = reading {
            let interval = state
                .last_successful_samples
                .insert(id.clone(), now)
                .map(|previous| duration_ms(now.duration_since(previous)));
            timing.successful_sample_count = timing.successful_sample_count.saturating_add(1);
            timing.last_sample_interval_ms = interval;
            timing.longest_sample_interval_ms = timing.longest_sample_interval_ms.max(interval);
            state.observation_times.insert(id.clone(), now);
            state.supported.insert(id.clone());
            SignalObservation {
                signal_id: id.clone(),
                source_id: reading.source_id.clone(),
                module_id: Some(format!("{:03X}", reading.response_can_id)),
                observed_at: Some(reading.observed_at),
                value: Some(reading.value),
                unit: Some(reading.unit.clone()),
                quality: ObservationQuality::Live,
                reason: Some(crate::fobd::PROVENANCE.vehicle_applicability.into()),
                raw_hex: report
                    .raw_response
                    .clone()
                    .or_else(|| Some(reading.raw_payload_hex.clone())),
                state: (!report.definition.enum_values.is_empty()).then(|| {
                    crate::SignalState::Enumeration {
                        raw: reading.value as u64,
                        label: reading.state_label.clone(),
                    }
                }),
                provenance: Some(crate::fobd::provenance("live")),
            }
        } else {
            state.observation_times.remove(&id);
            let target = format!("{}/{response_id:03X}", report.definition.id);
            let error = report
                .errors
                .iter()
                .find(|error| error.target == target)
                .or_else(|| {
                    report
                        .errors
                        .iter()
                        .find(|error| error.target == report.definition.id)
                });
            SignalObservation {
                signal_id: id.clone(), source_id: report.connection.adapter_id.clone(), module_id: None,
                observed_at: None, value: None, unit: Some(report.definition.unit.into()),
                quality: match error.map(|error| error.code) {
                    Some(ErrorCode::Unsupported) => ObservationQuality::Unsupported,
                    Some(ErrorCode::DecodeFailure | ErrorCode::IoFailure | ErrorCode::Disconnected | ErrorCode::Timeout) => ObservationQuality::Error,
                    _ => ObservationQuality::NoData,
                },
                reason: Some(error.map(|error| error.message.clone()).unwrap_or_else(|| format!("No matching reply from CAN {response_id:03X}; a candidate address is not a detected module"))),
                raw_hex: report.raw_response.clone(), state: None,
                provenance: Some(crate::fobd::provenance("definition")),
            }
        };
        state.observations.insert(id, observation);
    }
}

fn close_failed(shared: &Shared, connection: &mut Option<ElmConnection>, error: &EngineError) {
    *connection = None;
    publish_closed(shared, Some(error));
    tracing::warn!(code = %error.code, error = %error.message, "The native serial owner released its failed connection");
}

fn publish_closed(shared: &Shared, error: Option<&EngineError>) {
    {
        let mut state = shared
            .state
            .write()
            .unwrap_or_else(|poison| poison.into_inner());
        state.connection.vehicle_connected = false;
        state.connection.state = if error.is_some() {
            ConnectionState::Error
        } else {
            ConnectionState::Disconnected
        };
        state.connection.error = error.map(|error| error.message.clone());
        state.connection.updated_at = Utc::now();
        if error.is_none() {
            state.connection.adapter_id = None;
            state.connection.protocol = None;
        }
        state.supported.clear();
        state.ford_polling = crate::ford_acquisition::FordPolling::default();
        state.last_vehicle_response = None;
        for observation in state.observations.values_mut() {
            if observation.value.is_some() {
                observation.quality = ObservationQuality::Stale;
                observation.reason = Some("The serial owner released the live connection; the original observation timestamp is preserved".into());
            } else {
                observation.quality = ObservationQuality::Unavailable;
                observation.reason = Some(
                    error
                        .map(|error| error.message.clone())
                        .unwrap_or_else(|| "No validated live vehicle connection".into()),
                );
            }
        }
    }
    shared.stop_recording(
        error
            .map(|error| error.message.as_str())
            .unwrap_or("Recording stopped because the serial owner disconnected"),
    );
}

fn empty_observations(reason: &str) -> BTreeMap<String, SignalObservation> {
    crate::signals::all_definitions()
        .into_iter()
        .map(|definition| {
            (
                definition.id.clone(),
                SignalObservation {
                    signal_id: definition.id,
                    source_id: None,
                    module_id: None,
                    observed_at: None,
                    value: None,
                    unit: definition.unit,
                    quality: ObservationQuality::Unavailable,
                    reason: Some(reason.into()),
                    raw_hex: None,
                    state: None,
                    provenance: definition.provenance,
                },
            )
        })
        .collect()
}

fn missing_observation(
    definition: &SignalDefinition,
    source: Option<String>,
    error: &EngineError,
) -> SignalObservation {
    SignalObservation {
        signal_id: definition.id.clone(),
        source_id: source,
        module_id: None,
        observed_at: Some(Utc::now()),
        value: None,
        unit: definition.unit.clone(),
        quality: match error.code {
            ErrorCode::Unsupported => ObservationQuality::Unsupported,
            ErrorCode::DecodeFailure => ObservationQuality::Error,
            _ => ObservationQuality::NoData,
        },
        reason: Some(error.message.clone()),
        raw_hex: None,
        state: None,
        provenance: definition.provenance.clone(),
    }
}

fn internal_reply_error() -> EngineError {
    EngineError::new(
        ErrorCode::IoFailure,
        "The serial owner returned an unexpected typed reply",
    )
}

fn duration_ms(duration: Duration) -> u64 {
    u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
}

fn ford_read_availability(connection: &ConnectionStatus) -> CapabilityAvailability {
    if !connection.vehicle_connected {
        CapabilityAvailability::RequiresConnection
    } else if connection.protocol.as_deref() == Some("iso_15765_4_can_11bit_500k") {
        CapabilityAvailability::Available
    } else {
        CapabilityAvailability::Unavailable
    }
}

fn publish_signal_failure(
    shared: &Shared,
    definition: &SignalDefinition,
    source: Option<String>,
    error: &EngineError,
) {
    let mut observation = missing_observation(definition, source, error);
    observation.quality = ObservationQuality::Error;
    observation.observed_at = None;
    let mut state = shared
        .state
        .write()
        .unwrap_or_else(|poison| poison.into_inner());
    state.observation_times.remove(&definition.id);
    state
        .observations
        .insert(definition.id.clone(), observation);
}

#[cfg(test)]
mod capability_tests {
    #[test]
    fn acquisition_spacing_is_from_request_start_not_response_completion() {
        use std::time::{Duration, Instant};
        let mut state = super::CachedState::new();
        let id = "obd2.engine_speed";
        let started = Instant::now();
        state.last_query_started.insert(id.into(), started);
        state
            .observation_times
            .insert(id.into(), started + Duration::from_millis(80));
        assert!(!state.query_due(id, 200, started + Duration::from_millis(199)));
        assert!(state.query_due(id, 200, started + Duration::from_millis(200)));
        assert!(state.query_due(id, 200, started + Duration::from_millis(400)));
        assert!(state.query_due("obd2.vehicle_speed", 200, started));
    }

    #[test]
    fn generic_read_retains_malformed_and_valid_ecus_separately() {
        let definition = crate::signals::definitions()
            .into_iter()
            .find(|d| d.obd_request() == Some((1, 0x0C)))
            .unwrap();
        let response =
            crate::protocol::parse_response("7E8 03 41 0C 0F\n7E9 04 41 0C 0F A0", "010C").unwrap();
        let readings =
            super::decode_generic_responses(&definition, &response, Some("test-adapter".into()));
        assert_eq!(readings.len(), 2);
        assert_eq!(readings[0].module_id.as_deref(), Some("7E8"));
        assert!(readings[0].value.is_none());
        assert_eq!(readings[1].module_id.as_deref(), Some("7E9"));
        assert_eq!(readings[1].value, Some(1000.0));
    }
    use super::*;

    #[test]
    fn ford_responders_share_the_native_cache_without_colliding() {
        let mut state = CachedState::new();
        let definition = *crate::fobd::lookup("fobd.transmission.fluid_temperature").unwrap();
        let observed_at = Utc::now();
        let readings = [0x7E8, 0x7E9]
            .into_iter()
            .enumerate()
            .map(|(index, response_can_id)| FordSignalReading {
                signal_id: definition.id.into(),
                source_id: Some("decoder-unit-check".into()),
                response_can_id,
                expected_module_id: None,
                observed_at,
                value: 80.0 + index as f64,
                state_label: None,
                unit: definition.unit.into(),
                raw_payload_hex: "621E1C0500".into(),
            })
            .collect();
        let mut report = FordReadReport {
            definition,
            provenance: crate::fobd::PROVENANCE,
            connection: ConnectionStatus::disconnected(),
            observations: readings,
            errors: vec![],
            raw_response: None,
            semantic_applicability_verified: false,
        };
        cache_ford_report(&mut state, &report, Duration::from_millis(150));
        let pcm_id = crate::fobd::observation_id(definition.id, 0x7E8);
        let tcm_id = crate::fobd::observation_id(definition.id, 0x7E9);
        assert_eq!(state.observations[&pcm_id].value, Some(80.0));
        assert_eq!(state.observations[&tcm_id].value, Some(81.0));
        assert_eq!(
            state.observations[&tcm_id].module_id.as_deref(),
            Some("7E9")
        );
        assert_eq!(state.observations[&tcm_id].observed_at, Some(observed_at));
        assert!(
            !state.observations[&tcm_id]
                .provenance
                .as_ref()
                .unwrap()
                .validated_against_vehicle
        );
        report.observations.pop();
        cache_ford_report(&mut state, &report, Duration::from_millis(200));
        assert_eq!(state.observations[&pcm_id].value, Some(80.0));
        assert_eq!(
            state.observations[&tcm_id].quality,
            ObservationQuality::NoData
        );
        assert!(state.observations[&tcm_id].value.is_none());
    }

    #[test]
    fn candidate_channels_do_not_create_module_or_support_claims() {
        let state = CachedState::new();
        assert!(state.supported.is_empty());
        assert!(state
            .observations
            .values()
            .all(|observation| observation.value.is_none() && observation.module_id.is_none()));
        let definitions = crate::signals::all_definitions();
        let ids: BTreeSet<_> = definitions
            .iter()
            .map(|definition| &definition.id)
            .collect();
        assert_eq!(definitions.len(), ids.len());
        for definition in crate::fobd::signal_definitions() {
            assert!(
                definition.pid.is_none()
                    && definition.mode.is_none()
                    && definition.legacy_command.is_none()
            );
            assert!(
                matches!(definition.request, crate::SignalRequest::FordDid { did, .. } if did > 255)
            );
        }
    }

    #[test]
    fn ford_reads_require_the_supported_live_can_route() {
        let mut connection = ConnectionStatus::disconnected();
        assert_eq!(
            ford_read_availability(&connection),
            CapabilityAvailability::RequiresConnection
        );
        connection.vehicle_connected = true;
        for protocol in [None, Some("iso_9141_2"), Some("iso_15765_4_can_29bit_500k")] {
            connection.protocol = protocol.map(str::to_owned);
            assert_eq!(
                ford_read_availability(&connection),
                CapabilityAvailability::Unavailable
            );
        }
        connection.protocol = Some("iso_15765_4_can_11bit_500k".into());
        assert_eq!(
            ford_read_availability(&connection),
            CapabilityAvailability::Available
        );
    }
}
