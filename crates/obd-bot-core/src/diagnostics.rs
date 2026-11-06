use std::collections::{BTreeMap, BTreeSet};
use std::time::Duration;

use chrono::Utc;

use crate::protocol::{supported_pids, ElmConnection, OperationContext, ParsedResponse};
use crate::{
    ConnectionStatus, DiagnosticError, DiagnosticReport, DtcStatus, EngineError, ErrorCode,
    FreezeFrame, ObservationQuality, ReadinessMonitor, ReadinessReport, SignalObservation,
    TroubleCode, VehicleIdentity,
};

struct DiagnosticReader<'a, 'b> {
    connection: &'a mut ElmConnection,
    context: &'a OperationContext<'b>,
    errors: Vec<DiagnosticError>,
    fatal: Option<EngineError>,
    observed_vehicle: bool,
}

impl DiagnosticReader<'_, '_> {
    fn error(&mut self, target: &str, error: EngineError) {
        self.errors.push(DiagnosticError {
            target: target.into(),
            code: error.code,
            message: error.message,
        });
    }

    fn read(&mut self, target: &str, mode: u8, pid: Option<u8>) -> Option<ParsedResponse> {
        if let Some(error) = &self.fatal {
            self.error(
                target,
                EngineError::new(
                    error.code,
                    format!(
                        "Not attempted after the serial owner failed: {}",
                        error.message
                    ),
                ),
            );
            return None;
        }
        let response = self
            .context
            .check()
            .and_then(|_| {
                self.connection
                    .query(mode, pid, Duration::from_millis(1500), self.context)
            })
            .and_then(|response| response.require_payload(mode, pid).map(|_| response));
        match response {
            Ok(response) => {
                self.observed_vehicle = true;
                for issue in &response.issues {
                    self.error(
                        target,
                        EngineError::new(ErrorCode::DecodeFailure, issue.clone()),
                    );
                }
                Some(response)
            }
            Err(error) => {
                if error.code.is_transport_failure() {
                    self.fatal = Some(error.clone());
                }
                self.error(target, error);
                None
            }
        }
    }

    fn mode1_byte(&mut self, target: &str, pid: u8) -> Option<u8> {
        if !self.connection.supported_pids.contains(&pid) {
            self.unsupported_mode1(target, pid);
            return None;
        }
        let response = self.read(target, 1, Some(pid))?;
        let (_, payload) = response.require_payload(1, Some(pid)).ok()?;
        if let Some(value) = payload.first() {
            Some(*value)
        } else {
            self.error(
                target,
                EngineError::new(
                    ErrorCode::DecodeFailure,
                    "The identity PID returned no data byte",
                ),
            );
            None
        }
    }

    fn unsupported_mode1(&mut self, target: &str, pid: u8) {
        let known = self.connection.support_status(pid) == Some(false);
        self.error(
            target,
            EngineError::new(
                if known {
                    ErrorCode::Unsupported
                } else {
                    ErrorCode::Unavailable
                },
                if known {
                    format!("Mode 01 PID {pid:02X} was not advertised by this vehicle")
                } else {
                    format!("Mode 01 PID {pid:02X} support could not be established")
                },
            ),
        );
    }

    fn identity_records(
        &mut self,
        target: &str,
        pid: u8,
        width: usize,
        supported: Option<&BTreeSet<u8>>,
    ) -> Option<Vec<Vec<u8>>> {
        match supported {
            Some(supported) if supported.contains(&pid) => {}
            Some(_) => {
                self.error(
                    target,
                    EngineError::new(
                        ErrorCode::Unsupported,
                        format!("Mode 09 PID {pid:02X} was not advertised by this vehicle"),
                    ),
                );
                return None;
            }
            None => {
                self.error(
                    target,
                    EngineError::new(
                        ErrorCode::Unavailable,
                        "Vehicle identity support is unavailable; identity was not fabricated",
                    ),
                );
                return None;
            }
        }
        let response = self.read(target, 9, Some(pid))?;
        let can = self.connection.protocol.starts_with("iso_15765_4");
        if can {
            let mut records = Vec::new();
            for frame in response.frames.iter().filter(|frame| {
                frame.bytes.first() == Some(&0x49) && frame.bytes.get(1) == Some(&pid)
            }) {
                let part = ParsedResponse {
                    frames: vec![frame.clone()],
                    issues: Vec::new(),
                    raw_hex: String::new(),
                };
                match mode9_records(&part, pid, width, true) {
                    Ok(values) => records.extend(values),
                    Err(error) => self.error(target, error),
                }
            }
            return (!records.is_empty()).then_some(records);
        }
        match mode9_records(&response, pid, width, can) {
            Ok(records) => Some(records),
            Err(error) => {
                self.error(target, error);
                None
            }
        }
    }
}

pub(crate) fn collect(
    connection: &mut ElmConnection,
    context: &OperationContext<'_>,
    status: ConnectionStatus,
) -> (DiagnosticReport, Option<EngineError>, bool) {
    let adapter_description = connection.adapter_description.clone();
    let discovery_errors = connection.discovery_errors.clone();
    let mut reader = DiagnosticReader {
        connection,
        context,
        errors: Vec::new(),
        fatal: None,
        observed_vehicle: false,
    };
    for (target, error) in discovery_errors {
        reader.error(&target, error);
    }
    let mut readiness = ReadinessReport::default();
    if reader.connection.supported_pids.contains(&1) {
        if let Some(response) = reader.read("readiness", 1, Some(1)) {
            let (_, bytes) = response.require_payload(1, Some(1)).unwrap();
            match decode_readiness(&bytes) {
                Ok(value) => readiness = value,
                Err(error) => reader.error("readiness", error),
            }
        }
    } else {
        reader.unsupported_mode1("readiness", 1);
    }
    let mut drive_cycle_readiness = None;
    if reader.connection.supported_pids.contains(&0x41) {
        if let Some(response) = reader.read("drive_cycle_readiness", 1, Some(0x41)) {
            let (_, bytes) = response.require_payload(1, Some(0x41)).unwrap();
            match decode_drive_cycle_readiness(&bytes) {
                Ok(value) => drive_cycle_readiness = Some(value),
                Err(error) => reader.error("drive_cycle_readiness", error),
            }
        }
    }
    let can = reader.connection.protocol.starts_with("iso_15765_4");
    let mut trouble_codes = Vec::new();
    for (target, mode, state) in [
        ("stored_dtc", 3, DtcStatus::Stored),
        ("pending_dtc", 7, DtcStatus::Pending),
        ("permanent_dtc", 0x0A, DtcStatus::Permanent),
    ] {
        if let Some(response) = reader.read(target, mode, None) {
            let (codes, errors) = decode_trouble_codes_partial(&response, mode, state, can);
            for code in codes {
                if !trouble_codes.iter().any(|existing: &TroubleCode| {
                    existing.code == code.code
                        && existing.status == code.status
                        && existing.module_id == code.module_id
                }) {
                    trouble_codes.push(code);
                }
            }
            for error in errors {
                reader.error(target, error);
            }
        }
    }
    let mode9_support = reader
        .read("vehicle_identity_support", 9, Some(0))
        .and_then(|response| {
            let mut supported = BTreeSet::new();
            for (_, payload) in response.payloads(9, Some(0)) {
                match supported_pids(0, &payload) {
                    Ok(pids) => supported.extend(pids),
                    Err(error) => {
                        reader.error("vehicle_identity_support", error);
                        return None;
                    }
                }
            }
            Some(supported)
        });
    let mut vehicle = VehicleIdentity {
        adapter_description: Some(adapter_description),
        ..VehicleIdentity::default()
    };
    if let Some(records) = reader.identity_records("vin", 2, 17, mode9_support.as_ref()) {
        let values = records
            .into_iter()
            .map(|bytes| decode_vin(&bytes))
            .collect::<Result<BTreeSet<_>, _>>();
        match values {
            Ok(values) if values.len() == 1 => vehicle.vin = values.into_iter().next(),
            Ok(_) => reader.error(
                "vin",
                EngineError::new(ErrorCode::Unavailable, "Multiple or empty VIN responses cannot be represented as one unattributed vehicle identity"),
            ),
            Err(error) => reader.error("vin", error),
        }
    }
    if let Some(records) = reader.identity_records("calibration_id", 4, 16, mode9_support.as_ref())
    {
        for bytes in records {
            match decode_text(&bytes) {
                Ok(value) => {
                    if !vehicle.calibration_ids.contains(&value) {
                        vehicle.calibration_ids.push(value);
                    }
                }
                Err(error) => reader.error("calibration_id", error),
            }
        }
    }
    if let Some(records) = reader.identity_records("cvn", 6, 4, mode9_support.as_ref()) {
        vehicle.calibration_verification_numbers = records
            .into_iter()
            .map(|record| record.iter().map(|byte| format!("{byte:02X}")).collect())
            .collect();
    }
    if let Some(records) = reader.identity_records("ecu_name", 0x0A, 20, mode9_support.as_ref()) {
        let values = records
            .into_iter()
            .map(|bytes| decode_text(&bytes))
            .collect::<Result<BTreeSet<_>, _>>();
        match values {
            Ok(values) if values.len() == 1 => vehicle.ecu_name = values.into_iter().next(),
            Ok(_) => reader.error(
                "ecu_name",
                EngineError::new(ErrorCode::Unavailable, "Multiple or empty ECU-name responses have no verified single-module attribution"),
            ),
            Err(error) => reader.error("ecu_name", error),
        }
    }
    vehicle.obd_compliance = reader.mode1_byte("obd_compliance", 0x1C);
    vehicle.fuel_type = reader.mode1_byte("fuel_type", 0x51);
    if reader.fatal.is_none() {
        match reader.connection.adapter_voltage(context) {
            Ok(voltage) => vehicle.adapter_voltage = Some(voltage),
            Err(error) => {
                if error.code.is_transport_failure() {
                    reader.fatal = Some(error.clone());
                }
                reader.error("adapter_voltage", error);
            }
        }
    } else {
        reader.error(
            "adapter_voltage",
            EngineError::new(
                ErrorCode::Disconnected,
                "Adapter voltage was not read after transport failure",
            ),
        );
    }
    (
        DiagnosticReport {
            observed_at: Utc::now(),
            connection: status,
            vehicle,
            readiness,
            drive_cycle_readiness,
            trouble_codes,
            errors: reader.errors,
        },
        reader.fatal,
        reader.observed_vehicle,
    )
}

/// Read Mode 02 (freeze frame) data for all supported signals.
///
/// Queries Mode 01 PID 0x02 for the trigger DTC, then requests each catalogued
/// signal PID via Mode 02. Unsupported or missing PIDs in the freeze frame are
/// silently skipped; only transport failures are propagated as fatal errors.
pub(crate) fn read_freeze_frame(
    connection: &mut ElmConnection,
    context: &OperationContext<'_>,
    status: ConnectionStatus,
    frame_number: u8,
) -> (FreezeFrame, Option<EngineError>, bool) {
    collect_freeze_frame(context, status, frame_number, |pid| {
        connection.query_freeze_frame(pid, frame_number, Duration::from_millis(1500), context)
    })
}

fn collect_freeze_frame(
    context: &OperationContext<'_>,
    status: ConnectionStatus,
    frame_number: u8,
    mut query: impl FnMut(u8) -> Result<ParsedResponse, EngineError>,
) -> (FreezeFrame, Option<EngineError>, bool) {
    let mut report = FreezeFrame {
        observed_at: Utc::now(),
        connection: status,
        frame_number,
        trigger_dtc: None,
        trigger_dtcs: Vec::new(),
        observations: BTreeMap::new(),
        module_observations: BTreeMap::new(),
        errors: Vec::new(),
    };
    let mut observed_vehicle = false;
    let mut fatal = None;
    let mut eligible_modules = BTreeSet::new();
    // The causal DTC must belong to this exact Mode 02 frame and responder.
    match context
        .check()
        .and_then(|_| query(0x02))
        .and_then(|response| {
            response.freeze_frame_payload(0x02, frame_number)?;
            Ok(response)
        }) {
        Ok(response) => {
            for (module, bytes) in response.freeze_frame_payloads(0x02, frame_number) {
                if bytes.len() != 2 {
                    report.errors.push(DiagnosticError {
                        target: "trigger_dtc".into(),
                        code: ErrorCode::DecodeFailure,
                        message: "Freeze-frame causal DTC requires exactly two bytes".into(),
                    });
                    continue;
                }
                observed_vehicle = true;
                if let Some(code) = decode_dtc_code(bytes[0], bytes[1]) {
                    eligible_modules.insert(module.clone());
                    report.trigger_dtcs.push(TroubleCode {
                        code,
                        status: DtcStatus::Stored,
                        description: None,
                        module_id: module,
                    });
                }
            }
            let codes: BTreeSet<_> = report
                .trigger_dtcs
                .iter()
                .map(|dtc| dtc.code.clone())
                .collect();
            if codes.len() == 1 {
                report.trigger_dtc = codes.into_iter().next();
            }
        }
        Err(error) => {
            if error.code.is_transport_failure() {
                fatal = Some(error.clone());
            }
            report.errors.push(DiagnosticError {
                target: "trigger_dtc".into(),
                code: error.code,
                message: error.message,
            });
        }
    }
    if eligible_modules.is_empty() {
        // No stored frame means zero-filled PID responses are not measurements.
        return (report, fatal, observed_vehicle);
    }
    for definition in crate::signals::definitions() {
        if fatal.is_some() {
            break;
        }
        let Some((1, pid)) = definition.obd_request() else {
            continue;
        };
        match context
            .check()
            .and_then(|_| query(pid))
            .and_then(|response| {
                response.freeze_frame_payload(pid, frame_number)?;
                Ok(response)
            }) {
            Ok(response) => {
                for issue in &response.issues {
                    report.errors.push(DiagnosticError {
                        target: definition.id.clone(),
                        code: ErrorCode::DecodeFailure,
                        message: issue.clone(),
                    });
                }
                for (module, bytes) in response.freeze_frame_payloads(pid, frame_number) {
                    if !eligible_modules.contains(&module) {
                        report.errors.push(DiagnosticError { target: definition.id.clone(),
                            code: ErrorCode::DecodeFailure,
                            message: "Response is not from a module with a causal DTC for the requested frame".into() });
                        continue;
                    }
                    match crate::signals::decode(pid, &bytes) {
                        Ok(value) => {
                            observed_vehicle = true;
                            let observation = SignalObservation {
                                signal_id: definition.id.clone(), source_id: report.connection.adapter_id.clone(),
                                module_id: module, observed_at: Some(Utc::now()), value: Some(value),
                                unit: definition.unit.clone(), quality: ObservationQuality::Recorded,
                                reason: Some("ECU freeze frame; observation time is retrieval time, not event time".into()),
                                raw_hex: Some(response.raw_hex.clone()), state: None, provenance: None,
                            };
                            report
                                .observations
                                .entry(definition.id.clone())
                                .or_insert_with(|| observation.clone());
                            report
                                .module_observations
                                .entry(definition.id.clone())
                                .or_default()
                                .push(observation);
                        }
                        Err(error) => report.errors.push(DiagnosticError {
                            target: definition.id.clone(),
                            code: error.code,
                            message: error.message,
                        }),
                    }
                }
            }
            Err(error) => {
                if error.code.is_transport_failure() {
                    fatal = Some(error.clone());
                }
                report.errors.push(DiagnosticError {
                    target: definition.id.clone(),
                    code: error.code,
                    message: error.message,
                });
            }
        }
    }
    (report, fatal, observed_vehicle)
}

fn decode_dtc_code(high: u8, low: u8) -> Option<String> {
    if high == 0 && low == 0 {
        return None;
    }
    let family = ['P', 'C', 'B', 'U'][usize::from(high >> 6)];
    Some(format!(
        "{family}{}{:X}{:02X}",
        (high >> 4) & 3,
        high & 0x0F,
        low
    ))
}

fn decode_drive_cycle_readiness(bytes: &[u8]) -> Result<ReadinessReport, EngineError> {
    let mut value = decode_readiness(bytes)?;
    // PID 41 byte A is reserved, unlike PID 01.
    value.mil_on = None;
    value.stored_dtc_count = None;
    Ok(value)
}

fn decode_readiness(bytes: &[u8]) -> Result<ReadinessReport, EngineError> {
    if bytes.len() < 4 {
        return Err(EngineError::new(
            ErrorCode::DecodeFailure,
            "Readiness requires four response bytes",
        ));
    }
    let compression = bytes[1] & 0x08 != 0;
    let mut monitors = Vec::new();
    for (index, id, label) in [
        (0, "misfire", "Misfire"),
        (1, "fuel_system", "Fuel system"),
        (2, "comprehensive_components", "Comprehensive components"),
    ] {
        let supported = bytes[1] & (1 << index) != 0;
        monitors.push(ReadinessMonitor {
            id: id.into(),
            label: label.into(),
            supported,
            complete: supported.then_some(bytes[1] & (1 << (index + 4)) == 0),
        });
    }
    let spark = [
        (0, "catalyst", "Catalyst"),
        (1, "heated_catalyst", "Heated catalyst"),
        (2, "evaporative_system", "Evaporative system"),
        (3, "secondary_air", "Secondary air"),
        (
            4,
            "air_conditioning_refrigerant",
            "Air-conditioning refrigerant",
        ),
        (5, "oxygen_sensor", "Oxygen sensor"),
        (6, "oxygen_sensor_heater", "Oxygen-sensor heater"),
        (7, "egr_vvt", "EGR / VVT"),
    ];
    let diesel = [
        (0, "nmhc_catalyst", "NMHC catalyst"),
        (1, "nox_scr", "NOx / SCR"),
        (3, "boost_pressure", "Boost pressure"),
        (5, "exhaust_gas_sensor", "Exhaust-gas sensor"),
        (6, "particulate_filter", "Particulate filter"),
        (7, "egr_vvt", "EGR / VVT"),
    ];
    let additional: &[(i32, &str, &str)] = if compression { &diesel } else { &spark };
    for (index, id, label) in additional {
        let supported = bytes[2] & (1 << index) != 0;
        monitors.push(ReadinessMonitor {
            id: (*id).into(),
            label: (*label).into(),
            supported,
            complete: supported.then_some(bytes[3] & (1 << index) == 0),
        });
    }
    Ok(ReadinessReport {
        available: true,
        mil_on: Some(bytes[0] & 0x80 != 0),
        stored_dtc_count: Some(bytes[0] & 0x7F),
        ignition_type: Some(if compression { "compression" } else { "spark" }.into()),
        monitors,
    })
}

fn decode_trouble_codes_partial(
    response: &ParsedResponse,
    mode: u8,
    status: DtcStatus,
    can: bool,
) -> (Vec<TroubleCode>, Vec<EngineError>) {
    let mut codes = Vec::new();
    let mut errors = Vec::new();
    for frame in response
        .frames
        .iter()
        .filter(|frame| frame.bytes.first() == Some(&(mode + 0x40)))
    {
        let part = ParsedResponse {
            frames: vec![frame.clone()],
            issues: Vec::new(),
            raw_hex: String::new(),
        };
        match decode_trouble_codes(&part, mode, status, can) {
            Ok(values) => codes.extend(values),
            Err(error) => errors.push(EngineError::new(
                error.code,
                format!(
                    "{}: {}",
                    frame
                        .module_id
                        .as_deref()
                        .unwrap_or("Unattributed responder"),
                    error.message
                ),
            )),
        }
    }
    (codes, errors)
}

fn decode_trouble_codes(
    response: &ParsedResponse,
    mode: u8,
    status: DtcStatus,
    can: bool,
) -> Result<Vec<TroubleCode>, EngineError> {
    let mut codes = Vec::new();
    for (module_id, payload) in response.payloads(mode, None) {
        let data = if can {
            let Some(count) = payload.first().copied() else {
                return Err(EngineError::new(
                    ErrorCode::DecodeFailure,
                    "CAN DTC response is missing its DTC-count byte",
                ));
            };
            let size = usize::from(count) * 2;
            if payload.len() < size + 1 || payload[1 + size..].iter().any(|byte| *byte != 0) {
                return Err(EngineError::new(
                    ErrorCode::DecodeFailure,
                    "CAN DTC count and response length disagree",
                ));
            }
            &payload[1..1 + size]
        } else {
            if payload.len() % 2 != 0 {
                return Err(EngineError::new(
                    ErrorCode::DecodeFailure,
                    "Legacy DTC response contains a truncated code",
                ));
            }
            payload.as_slice()
        };
        for pair in data.as_chunks::<2>().0 {
            if *pair == [0, 0] {
                continue;
            }
            let family = ['P', 'C', 'B', 'U'][usize::from(pair[0] >> 6)];
            let code = format!(
                "{family}{}{:X}{:02X}",
                (pair[0] >> 4) & 3,
                pair[0] & 0x0F,
                pair[1]
            );
            if !codes.iter().any(|existing: &TroubleCode| {
                existing.code == code && existing.module_id == module_id
            }) {
                let description = crate::dtc_descriptions::lookup(&code).map(str::to_string);
                codes.push(TroubleCode {
                    code,
                    status,
                    description,
                    module_id: module_id.clone(),
                });
            }
        }
    }
    Ok(codes)
}

fn mode9_records(
    response: &ParsedResponse,
    pid: u8,
    width: usize,
    can: bool,
) -> Result<Vec<Vec<u8>>, EngineError> {
    let mut groups: BTreeMap<Option<String>, Vec<Vec<u8>>> = BTreeMap::new();
    for (module, bytes) in response.payloads(9, Some(pid)) {
        groups.entry(module).or_default().push(bytes);
    }
    let mut records = Vec::new();
    for messages in groups.into_values() {
        if can {
            for bytes in messages {
                if bytes.len() <= width {
                    return Err(EngineError::new(
                        ErrorCode::DecodeFailure,
                        "Truncated CAN Mode 09 record",
                    ));
                }
                let count = usize::from(bytes[0]);
                let size = count
                    .checked_mul(width)
                    .filter(|size| *size > 0)
                    .ok_or_else(|| {
                        EngineError::new(ErrorCode::DecodeFailure, "Invalid Mode 09 record count")
                    })?;
                if bytes.len() < size + 1 || bytes[1 + size..].iter().any(|byte| *byte != 0) {
                    return Err(EngineError::new(
                        ErrorCode::DecodeFailure,
                        "Mode 09 record count and response length disagree",
                    ));
                }
                records.extend(bytes[1..1 + size].chunks_exact(width).map(<[u8]>::to_vec));
            }
        } else {
            let mut joined = Vec::new();
            for (index, bytes) in messages.into_iter().enumerate() {
                if bytes.first().copied().map(usize::from) != Some(index + 1) {
                    return Err(EngineError::new(
                        ErrorCode::Unavailable,
                        "Mode 09 fragments are incomplete or belong to ambiguous responders",
                    ));
                }
                joined.extend_from_slice(&bytes[1..]);
            }
            if pid == 2 {
                while joined.first() == Some(&0) && joined.len() > width {
                    joined.remove(0);
                }
                while joined.last() == Some(&0) && joined.len() > width {
                    joined.pop();
                }
            }
            if joined.is_empty() || joined.len() % width != 0 {
                return Err(EngineError::new(
                    ErrorCode::DecodeFailure,
                    "Incomplete Mode 09 identity record",
                ));
            }
            records.extend(joined.chunks_exact(width).map(<[u8]>::to_vec));
        }
    }
    if records.is_empty() {
        return Err(EngineError::new(
            ErrorCode::Unavailable,
            "No identity record was returned",
        ));
    }
    Ok(records)
}

fn decode_text(bytes: &[u8]) -> Result<String, EngineError> {
    if !bytes
        .iter()
        .all(|byte| *byte == 0 || (0x20..=0x7E).contains(byte))
    {
        return Err(EngineError::new(
            ErrorCode::DecodeFailure,
            "Identity text contains invalid non-ASCII bytes",
        ));
    }
    let value = String::from_utf8_lossy(bytes)
        .trim_matches(['\0', ' '])
        .to_string();
    if value.is_empty() {
        Err(EngineError::new(
            ErrorCode::Unavailable,
            "The identity response contained only padding",
        ))
    } else {
        Ok(value)
    }
}

fn decode_vin(bytes: &[u8]) -> Result<String, EngineError> {
    let value = decode_text(bytes)?.to_ascii_uppercase();
    if value.len() != 17
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() && !b"IOQ".contains(&byte))
        || value.bytes().all(|byte| byte == b'0')
    {
        return Err(EngineError::new(
            ErrorCode::DecodeFailure,
            "The returned VIN is not a valid 17-character VIN",
        ));
    }
    Ok(value)
}

#[cfg(test)]
mod tests {
    #[test]
    fn drive_cycle_reserved_byte_never_becomes_a_lamp_or_dtc_count() {
        for reserved in [0, 0x80, 0xFF] {
            let report = super::decode_drive_cycle_readiness(&[reserved, 0x11, 1, 1]).unwrap();
            assert_eq!(report.mil_on, None);
            assert_eq!(report.stored_dtc_count, None);
        }
    }

    #[test]
    fn freeze_frame_requires_causal_dtc_and_surfaces_cancellation_and_decode_errors() {
        use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
        use std::time::Instant;
        let generation = AtomicU64::new(0);
        let shutdown = AtomicBool::new(false);
        let context = super::OperationContext {
            deadline: Instant::now() + Duration::from_secs(5),
            generation: 0,
            current_generation: &generation,
            shutdown: &shutdown,
        };
        let mut queries = 0;
        let (report, fatal, observed) =
            super::collect_freeze_frame(&context, ConnectionStatus::disconnected(), 1, |pid| {
                queries += 1;
                assert_eq!(pid, 2);
                parse_response("42 02 01 00 00", "020201")
            });
        assert_eq!(queries, 1);
        assert!(report.observations.is_empty() && report.trigger_dtcs.is_empty());
        assert!(fatal.is_none() && observed);
        let (report, fatal, _) =
            super::collect_freeze_frame(&context, ConnectionStatus::disconnected(), 1, |pid| {
                if pid == 2 {
                    parse_response("42 02 01 01 33", "020201")
                } else {
                    generation.store(1, Ordering::Release);
                    parse_response(&format!("42 {pid:02X} 01"), "")
                }
            });
        assert_eq!(fatal.unwrap().code, ErrorCode::Disconnected);
        assert!(report
            .errors
            .iter()
            .any(|error| error.code == ErrorCode::DecodeFailure));
        assert!(report
            .errors
            .iter()
            .any(|error| error.code == ErrorCode::Disconnected));
        assert!(report.observations.is_empty());
    }
    use super::*;
    use crate::protocol::parse_response;

    #[test]
    fn malformed_diagnostic_data_is_not_a_transport_failure() {
        for error in [
            decode_readiness(&[0]).unwrap_err(),
            decode_text(&[0xFF]).unwrap_err(),
            decode_vin(b"short").unwrap_err(),
        ] {
            assert_eq!(error.code, ErrorCode::DecodeFailure);
            assert!(!error.code.is_transport_failure());
        }
        for code in [
            ErrorCode::Timeout,
            ErrorCode::Disconnected,
            ErrorCode::IoFailure,
        ] {
            assert!(code.is_transport_failure());
        }
        assert_eq!(ErrorCode::DecodeFailure.as_str(), "decode_failure");
    }

    #[test]
    fn dtc_count_is_transport_specific_and_descriptions_are_not_invented() {
        let can = parse_response("43 02 01 33 C1 23", "03").unwrap();
        let codes = decode_trouble_codes(&can, 3, DtcStatus::Stored, true).unwrap();
        assert_eq!(codes[0].code, "P0133");
        assert_eq!(codes[1].code, "U0123");
        // P0133 has a static lookup entry; U0123 (manufacturer network code) does not.
        assert!(
            codes[0].description.is_some(),
            "known generic code should have a static description"
        );
        assert!(
            codes[1].description.is_none(),
            "U0123 is not in the generic table; no description should be fabricated"
        );
        let legacy = parse_response("43 01 33 00 00", "03").unwrap();
        assert_eq!(
            decode_trouble_codes(&legacy, 3, DtcStatus::Stored, false)
                .unwrap()
                .len(),
            1
        );
        let truncated = parse_response("43 02 01 33", "03").unwrap();
        assert!(decode_trouble_codes(&truncated, 3, DtcStatus::Stored, true).is_err());
        let no_codes = parse_response("4A 00", "0A").unwrap();
        assert!(
            decode_trouble_codes(&no_codes, 0x0A, DtcStatus::Permanent, true)
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn readiness_preserves_zero_counts_and_unsupported_is_not_complete() {
        let readiness = decode_readiness(&[0, 0x11, 0x01, 0x01]).unwrap();
        assert_eq!(readiness.stored_dtc_count, Some(0));
        assert_eq!(readiness.mil_on, Some(false));
        assert_eq!(readiness.monitors[0].complete, Some(false));
        assert_eq!(readiness.monitors[1].complete, None);
        assert_eq!(readiness.monitors[3].complete, Some(false));
        assert!(decode_readiness(&[0]).is_err());
    }

    #[test]
    fn malformed_dtc_responder_does_not_discard_another_valid_response() {
        let response = parse_response("7E8 04 43 01 01 33\n7E9 04 43 02 01 33", "03").unwrap();
        let (codes, errors) = decode_trouble_codes_partial(&response, 3, DtcStatus::Stored, true);
        assert_eq!(codes.len(), 1);
        assert_eq!(codes[0].code, "P0133");
        assert_eq!(codes[0].module_id.as_deref(), Some("7E8"));
        assert_eq!(errors.len(), 1);
        assert!(errors[0].message.contains("7E9"));
    }

    #[test]
    fn vin_records_do_not_mix_unattributed_fragment_streams() {
        let good = parse_response(
            "49 02 01 31 32 33 34 35 36 37 38 39 30 31 32 33 34 35 36 37",
            "0902",
        )
        .unwrap();
        let records = mode9_records(&good, 2, 17, true).unwrap();
        assert_eq!(decode_vin(&records[0]).unwrap(), "12345678901234567");
        let ambiguous =
            parse_response("49 02 01 00 00 00 31\n49 02 01 00 00 00 32", "0902").unwrap();
        assert!(mode9_records(&ambiguous, 2, 17, false).is_err());
        let legacy_cvns =
            parse_response("49 06 01 01 02 03 04\n49 06 02 05 06 07 08", "0906").unwrap();
        assert_eq!(
            mode9_records(&legacy_cvns, 6, 4, false).unwrap(),
            [vec![1, 2, 3, 4], vec![5, 6, 7, 8],]
        );
    }
}
