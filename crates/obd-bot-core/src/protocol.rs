use std::collections::{BTreeMap, BTreeSet};
use std::io::{Read, Write};
use std::net::ToSocketAddrs;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{Duration, Instant};

use serialport::{ClearBuffer, SerialPort};

use crate::fobd::FordSignalDefinition;
use crate::{AdapterDescriptor, AdapterTransport, EngineError, ErrorCode};

const READ_SLICE: Duration = Duration::from_millis(100);
const MAX_RESPONSE_BYTES: usize = 16_384;
const MAX_PAYLOAD_BYTES: usize = 4096;

/// Unified I/O abstraction over a serial port or a TCP stream.
enum AdapterPort {
    Serial(Box<dyn SerialPort>),
    Tcp(std::net::TcpStream),
}

impl AdapterPort {
    fn set_read_timeout(&mut self, timeout: Duration) -> Result<(), EngineError> {
        match self {
            Self::Serial(port) => port
                .set_timeout(timeout)
                .map_err(|error| EngineError::io("Could not set a bounded serial timeout", error)),
            Self::Tcp(stream) => stream.set_read_timeout(Some(timeout)).map_err(|error| {
                EngineError::io("Could not set a bounded TCP read timeout", error)
            }),
        }
    }

    fn clear_input(&mut self) -> Result<(), EngineError> {
        match self {
            Self::Serial(port) => port
                .clear(ClearBuffer::All)
                .map_err(|error| EngineError::io("Could not clear the serial input", error)),
            Self::Tcp(_) => Ok(()),
        }
    }

    fn set_write_timeout(&mut self, timeout: Duration) -> Result<(), EngineError> {
        match self {
            Self::Serial(port) => port
                .set_timeout(timeout)
                .map_err(|error| EngineError::io("Could not bound adapter writes", error)),
            Self::Tcp(stream) => stream
                .set_write_timeout(Some(timeout))
                .map_err(|error| EngineError::io("Could not bound TCP writes", error)),
        }
    }
}

// OS DNS resolution cannot be cancelled. Keep at most one outstanding resolver,
// while the adapter owner waits with its normal deadline/cancellation checks.
static RESOLVER_ACTIVE: AtomicBool = AtomicBool::new(false);

fn resolve_tcp_addresses(
    address: &str,
    context: &OperationContext<'_>,
) -> Result<Vec<std::net::SocketAddr>, EngineError> {
    context.check()?;
    if let Ok(address) = address.parse() {
        return Ok(vec![address]);
    }
    RESOLVER_ACTIVE
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| {
            EngineError::new(
                ErrorCode::Unavailable,
                "A previous DNS lookup is still pending; use the adapter IP address or retry later",
            )
        })?;
    let address = address.to_owned();
    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    if let Err(error) = std::thread::Builder::new()
        .name("obd-bot-dns".into())
        .spawn(move || {
            let result = address
                .to_socket_addrs()
                .map(|addresses| addresses.take(16).collect());
            RESOLVER_ACTIVE.store(false, Ordering::Release);
            let _ = sender.send(result);
        })
    {
        RESOLVER_ACTIVE.store(false, Ordering::Release);
        return Err(EngineError::io("Could not start bounded DNS lookup", error));
    }
    loop {
        context.check()?;
        match receiver.recv_timeout(
            READ_SLICE.min(context.deadline.saturating_duration_since(Instant::now())),
        ) {
            Ok(result) => {
                context.check()?;
                return result.map_err(|error| {
                    EngineError::io("TCP ELM address could not be resolved", error)
                });
            }
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
            Err(error) => return Err(EngineError::io("TCP address resolver stopped", error)),
        }
    }
}

impl Read for AdapterPort {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        match self {
            Self::Serial(port) => port.read(buf),
            Self::Tcp(stream) => stream.read(buf),
        }
    }
}

impl Write for AdapterPort {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        match self {
            Self::Serial(port) => port.write(buf),
            Self::Tcp(stream) => stream.write(buf),
        }
    }

    fn flush(&mut self) -> std::io::Result<()> {
        match self {
            Self::Serial(port) => port.flush(),
            Self::Tcp(stream) => stream.flush(),
        }
    }
}

pub(crate) struct OperationContext<'a> {
    pub deadline: Instant,
    pub generation: u64,
    pub current_generation: &'a AtomicU64,
    pub shutdown: &'a AtomicBool,
}

impl OperationContext<'_> {
    pub fn check(&self) -> Result<(), EngineError> {
        if self.shutdown.load(Ordering::Acquire)
            || self.current_generation.load(Ordering::Acquire) != self.generation
        {
            return Err(EngineError::new(
                ErrorCode::Disconnected,
                "The serial operation was cancelled; the owner is closing its handle",
            ));
        }
        if Instant::now() >= self.deadline {
            return Err(EngineError::new(
                ErrorCode::Timeout,
                "The operation's total deadline expired",
            ));
        }
        Ok(())
    }
}

#[derive(Clone, Debug)]
pub(crate) struct ResponseFrame {
    pub bytes: Vec<u8>,
    pub module_id: Option<String>,
}

#[derive(Debug)]
pub(crate) struct ParsedResponse {
    pub frames: Vec<ResponseFrame>,
    pub issues: Vec<String>,
    pub raw_hex: String,
}

impl ParsedResponse {
    pub fn payloads(&self, mode: u8, pid: Option<u8>) -> Vec<(Option<String>, Vec<u8>)> {
        let mut frames: Vec<_> = self
            .frames
            .iter()
            .filter_map(|frame| {
                if frame.bytes.first() != Some(&(mode + 0x40)) {
                    return None;
                }
                let offset = if let Some(pid) = pid {
                    if frame.bytes.get(1) != Some(&pid) {
                        return None;
                    }
                    2
                } else {
                    1
                };
                Some((frame.module_id.clone(), frame.bytes[offset..].to_vec()))
            })
            .collect();
        frames.sort_by(|left, right| left.0.cmp(&right.0));
        frames
    }

    pub fn require_payload(
        &self,
        mode: u8,
        pid: Option<u8>,
    ) -> Result<(Option<String>, Vec<u8>), EngineError> {
        if let Some(payload) = self.payloads(mode, pid).into_iter().next() {
            return Ok(payload);
        }
        for frame in &self.frames {
            if frame.bytes.len() >= 3 && frame.bytes[0..2] == [0x7F, mode] {
                let nrc = frame.bytes[2];
                return Err(EngineError::new(
                    if matches!(nrc, 0x11 | 0x12 | 0x31) {
                        ErrorCode::Unsupported
                    } else {
                        ErrorCode::Unavailable
                    },
                    format!("ECU negative response to Mode {mode:02X}: NRC {nrc:02X}"),
                ));
            }
        }
        Err(EngineError::new(
            ErrorCode::DecodeFailure,
            format!("No matching positive response for Mode {mode:02X}, PID {pid:02X?}"),
        ))
    }

    /// Extract data bytes from a Mode 02 (freeze frame) response.
    ///
    /// Mode 02 response layout per ISO 15031-5: `42 PID FRAME_NUMBER DATA…`
    /// Both the PID and requested frame must match; data starts at [3].
    pub fn freeze_frame_payloads(
        &self,
        pid: u8,
        frame_number: u8,
    ) -> Vec<(Option<String>, Vec<u8>)> {
        let mut results: Vec<_> = self
            .frames
            .iter()
            .filter_map(|frame| {
                if frame.bytes.first() != Some(&0x42) {
                    return None;
                }
                if frame.bytes.get(1) != Some(&pid) || frame.bytes.get(2) != Some(&frame_number) {
                    return None;
                }
                Some((
                    frame.module_id.clone(),
                    frame.bytes.get(3..).unwrap_or_default().to_vec(),
                ))
            })
            .collect();
        results.sort_by(|a, b| a.0.cmp(&b.0));
        results
    }

    /// Return the first payload from a Mode 02 freeze-frame response, or a
    /// structured error if no matching positive response was received.
    pub fn freeze_frame_payload(
        &self,
        pid: u8,
        frame_number: u8,
    ) -> Result<(Option<String>, Vec<u8>), EngineError> {
        if let Some(payload) = self
            .freeze_frame_payloads(pid, frame_number)
            .into_iter()
            .next()
        {
            return Ok(payload);
        }
        for frame in &self.frames {
            if frame.bytes.len() >= 3 && frame.bytes[0..2] == [0x7F, 0x02] {
                let nrc = frame.bytes[2];
                return Err(EngineError::new(
                    if matches!(nrc, 0x11 | 0x12 | 0x31) {
                        ErrorCode::Unsupported
                    } else {
                        ErrorCode::Unavailable
                    },
                    format!("ECU negative response to Mode 02 PID {pid:02X}: NRC {nrc:02X}"),
                ));
            }
        }
        Err(EngineError::new(
            ErrorCode::DecodeFailure,
            format!("No matching positive response for Mode 02 PID {pid:02X}"),
        ))
    }
}

pub(crate) struct ElmConnection {
    port: AdapterPort,
    pub protocol: String,
    pub adapter_description: String,
    pub supported_pids: BTreeSet<u8>,
    pub discovered_pages: BTreeSet<u8>,
    pub discovery_errors: Vec<(String, EngineError)>,
}

impl ElmConnection {
    pub fn connect(
        adapter: &AdapterDescriptor,
        context: &OperationContext<'_>,
    ) -> Result<Self, EngineError> {
        if adapter.transport == AdapterTransport::TcpElm {
            return Self::connect_tcp(adapter, context);
        }
        let mut last_error = EngineError::new(
            ErrorCode::Unavailable,
            "The serial interface did not identify itself as an ELM/STN adapter",
        );
        for baud in [115_200, 38_400, 9_600] {
            context.check()?;
            let port_raw = serialport::new(&adapter.port_name, baud)
                .timeout(READ_SLICE)
                .open()
                .map_err(|error| {
                    EngineError::io(
                        "Could not exclusively open the serial interface (close other adapter owners)",
                        error,
                    )
                })?;
            let mut connection = Self {
                port: AdapterPort::Serial(port_raw),
                protocol: String::new(),
                adapter_description: String::new(),
                supported_pids: BTreeSet::new(),
                discovered_pages: BTreeSet::new(),
                discovery_errors: Vec::new(),
            };
            context.check()?;
            connection.port.clear_input()?;
            let identification = connection
                .exchange("ATZ", Duration::from_secs(2), context)
                .and_then(|_| connection.exchange("ATI", Duration::from_secs(1), context));
            let identification = match identification {
                Ok(value)
                    if ["ELM", "STN", "OBDLINK"]
                        .iter()
                        .any(|token| value.to_uppercase().contains(token)) =>
                {
                    value
                }
                Ok(_) => {
                    last_error = EngineError::new(
                        ErrorCode::Unavailable,
                        "The port responded but did not identify an ELM/STN adapter",
                    );
                    continue;
                }
                Err(error) => {
                    last_error = error;
                    continue;
                }
            };
            connection.adapter_description = identification
                .lines()
                .map(str::trim)
                .filter(|line| !line.is_empty() && *line != ">" && *line != "ATI")
                .collect::<Vec<_>>()
                .join(" ");
            for command in ["ATE0", "ATL0", "ATS0", "ATH0", "ATSP0", "ATAT1", "ATST96"] {
                let response = connection.exchange(command, Duration::from_secs(1), context)?;
                if !response.lines().any(|line| line.trim() == "OK") {
                    return Err(EngineError::new(
                        ErrorCode::Unsupported,
                        format!("The adapter did not acknowledge required setup {command}"),
                    ));
                }
            }
            let response = connection.query(1, Some(0), Duration::from_secs(8), context)?;
            connection.add_support_page(0, &response)?;
            let protocol = connection.exchange("ATDPN", Duration::from_secs(1), context)?;
            connection.protocol = negotiated_protocol(&protocol)?;
            if connection.protocol.starts_with("iso_15765_4") {
                // ELM327DSL pp. 44-45: interleaved 0904 replies are ambiguous
                // with headers off. Keep CAN responder IDs for ISO-TP assembly.
                // https://elmelectronics.com/wp-content/uploads/2020/05/ELM327DSL.pdf
                // Legacy protocols keep ATH0 until their header formats are decoded.
                let response = connection.exchange("ATH1", Duration::from_secs(1), context)?;
                if !response.lines().any(|line| line.trim() == "OK") {
                    return Err(EngineError::new(
                        ErrorCode::Unsupported,
                        "The adapter did not acknowledge CAN responder headers (ATH1)",
                    ));
                }
            }
            for page in [0x20, 0x40] {
                if !connection.supported_pids.contains(&page) {
                    break;
                }
                match connection.query(1, Some(page), Duration::from_millis(1500), context) {
                    Ok(response) => {
                        if let Err(error) = connection.add_support_page(page, &response) {
                            connection
                                .discovery_errors
                                .push((format!("supported_pids_{page:02x}"), error));
                            break;
                        }
                    }
                    Err(error) if error.code.is_transport_failure() => {
                        return Err(error);
                    }
                    Err(error) => {
                        connection
                            .discovery_errors
                            .push((format!("supported_pids_{page:02x}"), error));
                        break;
                    }
                }
            }
            context.check()?;
            return Ok(connection);
        }
        Err(last_error)
    }

    fn add_support_page(&mut self, page: u8, response: &ParsedResponse) -> Result<(), EngineError> {
        let mut found = false;
        for (_, bytes) in response.payloads(1, Some(page)) {
            let pids = supported_pids(page, &bytes)?;
            self.supported_pids.extend(pids);
            found = true;
        }
        if !found {
            response.require_payload(1, Some(page))?;
            return Err(EngineError::new(
                ErrorCode::Unavailable,
                "The vehicle did not supply a supported-PID bitmap",
            ));
        }
        self.discovered_pages.insert(page);
        Ok(())
    }

    pub fn support_status(&self, pid: u8) -> Option<bool> {
        support_status(&self.supported_pids, &self.discovered_pages, pid)
    }

    pub fn query(
        &mut self,
        mode: u8,
        pid: Option<u8>,
        timeout: Duration,
        context: &OperationContext<'_>,
    ) -> Result<ParsedResponse, EngineError> {
        let command = approved_query(mode, pid)?;
        let raw = self.exchange(&command, timeout, context)?;
        parse_response(&raw, &command)
    }

    /// Read one catalogued Ford DID on the already negotiated CAN route.
    ///
    /// This does not switch buses, claim MS-CAN capability, or establish that a
    /// module is present. Callers must validate each returned responder and DID
    /// against the definition; replies from different ECUs remain separate.
    pub fn query_ford(
        &mut self,
        definition: &FordSignalDefinition,
        timeout: Duration,
        context: &OperationContext<'_>,
    ) -> Result<ParsedResponse, EngineError> {
        let (header, command) = approved_ford_query(definition, &self.protocol)?;
        ford_read_with_exchange(&header, &command, timeout, |command, timeout| {
            self.exchange(command, timeout, context)
        })
    }

    /// Query Mode 02 (freeze frame) for an approved Mode 01 PID.
    ///
    /// The ELM327 Mode 02 command format is `02 PID FRAME_NUMBER`. The response
    /// layout is `42 PID FRAME_NUMBER DATA…`; use `freeze_frame_payload()` on
    /// the returned `ParsedResponse` to extract the data bytes.
    pub fn query_freeze_frame(
        &mut self,
        pid: u8,
        frame: u8,
        timeout: Duration,
        context: &OperationContext<'_>,
    ) -> Result<ParsedResponse, EngineError> {
        let command = approved_freeze_query(pid, frame)?;
        let raw = self.exchange(&command, timeout, context)?;
        parse_response(&raw, &command)
    }

    fn connect_tcp(
        adapter: &AdapterDescriptor,
        context: &OperationContext<'_>,
    ) -> Result<Self, EngineError> {
        context.check()?;
        let addresses = resolve_tcp_addresses(&adapter.port_name, context)?;
        let mut last_error = EngineError::new(
            ErrorCode::Unavailable,
            "TCP ELM address did not resolve to any socket address",
        );
        let mut stream = None;
        for address in addresses {
            context.check()?;
            let timeout = Duration::from_millis(500)
                .min(context.deadline.saturating_duration_since(Instant::now()));
            match std::net::TcpStream::connect_timeout(&address, timeout) {
                Ok(connected) => {
                    stream = Some(connected);
                    break;
                }
                Err(error) => last_error = EngineError::io("TCP ELM connection failed", error),
            }
        }
        context.check()?;
        let stream = stream.ok_or(last_error)?;
        stream
            .set_read_timeout(Some(READ_SLICE))
            .map_err(|error| EngineError::io("Could not set initial TCP read timeout", error))?;
        let mut connection = Self {
            port: AdapterPort::Tcp(stream),
            protocol: String::new(),
            adapter_description: String::new(),
            supported_pids: BTreeSet::new(),
            discovered_pages: BTreeSet::new(),
            discovery_errors: Vec::new(),
        };
        context.check()?;
        connection.port.clear_input()?;
        let identification = connection
            .exchange("ATZ", Duration::from_secs(2), context)
            .and_then(|_| connection.exchange("ATI", Duration::from_secs(1), context));
        let identification = match identification {
            Ok(value)
                if ["ELM", "STN", "OBDLINK"]
                    .iter()
                    .any(|token| value.to_uppercase().contains(token)) =>
            {
                value
            }
            Ok(_) => {
                return Err(EngineError::new(
                    ErrorCode::Unavailable,
                    "The TCP interface responded but did not identify an ELM/STN adapter",
                ));
            }
            Err(error) => return Err(error),
        };
        connection.adapter_description = identification
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty() && *line != ">" && *line != "ATI")
            .collect::<Vec<_>>()
            .join(" ");
        for command in ["ATE0", "ATL0", "ATS0", "ATH0", "ATSP0", "ATAT1", "ATST96"] {
            let response = connection.exchange(command, Duration::from_secs(1), context)?;
            if !response.lines().any(|line| line.trim() == "OK") {
                return Err(EngineError::new(
                    ErrorCode::Unsupported,
                    format!("The TCP ELM adapter did not acknowledge required setup {command}"),
                ));
            }
        }
        let response = connection.query(1, Some(0), Duration::from_secs(8), context)?;
        connection.add_support_page(0, &response)?;
        let protocol = connection.exchange("ATDPN", Duration::from_secs(1), context)?;
        connection.protocol = negotiated_protocol(&protocol)?;
        if connection.protocol.starts_with("iso_15765_4") {
            let response = connection.exchange("ATH1", Duration::from_secs(1), context)?;
            if !response.lines().any(|line| line.trim() == "OK") {
                return Err(EngineError::new(
                    ErrorCode::Unsupported,
                    "The TCP ELM adapter did not acknowledge CAN responder headers (ATH1)",
                ));
            }
        }
        for page in [0x20, 0x40] {
            if !connection.supported_pids.contains(&page) {
                break;
            }
            match connection.query(1, Some(page), Duration::from_millis(1500), context) {
                Ok(response) => {
                    if let Err(error) = connection.add_support_page(page, &response) {
                        connection
                            .discovery_errors
                            .push((format!("supported_pids_{page:02x}"), error));
                        break;
                    }
                }
                Err(error) if error.code.is_transport_failure() => {
                    return Err(error);
                }
                Err(error) => {
                    connection
                        .discovery_errors
                        .push((format!("supported_pids_{page:02x}"), error));
                    break;
                }
            }
        }
        context.check()?;
        Ok(connection)
    }

    pub fn adapter_voltage(&mut self, context: &OperationContext<'_>) -> Result<f64, EngineError> {
        let raw = self.exchange("ATRV", Duration::from_secs(1), context)?;
        raw.lines()
            .map(str::trim)
            .find_map(|line| {
                line.strip_suffix('V')
                    .and_then(|number| number.trim().parse::<f64>().ok())
                    .filter(|value| value.is_finite() && *value >= 0.0 && *value < 100.0)
            })
            .ok_or_else(|| {
                EngineError::new(
                    ErrorCode::DecodeFailure,
                    "The adapter voltage response was not a valid voltage",
                )
            })
    }

    fn exchange(
        &mut self,
        command: &str,
        timeout: Duration,
        context: &OperationContext<'_>,
    ) -> Result<String, EngineError> {
        context.check()?;
        let deadline = context.deadline.min(Instant::now() + timeout);
        let mut bytes = Vec::new();
        let mut buffer = [0_u8; 256];
        self.port.set_read_timeout(READ_SLICE)?;
        self.port.set_write_timeout(READ_SLICE)?;
        let command_bytes = format!("{command}\r").into_bytes();
        let mut written = 0;
        while written < command_bytes.len() {
            context.check()?;
            if Instant::now() >= deadline {
                return Err(EngineError::new(
                    ErrorCode::Timeout,
                    "Adapter command transmission deadline expired",
                ));
            }
            match self.port.write(&command_bytes[written..]) {
                Ok(0) => {
                    return Err(EngineError::new(
                        ErrorCode::Disconnected,
                        "Adapter closed during command transmission",
                    ))
                }
                Ok(count) => written += count,
                Err(error)
                    if matches!(
                        error.kind(),
                        std::io::ErrorKind::TimedOut
                            | std::io::ErrorKind::WouldBlock
                            | std::io::ErrorKind::Interrupted
                    ) => {}
                Err(error) => {
                    return Err(EngineError::io(
                        "Adapter command transmission failed",
                        error,
                    ))
                }
            }
        }
        loop {
            context.check()?;
            if Instant::now() >= deadline {
                return Err(EngineError::new(
                    ErrorCode::Timeout,
                    format!("Adapter response deadline expired for approved read {command}"),
                ));
            }
            match self.port.read(&mut buffer) {
                Ok(0) => {
                    return Err(EngineError::new(
                        ErrorCode::Disconnected,
                        "The serial interface returned end-of-stream",
                    ));
                }
                Ok(count) => {
                    if bytes.len() + count > MAX_RESPONSE_BYTES {
                        return Err(EngineError::new(
                            ErrorCode::IoFailure,
                            "Adapter response exceeded the bounded response size",
                        ));
                    }
                    if let Some(prompt) = buffer[..count].iter().position(|byte| *byte == b'>') {
                        bytes.extend_from_slice(&buffer[..prompt]);
                        context.check()?;
                        return String::from_utf8(bytes)
                            .map(|value| value.replace('\r', "\n"))
                            .map_err(|error| {
                                EngineError::new(
                                    ErrorCode::DecodeFailure,
                                    format!("Adapter returned non-text data: {error}"),
                                )
                            });
                    }
                    bytes.extend_from_slice(&buffer[..count]);
                }
                Err(error)
                    if matches!(
                        error.kind(),
                        std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock
                    ) => {}
                Err(error) => return Err(EngineError::io("Serial receive failed", error)),
            }
        }
    }
}

fn approved_ford_query(
    definition: &FordSignalDefinition,
    protocol: &str,
) -> Result<(String, String), EngineError> {
    let registered = crate::fobd::lookup(definition.id).ok_or_else(|| {
        EngineError::new(
            ErrorCode::PolicyDenied,
            "Only source-attributed Ford reads in the built-in catalog are permitted",
        )
    })?;
    // Match the complete definition, not just a caller-provided ID. In particular,
    // a known signal cannot authorize a different destination, DID or decoder.
    let matches = definition.label == registered.label
        && definition.did == registered.did
        && definition.request_id == registered.request_id
        && definition.response_ids == registered.response_ids
        && definition.bus == registered.bus
        && definition.unit == registered.unit
        && definition.minimum_interval_ms == registered.minimum_interval_ms
        && definition.encoding == registered.encoding
        && definition.multiplier == registered.multiplier
        && definition.divisor == registered.divisor
        && definition.offset == registered.offset
        && definition.enum_values.len() == registered.enum_values.len()
        && definition
            .enum_values
            .iter()
            .zip(registered.enum_values)
            .all(|(left, right)| left.raw == right.raw && left.label == right.label)
        && definition.validation_status == registered.validation_status
        && definition.source_signal_id == registered.source_signal_id
        && definition.source_fixture == registered.source_fixture;
    if !matches {
        return Err(EngineError::new(
            ErrorCode::PolicyDenied,
            "The Ford read definition differs from its source-attributed catalog entry",
        ));
    }
    if protocol != "iso_15765_4_can_11bit_500k" {
        return Err(EngineError::new(
            ErrorCode::Unsupported,
            "These Ford reads require an already negotiated 11-bit 500-kbit CAN connection; no bus switching is performed",
        ));
    }
    Ok((
        format!("ATSH{:03X}", registered.request_id),
        format!("22{:04X}", registered.did),
    ))
}

/// The exchange callback returns only after a prompt or a classified failure.
/// Keeping the sequence independent of a serial port allows its fail-closed
/// behavior to be verified without sending any command to a vehicle.
fn ford_read_with_exchange(
    header: &str,
    command: &str,
    timeout: Duration,
    mut exchange: impl FnMut(&str, Duration) -> Result<String, EngineError>,
) -> Result<ParsedResponse, EngineError> {
    let setup_timeout = Duration::from_secs(1);
    let result = exchange(header, setup_timeout)
        .and_then(|raw| require_header_acknowledgement(&raw, header))
        .and_then(|()| exchange(command, timeout))
        .and_then(|raw| parse_response(&raw, command));

    // A timeout, cancellation or I/O failure means a prompt boundary is no longer
    // known. Sending a restore then could be consumed as part of the old request.
    // The serial owner must drop this connection before any further operation.
    if result
        .as_ref()
        .is_err_and(|error| error.code.is_transport_failure())
    {
        return result;
    }

    // Even an unacknowledged header setup must be restored: the adapter may have
    // changed the header despite returning a malformed or unsupported response.
    exchange("ATSH7DF", setup_timeout)
        .and_then(|raw| require_header_acknowledgement(&raw, "ATSH7DF"))
        .map_err(failed_header_restore)?;
    result
}

fn require_header_acknowledgement(raw: &str, command: &str) -> Result<(), EngineError> {
    if let Some(error) = fatal_adapter_status(raw) {
        return Err(error);
    }
    let mut acknowledged = false;
    for line in raw.lines().map(str::trim).filter(|line| !line.is_empty()) {
        if line.replace(' ', "") == command {
            continue;
        }
        if line == "OK" {
            acknowledged = true;
        } else {
            return Err(EngineError::new(
                ErrorCode::Unsupported,
                format!("The adapter did not acknowledge header setup {command}: {line}"),
            ));
        }
    }
    if acknowledged {
        Ok(())
    } else {
        Err(EngineError::new(
            ErrorCode::Unsupported,
            format!("The adapter did not acknowledge header setup {command}"),
        ))
    }
}

fn failed_header_restore(error: EngineError) -> EngineError {
    EngineError::new(
        if error.code.is_transport_failure() {
            error.code
        } else {
            ErrorCode::IoFailure
        },
        format!(
            "Could not confirm restoration of the default header ATSH7DF; the serial owner must close this connection: {}",
            error.message
        ),
    )
}

fn approved_query(mode: u8, pid: Option<u8>) -> Result<String, EngineError> {
    let approved = match (mode, pid) {
        (1, Some(pid)) => {
            matches!(pid, 0x00 | 0x01 | 0x02 | 0x20 | 0x40 | 0x41 | 0x1C | 0x51)
                || crate::signals::definitions()
                    .iter()
                    .any(|definition| definition.obd_request() == Some((mode, pid)))
        }
        (3 | 7 | 0x0A, None) => true,
        (9, Some(0 | 2 | 4 | 6 | 0x0A)) => true,
        _ => false,
    };
    if !approved {
        return Err(EngineError::new(
            ErrorCode::PolicyDenied,
            "Only explicitly approved, read-only generic OBD requests are permitted",
        ));
    }
    Ok(match pid {
        Some(pid) => format!("{mode:02X}{pid:02X}"),
        None => format!("{mode:02X}"),
    })
}

fn approved_freeze_query(pid: u8, frame: u8) -> Result<String, EngineError> {
    let approved = matches!(pid, 0x00 | 0x02 | 0x20 | 0x40)
        || crate::signals::definitions()
            .iter()
            .any(|definition| definition.obd_request() == Some((1, pid)));
    if !approved {
        return Err(EngineError::new(
            ErrorCode::PolicyDenied,
            "Only approved Mode 01 PIDs are valid for freeze-frame reads",
        ));
    }
    Ok(format!("02{pid:02X}{frame:02X}"))
}

fn negotiated_protocol(response: &str) -> Result<String, EngineError> {
    let code = response
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && *line != "ATDPN")
        .find_map(|line| {
            let digits = if line.len() == 2 {
                line.strip_prefix('A').unwrap_or(line)
            } else {
                line
            };
            (digits.len() == 1)
                .then(|| u8::from_str_radix(digits, 16).ok())
                .flatten()
        })
        .ok_or_else(|| {
            EngineError::new(
                ErrorCode::Unavailable,
                "No negotiated adapter protocol was reported",
            )
        })?;
    let protocol = match code {
        1 => "sae_j1850_pwm",
        2 => "sae_j1850_vpw",
        3 => "iso_9141_2",
        4 => "iso_14230_4_slow_init",
        5 => "iso_14230_4_fast_init",
        6 => "iso_15765_4_can_11bit_500k",
        7 => "iso_15765_4_can_29bit_500k",
        8 => "iso_15765_4_can_11bit_250k",
        9 => "iso_15765_4_can_29bit_250k",
        0 => {
            return Err(EngineError::new(
                ErrorCode::Unavailable,
                "Protocol is still automatic/unnegotiated; adapter presence is not vehicle connectivity",
            ));
        }
        _ => {
            return Err(EngineError::new(
                ErrorCode::Unsupported,
                "The negotiated protocol is outside this generic OBD-II implementation",
            ));
        }
    };
    Ok(protocol.into())
}

fn support_status(
    supported: &BTreeSet<u8>,
    discovered_pages: &BTreeSet<u8>,
    pid: u8,
) -> Option<bool> {
    if supported.contains(&pid) {
        return Some(true);
    }
    let page = pid.saturating_sub(1) / 32 * 32;
    if discovered_pages.contains(&page)
        || [0_u8, 0x20, 0x40].into_iter().any(|previous| {
            previous < page
                && discovered_pages.contains(&previous)
                && !supported.contains(&(previous + 0x20))
        })
    {
        Some(false)
    } else {
        None
    }
}

pub(crate) fn supported_pids(page: u8, payload: &[u8]) -> Result<BTreeSet<u8>, EngineError> {
    if payload.len() < 4 {
        return Err(EngineError::new(
            ErrorCode::DecodeFailure,
            "Truncated supported-PID bitmap",
        ));
    }
    let bitmap = u32::from_be_bytes([payload[0], payload[1], payload[2], payload[3]]);
    Ok((1_u8..=32)
        .filter(|bit| bitmap & (1_u32 << (32 - u32::from(*bit))) != 0)
        .filter_map(|bit| page.checked_add(bit))
        .collect())
}

struct FragmentedPayload {
    expected: usize,
    next_sequence: u8,
    bytes: Vec<u8>,
}

/// A fatal adapter status invalidates the exchange even if another line contains
/// valid data or a less severe status. Inspect the entire completed response
/// before accepting payloads or acknowledgements so status order cannot hide it.
fn fatal_adapter_status(raw: &str) -> Option<EngineError> {
    raw.lines().find_map(|line| {
        let line = line.trim().to_uppercase();
        [
            "UNABLE TO CONNECT",
            "CAN ERROR",
            "BUS ERROR",
            "BUS INIT: ERROR",
            "STOPPED",
        ]
        .iter()
        .any(|value| line.contains(value))
        .then(|| {
            EngineError::new(
                ErrorCode::Disconnected,
                format!("The adapter reported {line}"),
            )
        })
    })
}

pub(crate) fn parse_response(raw: &str, echo: &str) -> Result<ParsedResponse, EngineError> {
    if let Some(error) = fatal_adapter_status(raw) {
        return Err(error);
    }
    let mut frames = Vec::new();
    let mut issues = Vec::new();
    let mut raw_lines = Vec::new();
    let mut status_error = None;
    let mut numbered: Option<(usize, usize, Vec<u8>)> = None;
    let mut numbered_length = None;
    let mut numbered_frames = Vec::new();
    let mut numbered_invalid = false;
    let mut fragments: BTreeMap<String, FragmentedPayload> = BTreeMap::new();
    for line in raw.lines() {
        let line = line.trim().to_uppercase();
        if !line.is_ascii() {
            issues.push("The adapter returned a non-ASCII response line".into());
            continue;
        }
        if line.is_empty() || line.replace(' ', "") == echo || line == "OK" {
            continue;
        }
        if line.contains("NO DATA") {
            status_error = Some(EngineError::new(
                ErrorCode::Unavailable,
                "The adapter reported NO DATA",
            ));
            continue;
        }
        if line == "?" {
            status_error = Some(EngineError::new(
                ErrorCode::Unsupported,
                "The adapter rejected the requested read",
            ));
            continue;
        }
        if line.starts_with("SEARCHING") || line.starts_with("BUS INIT: OK") {
            continue;
        }
        if line.len() == 3 && line.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            numbered_length = usize::from_str_radix(&line, 16).ok();
            continue;
        }
        if let Some((index, data)) = line.split_once(':') {
            if let (Ok(index), Some(bytes)) =
                (usize::from_str_radix(index.trim(), 16), hex_bytes(data))
            {
                raw_lines.push(line.clone());
                if index == 0 {
                    if let Some((_, expected, previous)) = numbered.take() {
                        numbered_invalid |=
                            !finish_numbered(previous, expected, &mut numbered_frames, &mut issues);
                    }
                    let expected = numbered_length.take().unwrap_or(0);
                    if expected > MAX_PAYLOAD_BYTES {
                        numbered_invalid = true;
                        issues.push("Numbered response exceeds the payload limit".into());
                    } else {
                        numbered = Some((1, expected, bytes));
                    }
                } else if let Some((next, _, payload)) = numbered.as_mut() {
                    if *next == index && payload.len() + bytes.len() <= MAX_PAYLOAD_BYTES {
                        payload.extend(bytes);
                        *next += 1;
                    } else {
                        numbered = None;
                        numbered_invalid = true;
                        issues.push("Out-of-order or oversized numbered response".into());
                    }
                } else {
                    numbered_invalid = true;
                    issues.push("A numbered response was missing its first fragment".into());
                }
                continue;
            }
        }
        let (module_id, data) = split_header(&line);
        let Some(mut bytes) = hex_bytes(&data) else {
            issues.push(format!("Unrecognized adapter response line: {line}"));
            continue;
        };
        if bytes.is_empty() {
            continue;
        }
        raw_lines.push(line);
        if let Some(module) = &module_id {
            match bytes[0] >> 4 {
                0 => {
                    let size = usize::from(bytes[0] & 0x0F);
                    if size == 0 || bytes.len() < size + 1 {
                        issues.push(format!("Truncated single-frame response from {module}"));
                        continue;
                    }
                    bytes = bytes[1..=size].to_vec();
                }
                1 => {
                    if bytes.len() < 3 {
                        issues.push(format!("Truncated first frame from {module}"));
                        continue;
                    }
                    let expected = (usize::from(bytes[0] & 0x0F) << 8) | usize::from(bytes[1]);
                    if expected == 0 || expected > MAX_PAYLOAD_BYTES {
                        issues.push(format!("Invalid fragmented response length from {module}"));
                        continue;
                    }
                    fragments.insert(
                        module.clone(),
                        FragmentedPayload {
                            expected,
                            next_sequence: 1,
                            bytes: bytes[2..].to_vec(),
                        },
                    );
                    continue;
                }
                2 => {
                    if let Some(fragment) = fragments.get_mut(module) {
                        if bytes[0] & 0x0F != fragment.next_sequence {
                            fragments.remove(module);
                            issues.push(format!("Out-of-order continuation from {module}"));
                            continue;
                        }
                        fragment.next_sequence = (fragment.next_sequence + 1) & 0x0F;
                        fragment.bytes.extend_from_slice(&bytes[1..]);
                        if fragment.bytes.len() >= fragment.expected {
                            let mut fragment = fragments.remove(module).unwrap();
                            fragment.bytes.truncate(fragment.expected);
                            frames.push(ResponseFrame {
                                bytes: fragment.bytes,
                                module_id,
                            });
                        }
                    } else {
                        issues.push(format!("Continuation without a first frame from {module}"));
                    }
                    continue;
                }
                _ => {}
            }
        }
        frames.push(ResponseFrame { bytes, module_id });
    }
    if let Some((_, expected, bytes)) = numbered {
        numbered_invalid |= !finish_numbered(bytes, expected, &mut numbered_frames, &mut issues);
    }
    if !numbered_invalid {
        frames.extend(numbered_frames);
    } else {
        issues.push(
            "Numbered replies cannot be attributed safely; CAN responder headers are required"
                .into(),
        );
    }
    for module in fragments.keys() {
        issues.push(format!("Incomplete fragmented response from {module}"));
    }
    if frames.is_empty() {
        return Err(status_error.unwrap_or_else(|| {
            EngineError::new(
                ErrorCode::DecodeFailure,
                if issues.is_empty() {
                    "No OBD response bytes were received".into()
                } else {
                    issues.join("; ")
                },
            )
        }));
    }
    if let Some(error) = status_error {
        issues.push(error.message);
    }
    Ok(ParsedResponse {
        frames,
        issues,
        raw_hex: raw_lines.join("\n"),
    })
}

fn finish_numbered(
    mut bytes: Vec<u8>,
    expected: usize,
    frames: &mut Vec<ResponseFrame>,
    issues: &mut Vec<String>,
) -> bool {
    if expected != 0 && bytes.len() < expected {
        issues.push("Incomplete numbered ELM response".into());
        return false;
    }
    if expected != 0 {
        bytes.truncate(expected);
    }
    frames.push(ResponseFrame {
        bytes,
        module_id: None,
    });
    true
}

fn split_header(line: &str) -> (Option<String>, String) {
    let tokens: Vec<_> = line.split_whitespace().collect();
    if tokens.len() > 1
        && (tokens[0].len() == 3 || (tokens[0].len() == 8 && tokens[0].starts_with("18")))
        && tokens[0].bytes().all(|byte| byte.is_ascii_hexdigit())
    {
        return (Some(tokens[0].into()), tokens[1..].join(""));
    }
    let compact = line.replace(' ', "");
    if compact.len() >= 7 && compact.len() % 2 == 1 {
        if let Ok(header) = u16::from_str_radix(&compact[..3], 16) {
            if header <= 0x7FF {
                return (Some(compact[..3].into()), compact[3..].into());
            }
        }
    }
    if compact.len() >= 12 && compact.starts_with("18DA") {
        return (Some(compact[..8].into()), compact[8..].into());
    }
    (None, compact)
}

fn hex_bytes(text: &str) -> Option<Vec<u8>> {
    let compact: String = text
        .chars()
        .filter(|value| !value.is_whitespace())
        .collect();
    if !compact.len().is_multiple_of(2)
        || !compact.bytes().all(|byte| byte.is_ascii_hexdigit())
        || compact.len() > MAX_PAYLOAD_BYTES * 2
    {
        return None;
    }
    (0..compact.len())
        .step_by(2)
        .map(|offset| u8::from_str_radix(&compact[offset..offset + 2], 16).ok())
        .collect()
}

#[cfg(test)]
mod tests {
    #[test]
    fn freeze_frame_matches_frame_and_pid() {
        let response = super::parse_response("42 0C 00 0F A0", "020C01").unwrap();
        assert!(response.freeze_frame_payload(0x0C, 1).is_err());
        assert!(response.freeze_frame_payload(0x0D, 0).is_err());
        assert_eq!(
            response.freeze_frame_payload(0x0C, 0).unwrap().1,
            [0x0F, 0xA0]
        );
        assert_eq!(super::approved_freeze_query(2, 1).unwrap(), "020201");
    }

    #[test]
    fn tcp_resolution_checks_cancellation_before_any_lookup() {
        let generation = AtomicU64::new(1);
        let shutdown = AtomicBool::new(false);
        let context = OperationContext {
            deadline: Instant::now() + Duration::from_secs(1),
            generation: 0,
            current_generation: &generation,
            shutdown: &shutdown,
        };
        assert_eq!(
            resolve_tcp_addresses("127.0.0.1:35000", &context)
                .unwrap_err()
                .code,
            ErrorCode::Disconnected
        );
    }
    use super::*;

    fn scripted_ford_read(
        header: &str,
        command: &str,
        script: &[(&str, Result<&str, ErrorCode>)],
    ) -> Result<ParsedResponse, EngineError> {
        let mut expected = script.iter();
        let result = ford_read_with_exchange(
            header,
            command,
            Duration::from_millis(250),
            |actual, timeout| {
                let (command, response) = expected.next().expect("unexpected serial command");
                assert_eq!(actual, *command);
                assert_eq!(
                    timeout,
                    if actual.starts_with("AT") {
                        Duration::from_secs(1)
                    } else {
                        Duration::from_millis(250)
                    }
                );
                match response {
                    Ok(raw) => Ok((*raw).to_owned()),
                    Err(code) => Err(EngineError::new(*code, "scripted exchange failure")),
                }
            },
        );
        assert!(expected.next().is_none(), "expected command was not sent");
        result
    }

    #[test]
    fn ford_commands_require_the_exact_catalog_and_negotiated_can_route() {
        for definition in crate::fobd::definitions() {
            let (header, command) =
                approved_ford_query(definition, "iso_15765_4_can_11bit_500k").unwrap();
            assert_eq!(header, format!("ATSH{:03X}", definition.request_id));
            assert_eq!(command, format!("22{:04X}", definition.did));
            assert!(header.len() == 7 && command.len() == 6);
        }
        let gear = *crate::fobd::lookup("fobd.transmission.current_gear").unwrap();
        for modified in [
            FordSignalDefinition {
                did: 0xF190,
                ..gear
            },
            FordSignalDefinition {
                request_id: 0x7E1,
                ..gear
            },
            FordSignalDefinition {
                response_ids: &[0x7E9],
                ..gear
            },
            FordSignalDefinition {
                multiplier: 2.0,
                ..gear
            },
            FordSignalDefinition {
                id: "fobd.unregistered",
                ..gear
            },
        ] {
            assert_eq!(
                approved_ford_query(&modified, "iso_15765_4_can_11bit_500k")
                    .unwrap_err()
                    .code,
                ErrorCode::PolicyDenied
            );
        }
        for protocol in [
            "",
            "iso_15765_4_can_29bit_500k",
            "iso_15765_4_can_11bit_250k",
            "sae_j1850_pwm",
        ] {
            assert_eq!(
                approved_ford_query(&gear, protocol).unwrap_err().code,
                ErrorCode::Unsupported
            );
        }
    }

    #[test]
    fn ford_read_restores_functional_header_and_preserves_response_identity() {
        // Captured gear response: OBDb/Ford-F-150, commit
        // 4882e5919395fbe5d9791d66e031d127e89796ce,
        // tests/test_cases/2017/commands/7E0.7E8.221E12|f=2009-.yaml.
        // CC-BY-SA-4.0; see docs/fobd/OBDB_ATTRIBUTION.md. The AT transcript
        // is a synthetic transport exercise, not a live vehicle observation.
        let parsed = scripted_ford_read(
            "ATSH7E0",
            "221E12",
            &[
                ("ATSH7E0", Ok("ATSH7E0\nOK")),
                ("221E12", Ok("7E804621E1201")),
                ("ATSH7DF", Ok("OK")),
            ],
        )
        .unwrap();
        assert_eq!(parsed.frames.len(), 1);
        assert_eq!(parsed.frames[0].module_id.as_deref(), Some("7E8"));
        assert_eq!(parsed.frames[0].bytes, [0x62, 0x1E, 0x12, 1]);
    }

    #[test]
    fn ford_prompt_complete_read_failures_restore_before_returning() {
        for (response, code) in [
            ("NO DATA", ErrorCode::Unavailable),
            ("?", ErrorCode::Unsupported),
            ("malformed response", ErrorCode::DecodeFailure),
        ] {
            let error = scripted_ford_read(
                "ATSH7E0",
                "221E12",
                &[
                    ("ATSH7E0", Ok("OK")),
                    ("221E12", Ok(response)),
                    ("ATSH7DF", Ok("OK")),
                ],
            )
            .unwrap_err();
            assert_eq!(error.code, code);
            assert!(!error.code.is_transport_failure());
        }
        // Non-text decoding errors occur only after exchange consumes a prompt.
        let error = scripted_ford_read(
            "ATSH7E0",
            "221E12",
            &[
                ("ATSH7E0", Ok("OK")),
                ("221E12", Err(ErrorCode::DecodeFailure)),
                ("ATSH7DF", Ok("OK")),
            ],
        )
        .unwrap_err();
        assert_eq!(error.code, ErrorCode::DecodeFailure);
    }

    #[test]
    fn ford_uncertain_header_setup_needs_confirmed_restore_before_reuse() {
        for acknowledgement in ["?", "", "OK\n?", "unexpected"] {
            let error = scripted_ford_read(
                "ATSH7E0",
                "221E12",
                &[("ATSH7E0", Ok(acknowledgement)), ("ATSH7DF", Ok("OK"))],
            )
            .unwrap_err();
            assert_eq!(error.code, ErrorCode::Unsupported);
        }
    }

    #[test]
    fn ford_transport_failures_never_send_restore_on_an_uncertain_stream() {
        for code in [
            ErrorCode::Timeout,
            ErrorCode::Disconnected,
            ErrorCode::IoFailure,
        ] {
            let setup = scripted_ford_read("ATSH7E0", "221E12", &[("ATSH7E0", Err(code))]);
            assert_eq!(setup.unwrap_err().code, code);
            let read = scripted_ford_read(
                "ATSH7E0",
                "221E12",
                &[("ATSH7E0", Ok("OK")), ("221E12", Err(code))],
            );
            assert_eq!(read.unwrap_err().code, code);
        }
        let bus_error = scripted_ford_read(
            "ATSH7E0",
            "221E12",
            &[("ATSH7E0", Ok("OK")), ("221E12", Ok("CAN ERROR"))],
        );
        assert_eq!(bus_error.unwrap_err().code, ErrorCode::Disconnected);
    }

    #[test]
    fn ford_fatal_status_never_sends_restore_even_with_data_or_later_statuses() {
        for raw in [
            "7E804621E1201\nCAN ERROR",
            "CAN ERROR\n7E804621E1201",
            "CAN ERROR\n7E804621E1201\nNO DATA",
            "STOPPED\n7E804621E1201\n?",
            "BUS ERROR\nNO DATA",
        ] {
            let error = scripted_ford_read(
                "ATSH7E0",
                "221E12",
                &[("ATSH7E0", Ok("OK")), ("221E12", Ok(raw))],
            )
            .unwrap_err();
            assert_eq!(error.code, ErrorCode::Disconnected);
        }
        // A fatal setup reply also forbids sending either the DID or a restore.
        // Pre-scanning matters: an earlier '?' must not hide a later bus error.
        for raw in [
            "OK\nSTOPPED",
            "CAN ERROR\nOK",
            "?\nBUS ERROR",
            "BUS ERROR\nNO DATA",
        ] {
            let error =
                scripted_ford_read("ATSH7E0", "221E12", &[("ATSH7E0", Ok(raw))]).unwrap_err();
            assert_eq!(error.code, ErrorCode::Disconnected);
        }
    }

    #[test]
    fn ford_failed_restore_is_fatal_even_when_the_read_succeeded_or_had_no_data() {
        for response in ["7E804621E1201", "NO DATA"] {
            for restore in [
                Ok("?"),
                Ok(""),
                Err(ErrorCode::DecodeFailure),
                Err(ErrorCode::Timeout),
            ] {
                let error = scripted_ford_read(
                    "ATSH7E0",
                    "221E12",
                    &[
                        ("ATSH7E0", Ok("OK")),
                        ("221E12", Ok(response)),
                        ("ATSH7DF", restore),
                    ],
                )
                .unwrap_err();
                assert!(error.code.is_transport_failure());
                assert!(error.message.contains("must close this connection"));
            }
        }
    }

    #[test]
    fn echoes_search_status_and_multiple_ecus_do_not_become_payload() {
        let parsed = parse_response(
            "010C\nSEARCHING...\n7E8 04 41 0C 00 00\n7E9 04 41 0C 1A F8\n",
            "010C",
        )
        .unwrap();
        let payloads = parsed.payloads(1, Some(0x0C));
        assert_eq!(payloads[0], (Some("7E8".into()), vec![0, 0]));
        assert_eq!(payloads[1], (Some("7E9".into()), vec![0x1A, 0xF8]));
        assert!(parse_response("NO DATA", "010C").is_err());
    }

    #[test]
    fn can_fragments_are_reassembled_by_responder_not_concatenated() {
        let parsed = parse_response(
            "7E8 10 0A 49 02 01 31 32 33\n7E9 03 41 0D 00\n7E8 21 34 35 36 37 00 00 00",
            "0902",
        )
        .unwrap();
        assert_eq!(
            parsed.require_payload(9, Some(2)).unwrap().1,
            [1, b'1', b'2', b'3', b'4', b'5', b'6', b'7']
        );
        assert_eq!(parsed.require_payload(1, Some(0x0D)).unwrap().1, [0]);
        let broken = parse_response("7E8 10 0A 49 02 01 31 32 33\n7E8 22 34 35 36 37", "0902");
        assert!(broken.is_err());
    }

    #[test]
    fn elm_numbered_responses_require_contiguous_order_and_complete_length() {
        let parsed = parse_response("00A\n0: 49 02 01 31 32 33\n1: 34 35 36 37", "0902").unwrap();
        assert_eq!(parsed.require_payload(9, Some(2)).unwrap().1.len(), 8);
        assert!(parse_response("00A\n0: 49 02 01\n2: 31 32", "0902").is_err());
        assert!(parse_response("00A\n0: 49 02 01", "0902").is_err());
    }

    #[test]
    fn official_interleaved_calibration_example_requires_can_headers() {
        // ELM327DSL p. 45, "Multiline Responses (continued)": two ECUs
        // overlap. Without headers, their continuation lines are ambiguous.
        let raw = "013\n0: 49 04 01 35 36 30\n1: 32 38 39 34 39 41 43\n\
                   013\n0: 49 04 01 35 36 30\n2: 00 00 00 00 00 00 31\n\
                   1: 32 38 39 35 34 41 43\n2: 00 00 00 00 00 00 00";
        let error = parse_response(raw, "0904").unwrap_err();
        assert_eq!(error.code, ErrorCode::DecodeFailure);
        assert!(!error.code.is_transport_failure());
        assert!(error.message.contains("cannot be attributed safely"));

        let headered = "7E8 10 13 49 04 01 35 36 30\n\
                        7E8 21 32 38 39 34 39 41 43\n\
                        7E9 10 13 49 04 01 35 36 30\n\
                        7E8 22 00 00 00 00 00 00 31\n\
                        7E9 21 32 38 39 35 34 41 43\n\
                        7E9 22 00 00 00 00 00 00 00";
        for response in [headered.to_owned(), headered.replace(' ', "")] {
            let parsed = parse_response(&response, "0904").unwrap();
            assert!(parsed.issues.is_empty());
            let payloads = parsed.payloads(9, Some(4));
            assert_eq!(payloads.len(), 2);
            assert_eq!(payloads[0].0.as_deref(), Some("7E8"));
            assert_eq!(payloads[1].0.as_deref(), Some("7E9"));
            assert_eq!(payloads[0].1.len(), 17);
            assert_eq!(payloads[1].1.len(), 17);
            assert_ne!(payloads[0].1, payloads[1].1);
        }
    }

    #[test]
    fn overlapping_numbered_replies_never_keep_a_plausible_mixed_payload() {
        let error = parse_response(
            "00A\n0: 49 04 01 31 32 33\n00A\n0: 49 04 01 41 42 43\n1: 34 35 36 37",
            "0904",
        )
        .unwrap_err();
        assert_eq!(error.code, ErrorCode::DecodeFailure);
    }

    #[test]
    fn headers_preserve_29bit_module_identity_without_changing_legacy_payloads() {
        for raw in ["18DAF110 04 41 0C 1A F8", "18DAF11004410C1AF8"] {
            let response = parse_response(raw, "010C").unwrap();
            assert_eq!(
                response.require_payload(1, Some(0x0C)).unwrap(),
                (Some("18DAF110".into()), vec![0x1A, 0xF8])
            );
        }
        let legacy = parse_response("41 0C 1A F8", "010C").unwrap();
        assert_eq!(
            legacy.require_payload(1, Some(0x0C)).unwrap(),
            (None, vec![0x1A, 0xF8])
        );
    }

    #[test]
    fn response_decode_errors_do_not_masquerade_as_transport_failure() {
        let malformed = parse_response("not hexadecimal", "010C").unwrap_err();
        assert_eq!(malformed.code, ErrorCode::DecodeFailure);
        assert!(!malformed.code.is_transport_failure());
        let mismatched = parse_response("41 0D 00", "010C").unwrap();
        assert_eq!(
            mismatched.require_payload(1, Some(0x0C)).unwrap_err().code,
            ErrorCode::DecodeFailure
        );
        assert_eq!(
            supported_pids(0, &[0]).unwrap_err().code,
            ErrorCode::DecodeFailure
        );
        assert!(parse_response("CAN ERROR", "010C")
            .unwrap_err()
            .code
            .is_transport_failure());
    }

    #[test]
    fn fatal_adapter_status_wins_over_valid_frames_and_nonfatal_statuses_in_any_order() {
        for status in [
            "UNABLE TO CONNECT",
            "CAN ERROR",
            "BUS ERROR",
            "BUS INIT: ERROR",
            "STOPPED",
        ] {
            for raw in [
                format!("7E804621E1201\n{status}"),
                format!("{status}\n7E804621E1201"),
                format!("{status}\nNO DATA"),
                format!("{status}\n?"),
                format!("NO DATA\n{status}\n7E804621E1201\n?"),
                format!("?\n7E804621E1201\n{status}\nNO DATA"),
            ] {
                let error = parse_response(&raw, "221E12").unwrap_err();
                assert_eq!(error.code, ErrorCode::Disconnected, "{raw}");
                assert!(error.message.contains(status), "{raw}");
            }
        }
    }

    #[test]
    fn write_modes_cannot_enter_the_transport() {
        for mode in [4, 8, 0x10, 0x22, 0x27, 0x2E, 0x34] {
            assert_eq!(
                approved_query(mode, None).unwrap_err().code,
                ErrorCode::PolicyDenied
            );
        }
        assert!(approved_query(1, Some(0x0C)).is_ok());
        assert!(negotiated_protocol("ATDPN\n0").is_err());
        assert!(negotiated_protocol("A6").unwrap().contains("500k"));
    }

    #[test]
    fn a_missing_continuation_bit_proves_higher_pages_unsupported() {
        let pages = BTreeSet::from([0]);
        let supported = BTreeSet::from([0x0C]);
        assert_eq!(support_status(&supported, &pages, 0x0C), Some(true));
        assert_eq!(support_status(&supported, &pages, 0x42), Some(false));
        let partial = BTreeSet::from([0x0C, 0x20]);
        assert_eq!(support_status(&partial, &pages, 0x42), None);
        assert!(parse_response("ä123456", "010C").is_err());
    }
}
