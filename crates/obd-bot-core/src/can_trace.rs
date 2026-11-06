//! Bounded, offline import of the can-utils compact log format.
//!
//! This is original Rust code under Darbot's MIT license. No can-utils source is
//! copied, linked or executed. Format references, inspected 2026-11-02:
//! - <https://github.com/linux-can/can-utils/blob/master/lib.h>
//! - <https://github.com/linux-can/can-utils/blob/master/lib.c>
//! - <https://github.com/linux-can/can-utils/blob/master/candump.c>
//! - <https://github.com/linux-can/can-utils/blob/master/asc2log.c>
//! - <https://github.com/linux-can/can-utils/blob/master/README.md>
//! - <https://github.com/torvalds/linux/blob/master/include/uapi/linux/can.h>
//!
//! Accepted records are `(seconds.microseconds) interface ID#DATA`, classical
//! RTR `ID#R` / `ID#R0` through `ID#R8`, and CAN FD `ID##flagsDATA`. Identifiers
//! have exactly three or eight hexadecimal digits. An optional final `R` / `T`
//! preserves direction information emitted by candump/asc2log. Whitespace may
//! contain spaces or tabs; LF and CRLF records are accepted.
//!
//! Deliberate exclusions: error frames, CAN XL, dotted byte separators, `_DLC`
//! suffixes, nanosecond/date/untimestamped modes, non-ASCII interface names, and
//! comments/drop-count notices. They produce explicit per-line errors. The
//! timestamp's epoch/clock basis is unknown: it is not inferred as UTC or live.
//! FD payloads preserve the log's 0..64 bytes without padding or inferring a
//! physical DLC. Unknown FD flag bits are retained, not given invented meanings.
//!
//! There is no filesystem, process, network, device or clock access in this
//! module. Importing a recorded transmission does not transmit or replay it.

use serde::Serialize;

pub const MAX_INPUT_BYTES: usize = 64 * 1024;
/// All physical records count, including invalid/blank records, bounding errors
/// as well as accepted frames. A final newline terminator is not another record.
pub const MAX_RECORDS: usize = 1024;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CanTraceSourceFormat {
    CanUtilsCompact,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CanTraceProvenance {
    RecordedLog,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CanFrameFormat {
    Classical,
    RemoteRequest,
    CanFd,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum RecordedDirection {
    Receive,
    Transmit,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
pub struct RecordedTimestamp {
    /// Exact parenthesized token, including leading zeros. Clock basis unknown.
    pub text: String,
    /// Decimal u64 checked during parsing, serialized as text for JSON precision.
    pub seconds: String,
    pub microseconds: u32,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
pub struct CanTraceRecord {
    pub line_number: usize,
    /// Exact line excluding LF; a CR from a CRLF ending is preserved here.
    pub raw_line: String,
    pub provenance: CanTraceProvenance,
    pub timestamp: RecordedTimestamp,
    pub interface: String,
    pub identifier_hex: String,
    pub identifier_width: u8,
    pub arbitration_id: u32,
    /// Determined by the source identifier width, not its numeric magnitude.
    pub extended: bool,
    pub format: CanFrameFormat,
    pub payload: Vec<u8>,
    /// Present only for RTR; an omitted length in `#R` means zero in can-utils.
    pub remote_request_length: Option<u8>,
    /// Exact source nibble, without automatically adding an FDF marker.
    pub fd_flags: Option<u8>,
    pub direction: Option<RecordedDirection>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CanTraceLineErrorCode {
    InvalidRecord,
    InvalidTimestamp,
    TimestampOverflow,
    InvalidInterface,
    InvalidIdentifier,
    InvalidPayload,
    PayloadTooLong,
    InvalidRemoteRequest,
    InvalidFdFlags,
    UnsupportedFormat,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
pub struct CanTraceLineError {
    pub line_number: usize,
    pub raw_line: String,
    pub code: CanTraceLineErrorCode,
    pub message: String,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
pub struct CanTrace {
    pub schema_version: &'static str,
    pub source_format: CanTraceSourceFormat,
    pub provenance: CanTraceProvenance,
    /// Always false. Recorded frame content does not establish a live vehicle.
    pub is_live: bool,
    pub timestamp_clock_basis: &'static str,
    pub input_bytes: usize,
    pub line_count: usize,
    pub records: Vec<CanTraceRecord>,
    pub errors: Vec<CanTraceLineError>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CanTraceImportErrorCode {
    InputTooLarge,
    RecordLimitExceeded,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, thiserror::Error)]
#[error("{message}")]
pub struct CanTraceImportError {
    pub code: CanTraceImportErrorCode,
    pub message: String,
    pub input_bytes: usize,
    pub line_count: Option<usize>,
    pub limit: usize,
}

type LineFailure = (CanTraceLineErrorCode, &'static str);

// ── Statistical analysis ──────────────────────────────────────────────────────

/// Per-arbitration-ID statistics derived from a `CanTrace`.
#[derive(Clone, Debug, Serialize)]
pub struct CanIdStats {
    pub interface: String,
    pub identifier_hex: String,
    pub arbitration_id: u32,
    pub extended: bool,
    pub frame_count: usize,
    pub unique_payloads: usize,
    pub payload_change_count: usize,
    pub formats: Vec<String>,
    pub avg_period_ms: Option<f64>,
    pub min_period_ms: Option<f64>,
    pub max_period_ms: Option<f64>,
}

/// Summary statistics for an entire `CanTrace`.
#[derive(Clone, Debug, Serialize)]
pub struct CanTraceAnalysis {
    pub schema_version: &'static str,
    pub total_frames: usize,
    pub total_errors: usize,
    pub unique_ids: usize,
    pub first_timestamp: Option<String>,
    pub last_timestamp: Option<String>,
    pub total_duration_ms: Option<f64>,
    pub per_id: Vec<CanIdStats>,
}

/// Compute per-ID frame statistics for an already-parsed `CanTrace`.
///
/// This is a pure offline function. It does not access the adapter, issue any
/// vehicle command, or infer live vehicle connectivity.
pub fn analyze(trace: &CanTrace) -> CanTraceAnalysis {
    use std::collections::{BTreeMap, BTreeSet};

    let mut by_id: BTreeMap<(&str, bool, u32), Vec<&CanTraceRecord>> = BTreeMap::new();
    for record in &trace.records {
        by_id
            .entry((&record.interface, record.extended, record.arbitration_id))
            .or_default()
            .push(record);
    }

    let first_ts = trace.records.first().map(|r| r.timestamp.text.clone());
    let last_ts = trace.records.last().map(|r| r.timestamp.text.clone());

    let total_duration_ms = trace
        .records
        .first()
        .zip(trace.records.last())
        .and_then(|(first, last)| elapsed_ms(&first.timestamp, &last.timestamp));

    let per_id: Vec<CanIdStats> = by_id
        .iter()
        .map(|((interface, extended, arb_id), records)| {
            let unique_payloads: BTreeSet<&Vec<u8>> = records.iter().map(|r| &r.payload).collect();
            let payload_change_count = records
                .windows(2)
                .filter(|w| w[0].payload != w[1].payload)
                .count();

            let mut periods_ms = Vec::new();
            for pair in records.windows(2) {
                if let Some(delta) = elapsed_ms(&pair[0].timestamp, &pair[1].timestamp) {
                    periods_ms.push(delta);
                }
            }

            let avg_period_ms = (!periods_ms.is_empty())
                .then(|| periods_ms.iter().sum::<f64>() / periods_ms.len() as f64);
            let min_period_ms = periods_ms.iter().copied().reduce(f64::min);
            let max_period_ms = periods_ms.iter().copied().reduce(f64::max);

            let format_set: BTreeSet<String> = records
                .iter()
                .map(|r| {
                    match r.format {
                        CanFrameFormat::Classical => "classical",
                        CanFrameFormat::RemoteRequest => "remote_request",
                        CanFrameFormat::CanFd => "can_fd",
                    }
                    .to_string()
                })
                .collect();

            CanIdStats {
                interface: (*interface).to_owned(),
                identifier_hex: records[0].identifier_hex.clone(),
                arbitration_id: *arb_id,
                extended: *extended,
                frame_count: records.len(),
                unique_payloads: unique_payloads.len(),
                payload_change_count,
                formats: format_set.into_iter().collect(),
                avg_period_ms,
                min_period_ms,
                max_period_ms,
            }
        })
        .collect();

    CanTraceAnalysis {
        schema_version: "1.0",
        total_frames: trace.records.len(),
        total_errors: trace.errors.len(),
        unique_ids: by_id.len(),
        first_timestamp: first_ts,
        last_timestamp: last_ts,
        total_duration_ms,
        per_id,
    }
}

// Subtract exact integer timestamps before converting the duration to floating point.
fn elapsed_ms(first: &RecordedTimestamp, last: &RecordedTimestamp) -> Option<f64> {
    let micros = |time: &RecordedTimestamp| -> Option<u128> {
        Some(
            u128::from(time.seconds.parse::<u64>().ok()?) * 1_000_000
                + u128::from(time.microseconds),
        )
    };
    Some(micros(last)?.checked_sub(micros(first)?)? as f64 / 1000.0)
}

/// Parse supplied text only. Oversized inputs are rejected wholesale, never
/// silently truncated. Within the bounds, every physical line becomes exactly
/// one accepted record or one structured error; input order is not rearranged.
pub fn parse_compact_log(input: &str) -> Result<CanTrace, CanTraceImportError> {
    if input.len() > MAX_INPUT_BYTES {
        return Err(CanTraceImportError {
            code: CanTraceImportErrorCode::InputTooLarge,
            message: format!(
                "CAN log input exceeds the {MAX_INPUT_BYTES}-byte limit; nothing was imported"
            ),
            input_bytes: input.len(),
            line_count: None,
            limit: MAX_INPUT_BYTES,
        });
    }
    let line_count = if input.is_empty() {
        0
    } else {
        input.split_terminator('\n').count()
    };
    if line_count > MAX_RECORDS {
        return Err(CanTraceImportError {
            code: CanTraceImportErrorCode::RecordLimitExceeded,
            message: format!(
                "CAN log input exceeds the {MAX_RECORDS}-record limit; nothing was imported"
            ),
            input_bytes: input.len(),
            line_count: Some(line_count),
            limit: MAX_RECORDS,
        });
    }
    let mut trace = CanTrace {
        schema_version: "1.0",
        source_format: CanTraceSourceFormat::CanUtilsCompact,
        provenance: CanTraceProvenance::RecordedLog,
        is_live: false,
        timestamp_clock_basis: "unspecified_recorded_clock",
        input_bytes: input.len(),
        line_count,
        records: Vec::new(),
        errors: Vec::new(),
    };
    if input.is_empty() {
        return Ok(trace);
    }
    for (index, raw_line) in input.split_terminator('\n').enumerate() {
        match parse_record(index + 1, raw_line) {
            Ok(record) => trace.records.push(record),
            Err((code, message)) => trace.errors.push(CanTraceLineError {
                line_number: index + 1,
                raw_line: raw_line.into(),
                code,
                message: message.into(),
            }),
        }
    }
    Ok(trace)
}

fn parse_record(line_number: usize, raw_line: &str) -> Result<CanTraceRecord, LineFailure> {
    use CanTraceLineErrorCode as Code;
    let line = raw_line.strip_suffix('\r').unwrap_or(raw_line);
    if !line.is_ascii()
        || line
            .bytes()
            .any(|byte| byte.is_ascii_control() && byte != b'\t')
    {
        return Err((
            Code::InvalidRecord,
            "Only ASCII log text, spaces and tabs are supported",
        ));
    }
    let mut fields = line.split_ascii_whitespace();
    let timestamp = fields
        .next()
        .ok_or((Code::InvalidRecord, "A blank record has no CAN frame"))?;
    let interface = fields
        .next()
        .ok_or((Code::InvalidRecord, "Missing interface field"))?;
    let frame = fields
        .next()
        .ok_or((Code::InvalidRecord, "Missing compact CAN frame field"))?;
    let direction = match fields.next() {
        None => None,
        Some("R") => Some(RecordedDirection::Receive),
        Some("T") => Some(RecordedDirection::Transmit),
        Some(_) => {
            return Err((
                Code::UnsupportedFormat,
                "Only an optional R or T direction suffix is supported",
            ))
        }
    };
    if fields.next().is_some() {
        return Err((
            Code::InvalidRecord,
            "Unexpected fields after the compact CAN frame",
        ));
    }
    let timestamp = parse_timestamp(timestamp)?;
    if interface.len() > 15 || interface.contains('/') || matches!(interface, "." | "..") {
        return Err((
            Code::InvalidInterface,
            "Expected a non-path ASCII interface name of 1 to 15 bytes",
        ));
    }
    let (identifier, body) = frame.split_once('#').ok_or((
        Code::InvalidRecord,
        "Expected a compact hexadecimal identifier followed by #",
    ))?;
    if identifier.len() == 5 && body.contains(':') {
        return Err((Code::UnsupportedFormat, "CAN XL import is not implemented"));
    }
    if !matches!(identifier.len(), 3 | 8)
        || !identifier.bytes().all(|byte| byte.is_ascii_hexdigit())
    {
        return Err((
            Code::InvalidIdentifier,
            "CAN identifiers must have exactly 3 or 8 hexadecimal digits",
        ));
    }
    let arbitration_id = u32::from_str_radix(identifier, 16)
        .map_err(|_| (Code::InvalidIdentifier, "CAN identifier overflow"))?;
    let extended = identifier.len() == 8;
    if extended && arbitration_id & 0x2000_0000 != 0 {
        return Err((
            Code::UnsupportedFormat,
            "SocketCAN error frames are not ordinary arbitration IDs and are not imported",
        ));
    }
    if arbitration_id > if extended { 0x1FFF_FFFF } else { 0x7FF } {
        return Err((
            Code::InvalidIdentifier,
            "Identifier exceeds its 11-bit or 29-bit width; embedded flag bits are not accepted",
        ));
    }
    if body.contains('.') || body.contains('_') {
        return Err((
            Code::UnsupportedFormat,
            "Dotted data and raw-DLC suffixes are not supported by this compact importer",
        ));
    }
    let (format, payload, remote_request_length, fd_flags) = if let Some(fd) =
        body.strip_prefix('#')
    {
        let flags = fd.as_bytes().first().copied().and_then(hex_nibble).ok_or((
            Code::InvalidFdFlags,
            "CAN FD requires one hexadecimal flags nibble after ##",
        ))?;
        (
            CanFrameFormat::CanFd,
            parse_payload(&fd[1..], 64)?,
            None,
            Some(flags),
        )
    } else if let Some(length) = body.strip_prefix('R').or_else(|| body.strip_prefix('r')) {
        let length = match length.as_bytes() {
            [] => 0,
            [digit @ b'0'..=b'8'] => *digit - b'0',
            _ => return Err((Code::InvalidRemoteRequest, "RTR must be R or R followed by one requested length from 0 to 8; it has no payload")),
        };
        (
            CanFrameFormat::RemoteRequest,
            Vec::new(),
            Some(length),
            None,
        )
    } else {
        (
            CanFrameFormat::Classical,
            parse_payload(body, 8)?,
            None,
            None,
        )
    };
    Ok(CanTraceRecord {
        line_number,
        raw_line: raw_line.into(),
        provenance: CanTraceProvenance::RecordedLog,
        timestamp,
        interface: interface.into(),
        identifier_hex: identifier.into(),
        identifier_width: identifier.len() as u8,
        arbitration_id,
        extended,
        format,
        payload,
        remote_request_length,
        fd_flags,
        direction,
    })
}

fn parse_timestamp(token: &str) -> Result<RecordedTimestamp, LineFailure> {
    use CanTraceLineErrorCode as Code;
    let value = token
        .strip_prefix('(')
        .and_then(|value| value.strip_suffix(')'))
        .ok_or((
            Code::InvalidTimestamp,
            "Expected a parenthesized seconds.microseconds timestamp",
        ))?;
    let (seconds, fraction) = value.split_once('.').ok_or((
        Code::InvalidTimestamp,
        "Timestamp requires decimal seconds and six microsecond digits",
    ))?;
    if seconds.is_empty()
        || !seconds.bytes().all(|byte| byte.is_ascii_digit())
        || !fraction.bytes().all(|byte| byte.is_ascii_digit())
    {
        return Err((
            Code::InvalidTimestamp,
            "Timestamp fields must be unsigned decimal digits",
        ));
    }
    if fraction.len() != 6 {
        return Err((
            Code::UnsupportedFormat,
            "Only six-digit microsecond timestamps are supported; no rounding is performed",
        ));
    }
    seconds.parse::<u64>().map_err(|_| {
        (
            Code::TimestampOverflow,
            "Timestamp seconds exceed the unsigned 64-bit range",
        )
    })?;
    let microseconds = fraction.parse::<u32>().map_err(|_| {
        (
            Code::InvalidTimestamp,
            "Invalid microsecond timestamp field",
        )
    })?;
    Ok(RecordedTimestamp {
        text: token.into(),
        seconds: seconds.into(),
        microseconds,
    })
}

fn parse_payload(text: &str, maximum: usize) -> Result<Vec<u8>, LineFailure> {
    use CanTraceLineErrorCode as Code;
    if text.len() > maximum * 2 {
        return Err((
            Code::PayloadTooLong,
            "Payload exceeds the frame format's byte limit; no bytes were truncated",
        ));
    }
    if !text.len().is_multiple_of(2) || !text.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err((
            Code::InvalidPayload,
            "Payload must contain complete hexadecimal byte pairs",
        ));
    }
    Ok(text
        .as_bytes()
        .as_chunks::<2>()
        .0
        .iter()
        .map(|pair| {
            // Both bytes were verified above; no unchecked slicing or numeric cast.
            (hex_nibble(pair[0]).unwrap() << 4) | hex_nibble(pair[1]).unwrap()
        })
        .collect())
}

fn hex_nibble(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Original synthetic fixtures exercise documented syntax. They are not
    // vehicle captures and never establish vehicle-specific signal meanings.
    fn one(frame: &str) -> CanTraceRecord {
        let trace = parse_compact_log(&format!("(42.000009) vcan0 {frame}")).unwrap();
        assert!(trace.errors.is_empty(), "{:?}", trace.errors);
        assert_eq!(trace.records.len(), 1);
        assert!(!trace.is_live);
        trace.records.into_iter().next().unwrap()
    }

    #[test]
    fn classical_and_extended_ids_preserve_width_and_exact_payload() {
        let standard = one("321#0001aBFF");
        assert_eq!(standard.arbitration_id, 0x321);
        assert_eq!(standard.payload, [0, 1, 0xAB, 0xFF]);
        assert_eq!(standard.identifier_width, 3);
        assert!(!standard.extended);
        assert_eq!(standard.format, CanFrameFormat::Classical);
        let extended = one("00000321#");
        assert_eq!(extended.arbitration_id, standard.arbitration_id);
        assert_eq!(extended.identifier_hex, "00000321");
        assert_eq!(extended.identifier_width, 8);
        assert!(extended.extended);
        assert!(extended.payload.is_empty());
        assert_eq!(one("1FFFFFFF#FFEEDDCCBBAA9988").payload.len(), 8);
    }

    #[test]
    fn timestamps_are_exact_and_json_does_not_round_large_seconds() {
        let raw = "(18446744073709551615.999999) can0 123#01";
        let trace = parse_compact_log(raw).unwrap();
        let record = &trace.records[0];
        assert_eq!(record.timestamp.text, "(18446744073709551615.999999)");
        assert_eq!(record.timestamp.microseconds, 999_999);
        let json = serde_json::to_value(record).unwrap();
        assert_eq!(json["timestamp"]["seconds"], "18446744073709551615");
        let zeroes = parse_compact_log("(00042.000009) can0 123#").unwrap();
        assert_eq!(zeroes.records[0].timestamp.seconds, "00042");
    }

    #[test]
    fn remote_requests_have_length_but_no_payload() {
        for (frame, length) in [("123#R", 0), ("123#r0", 0), ("00000123#R8", 8)] {
            let record = one(frame);
            assert_eq!(record.format, CanFrameFormat::RemoteRequest);
            assert_eq!(record.remote_request_length, Some(length));
            assert!(record.payload.is_empty());
            assert_eq!(record.fd_flags, None);
        }
    }

    #[test]
    fn fd_preserves_each_flag_nibble_and_up_to_64_bytes_without_padding() {
        for flags in 0..=15 {
            let record = one(&format!("123##{flags:X}A500"));
            assert_eq!(record.format, CanFrameFormat::CanFd);
            assert_eq!(record.fd_flags, Some(flags));
            assert_eq!(record.payload, [0xA5, 0]);
        }
        assert_eq!(
            one(&format!("00000123##5{}", "AB".repeat(64)))
                .payload
                .len(),
            64
        );
        assert_eq!(one(&format!("123##0{}", "AB".repeat(9))).payload.len(), 9);
        assert!(one("123##0").payload.is_empty());
    }

    #[test]
    fn original_line_interface_and_optional_direction_are_preserved() {
        let input = "  (1.000001)\tcan-0\t123#00 R\r\n(0.000002) vcan1 123##1 T\n";
        let trace = parse_compact_log(input).unwrap();
        assert_eq!(trace.line_count, 2);
        assert_eq!(trace.records[0].raw_line, "  (1.000001)\tcan-0\t123#00 R\r");
        assert_eq!(trace.records[0].interface, "can-0");
        assert_eq!(trace.records[0].direction, Some(RecordedDirection::Receive));
        assert_eq!(
            trace.records[1].direction,
            Some(RecordedDirection::Transmit)
        );
        assert_eq!(trace.records[1].timestamp.seconds, "0");
        assert_eq!(trace.provenance, CanTraceProvenance::RecordedLog);
        assert!(trace.errors.is_empty());
    }

    #[test]
    fn every_rejected_line_remains_visible_alongside_valid_records() {
        let input = "(1.000001) can0 123#01\n\nDROPCOUNT: dropped 1 CAN frame\n(2.000001) can0 123#ZZ\n(3.000001) can0 123#02\n";
        let trace = parse_compact_log(input).unwrap();
        assert_eq!(trace.line_count, 5);
        assert_eq!(trace.records.len() + trace.errors.len(), trace.line_count);
        assert_eq!(
            trace
                .records
                .iter()
                .map(|record| record.line_number)
                .collect::<Vec<_>>(),
            [1, 5]
        );
        assert_eq!(
            trace
                .errors
                .iter()
                .map(|error| error.line_number)
                .collect::<Vec<_>>(),
            [2, 3, 4]
        );
        assert_eq!(trace.errors[0].raw_line, "");
        assert_eq!(trace.errors[1].raw_line, "DROPCOUNT: dropped 1 CAN frame");
        assert_eq!(trace.errors[2].code, CanTraceLineErrorCode::InvalidPayload);
    }

    #[test]
    fn malformed_or_unsupported_frames_are_not_truncated_or_reinterpreted() {
        use CanTraceLineErrorCode as Code;
        for (frame, code) in [
            ("12#00", Code::InvalidIdentifier),
            ("800#00", Code::InvalidIdentifier),
            ("FFFFFFFF#00", Code::UnsupportedFormat),
            ("40000123#00", Code::InvalidIdentifier),
            ("20000080#0000000000000000", Code::UnsupportedFormat),
            ("00123#80:00:00000000#00", Code::UnsupportedFormat),
            ("123#00.01", Code::UnsupportedFormat),
            ("123#0000000000000000_F", Code::UnsupportedFormat),
            ("123#0", Code::InvalidPayload),
            ("123#GG", Code::InvalidPayload),
            ("123#R9", Code::InvalidRemoteRequest),
            ("123#R100", Code::InvalidRemoteRequest),
            ("123##", Code::InvalidFdFlags),
            ("123##Z00", Code::InvalidFdFlags),
            ("123##1R8", Code::InvalidPayload),
        ] {
            let trace = parse_compact_log(&format!("(0.000000) can0 {frame}")).unwrap();
            assert!(trace.records.is_empty(), "{frame}");
            assert_eq!(trace.errors[0].code, code, "{frame}");
        }
        for frame in [
            format!("123#{}", "00".repeat(9)),
            format!("123##0{}", "00".repeat(65)),
        ] {
            let trace = parse_compact_log(&format!("(0.000000) can0 {frame}")).unwrap();
            assert_eq!(trace.errors[0].code, Code::PayloadTooLong);
        }
    }

    #[test]
    fn invalid_timestamps_interfaces_and_trailing_fields_are_reported() {
        use CanTraceLineErrorCode as Code;
        for (input, code) in [
            (
                "(18446744073709551616.000000) can0 123#",
                Code::TimestampOverflow,
            ),
            ("(-1.000000) can0 123#", Code::InvalidTimestamp),
            ("(1.000000001) can0 123#", Code::UnsupportedFormat),
            ("(1.1) can0 123#", Code::UnsupportedFormat),
            ("(1.00000X) can0 123#", Code::InvalidTimestamp),
            ("(1.000001) abcdefghijklmnop 123#", Code::InvalidInterface),
            ("(1.000001) /dev/can0 123#", Code::InvalidInterface),
            ("(1.000001) can0 123# R extra", Code::InvalidRecord),
            ("(1.000001) can0 123# unknown", Code::UnsupportedFormat),
            ("(1.000001) can0 123#\0", Code::InvalidRecord),
            ("(1.000001) can\u{00E9} 123#", Code::InvalidRecord),
        ] {
            let trace = parse_compact_log(input).unwrap();
            assert_eq!(trace.errors[0].code, code, "{input}");
            assert_eq!(trace.errors[0].raw_line, input);
        }
    }

    #[test]
    fn byte_and_record_limits_reject_the_whole_input_without_partial_success() {
        let too_large = "x".repeat(MAX_INPUT_BYTES + 1);
        assert_eq!(
            parse_compact_log(&too_large).unwrap_err().code,
            CanTraceImportErrorCode::InputTooLarge
        );
        let too_many = "(0.000000) c 000#\n".repeat(MAX_RECORDS + 1);
        let error = parse_compact_log(&too_many).unwrap_err();
        assert_eq!(error.code, CanTraceImportErrorCode::RecordLimitExceeded);
        assert_eq!(error.line_count, Some(MAX_RECORDS + 1));
        let maximum = "(0.000000) c 000#\n".repeat(MAX_RECORDS);
        assert_eq!(
            parse_compact_log(&maximum).unwrap().records.len(),
            MAX_RECORDS
        );
        assert_eq!(
            parse_compact_log(&"\n".repeat(MAX_RECORDS + 1))
                .unwrap_err()
                .code,
            CanTraceImportErrorCode::RecordLimitExceeded
        );
        let mut exact_bytes = String::from("(0.000000) can0 123#");
        exact_bytes.push_str(&" ".repeat(MAX_INPUT_BYTES - exact_bytes.len()));
        assert_eq!(parse_compact_log(&exact_bytes).unwrap().records.len(), 1);
    }

    #[test]
    fn empty_input_is_an_empty_recorded_trace_not_live_connectivity() {
        let trace = parse_compact_log("").unwrap();
        assert_eq!(trace.line_count, 0);
        assert!(trace.records.is_empty() && trace.errors.is_empty());
        assert!(!trace.is_live);
        assert_eq!(trace.timestamp_clock_basis, "unspecified_recorded_clock");
    }

    #[test]
    fn analysis_counts_ids_periods_and_payload_changes() {
        // 3 frames on 0x123 with two payload changes (01→02→02), 1 frame on 0x456
        let input = "(1.000000) can0 123#01\n(1.010000) can0 123#02\n(1.020000) can0 123#02\n(1.030000) can0 456#AA\n";
        let trace = parse_compact_log(input).unwrap();
        let analysis = super::analyze(&trace);
        assert_eq!(analysis.total_frames, 4);
        assert_eq!(analysis.total_errors, 0);
        assert_eq!(analysis.unique_ids, 2);
        assert!(analysis.total_duration_ms.is_some());
        let id123 = analysis
            .per_id
            .iter()
            .find(|s| s.arbitration_id == 0x123)
            .unwrap();
        assert_eq!(id123.frame_count, 3);
        assert_eq!(id123.unique_payloads, 2);
        // [01,02] differ=1, [02,02] same=0 → 1 payload change
        assert_eq!(id123.payload_change_count, 1);
        assert!(id123.avg_period_ms.is_some());
        let id456 = analysis
            .per_id
            .iter()
            .find(|s| s.arbitration_id == 0x456)
            .unwrap();
        assert_eq!(id456.frame_count, 1);
        assert_eq!(id456.unique_payloads, 1);
        assert!(id456.avg_period_ms.is_none()); // single frame, no inter-frame period
        assert!(analysis.first_timestamp.is_some());
        assert!(analysis.last_timestamp.is_some());
    }

    #[test]
    fn empty_trace_analysis_has_zero_counts_and_no_timestamps() {
        let trace = parse_compact_log("").unwrap();
        let analysis = super::analyze(&trace);
        assert_eq!(analysis.total_frames, 0);
        assert_eq!(analysis.unique_ids, 0);
        assert!(analysis.first_timestamp.is_none());
        assert!(analysis.last_timestamp.is_none());
        assert!(analysis.total_duration_ms.is_none());
        assert!(analysis.per_id.is_empty());
    }

    #[test]
    fn analysis_preserves_bus_identifier_kind_and_timestamp_precision() {
        let trace = parse_compact_log(
            "(1.000000) can0 123#01\n(1.010000) can0 00000123#02\n(1.020000) can1 123#03\n",
        )
        .unwrap();
        let analysis = super::analyze(&trace);
        assert_eq!(analysis.unique_ids, 3);
        assert!(analysis
            .per_id
            .iter()
            .all(|id| id.frame_count == 1 && id.avg_period_ms.is_none()));
        let trace = parse_compact_log("(18446744073709551615.000000) can0 123#01\n(18446744073709551615.001000) can0 123#02\n").unwrap();
        let analysis = super::analyze(&trace);
        assert_eq!(analysis.total_duration_ms, Some(1.0));
        assert_eq!(analysis.per_id[0].avg_period_ms, Some(1.0));
    }
}
