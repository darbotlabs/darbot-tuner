//! Source-attributed Ford read-only signal definitions and pure payload decoding.
//!
//! The definitions and captured examples are adapted from OBDb/Ford-F-150 under
//! CC-BY-SA-4.0; see docs/fobd/OBDB_ATTRIBUTION.md. Decoder/control implementation
//! is original Darbot code under the repository license. A definition is not a
//! vehicle support claim: these captures identify model year, not trim, engine,
//! calibration or transmission, and no Raptor validation is implied.

use serde::Serialize;

use chrono::{DateTime, Utc};
use darbot_vehicle_model::{
    ConnectionStatus, DiagnosticError, EngineError, ErrorCode, SignalDefinition, SignalProvenance,
    SignalRequest,
};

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
    pub definition: FordSignalDefinition,
    pub provenance: FordProvenance,
    pub connection: ConnectionStatus,
    pub observations: Vec<FordSignalReading>,
    pub errors: Vec<DiagnosticError>,
    pub raw_response: Option<String>,
    pub semantic_applicability_verified: bool,
}

pub const SOURCE_REPOSITORY: &str = "https://github.com/OBDb/Ford-F-150";
pub const SOURCE_COMMIT: &str = "4882e5919395fbe5d9791d66e031d127e89796ce";
pub const SOURCE_LICENSE: &str = "CC-BY-SA-4.0";

#[derive(Clone, Copy, Debug, Serialize)]
pub struct FordProvenance {
    pub repository: &'static str,
    pub commit: &'static str,
    pub license: &'static str,
    pub capture_model_year: u16,
    pub vehicle_applicability: &'static str,
}

pub const PROVENANCE: FordProvenance = FordProvenance {
    repository: SOURCE_REPOSITORY,
    commit: SOURCE_COMMIT,
    license: SOURCE_LICENSE,
    capture_model_year: 2017,
    vehicle_applicability: "Ford F-150 family capture; trim, engine, transmission and calibration are unspecified. Not validated on this vehicle or specifically on a Raptor/10R80.",
};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FordValidationStatus {
    CaptureVerifiedNotVehicleValidated,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FordBus {
    /// Standard 11-bit powertrain diagnostic CAN. Connection still must verify it.
    HsCan500K,
    /// Captures establish CAN addresses, but do not identify the physical route.
    /// Do not automatically switch buses or infer HS/MS capability from this value.
    Can11BitRouteUnverified,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct FordModuleDefinition {
    pub id: &'static str,
    pub label: &'static str,
    pub request_id: u16,
    pub response_id: u16,
    pub bus: FordBus,
}

/// Expected addressing, not a list of modules detected on the current vehicle.
pub const MODULES: &[FordModuleDefinition] = &[
    FordModuleDefinition {
        id: "fobd.pcm",
        label: "Powertrain diagnostic module",
        request_id: 0x7E0,
        response_id: 0x7E8,
        bus: FordBus::HsCan500K,
    },
    FordModuleDefinition {
        id: "fobd.tcm",
        label: "Transmission diagnostic module",
        request_id: 0x7E1,
        response_id: 0x7E9,
        bus: FordBus::HsCan500K,
    },
    FordModuleDefinition {
        id: "fobd.bcm",
        label: "Body control diagnostic module",
        request_id: 0x726,
        response_id: 0x72E,
        bus: FordBus::Can11BitRouteUnverified,
    },
];

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FordEncoding {
    Unsigned8,
    Unsigned16BigEndian,
    Signed16BigEndian,
}

impl FordEncoding {
    pub const fn data_bytes(self) -> usize {
        match self {
            Self::Unsigned8 => 1,
            Self::Unsigned16BigEndian | Self::Signed16BigEndian => 2,
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct FordEnumValue {
    pub raw: u8,
    pub label: &'static str,
}

const GEARS: &[FordEnumValue] = &[
    FordEnumValue { raw: 1, label: "1" },
    FordEnumValue { raw: 2, label: "2" },
    FordEnumValue { raw: 3, label: "3" },
    FordEnumValue { raw: 4, label: "4" },
    FordEnumValue { raw: 5, label: "5" },
    FordEnumValue { raw: 6, label: "6" },
    FordEnumValue { raw: 7, label: "7" },
    FordEnumValue { raw: 8, label: "8" },
    FordEnumValue { raw: 9, label: "9" },
    FordEnumValue {
        raw: 10,
        label: "10",
    },
];

const RANGES: &[FordEnumValue] = &[
    FordEnumValue {
        raw: 10,
        label: "manual",
    },
    FordEnumValue {
        raw: 46,
        label: "drive",
    },
    FordEnumValue {
        raw: 50,
        label: "neutral",
    },
    FordEnumValue {
        raw: 60,
        label: "reverse",
    },
    FordEnumValue {
        raw: 70,
        label: "park",
    },
];

#[derive(Clone, Copy, Debug, Serialize)]
pub struct FordSignalDefinition {
    pub id: &'static str,
    pub label: &'static str,
    pub did: u16,
    pub request_id: u16,
    pub response_ids: &'static [u16],
    pub bus: FordBus,
    pub unit: &'static str,
    pub minimum_interval_ms: u64,
    pub encoding: FordEncoding,
    pub multiplier: f64,
    pub divisor: f64,
    pub offset: f64,
    pub enum_values: &'static [FordEnumValue],
    pub validation_status: FordValidationStatus,
    pub source_signal_id: &'static str,
    pub source_fixture: &'static str,
}

impl FordSignalDefinition {
    /// UDS ReadDataByIdentifier, without ISO-TP framing or adapter commands.
    pub const fn request(self) -> [u8; 3] {
        let bytes = self.did.to_be_bytes();
        [0x22, bytes[0], bytes[1]]
    }

    pub fn source_url(self) -> String {
        format!("{SOURCE_REPOSITORY}/blob/{SOURCE_COMMIT}/signalsets/v3/default.json")
    }
}

// Exact scale/enum data is adapted from the pinned OBDb signal set. Intervals
// are Darbot presentation scheduling choices, not promised acquisition rates.
const SIGNALS: &[FordSignalDefinition] = &[
    FordSignalDefinition {
        id: "fobd.transmission.current_gear",
        label: "Transmission current gear",
        did: 0x1E12,
        request_id: 0x7E0,
        response_ids: &[0x7E8],
        bus: FordBus::HsCan500K,
        unit: "gear",
        minimum_interval_ms: 250,
        encoding: FordEncoding::Unsigned8,
        multiplier: 1.0,
        divisor: 1.0,
        offset: 0.0,
        enum_values: GEARS,
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_GEAR",
        source_fixture: "tests/test_cases/2017/commands/7E0.7E8.221E12|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.transmission.fluid_temperature",
        label: "Transmission fluid temperature",
        did: 0x1E1C,
        request_id: 0x7DF,
        response_ids: &[0x7E8, 0x7E9],
        bus: FordBus::HsCan500K,
        unit: "degree_Celsius",
        minimum_interval_ms: 5000,
        encoding: FordEncoding::Signed16BigEndian,
        multiplier: 1.0,
        divisor: 16.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_TOT",
        source_fixture: "tests/test_cases/2017/commands/7DF.221E1C|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.transmission.range",
        label: "Transmission range",
        did: 0x1E23,
        request_id: 0x7E0,
        response_ids: &[0x7E8],
        bus: FordBus::HsCan500K,
        unit: "enumeration",
        minimum_interval_ms: 500,
        encoding: FordEncoding::Unsigned8,
        multiplier: 1.0,
        divisor: 1.0,
        offset: 0.0,
        enum_values: RANGES,
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_GEAR_SHFT",
        source_fixture: "tests/test_cases/2017/commands/7E0.7E8.221E23|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.transmission.measured_axle_gear_ratio",
        label: "Measured axle gear ratio (source definition)",
        did: 0x1E16,
        request_id: 0x7E0,
        response_ids: &[0x7E8],
        bus: FordBus::HsCan500K,
        unit: "ratio",
        minimum_interval_ms: 1000,
        encoding: FordEncoding::Unsigned16BigEndian,
        multiplier: 1.0,
        divisor: 4096.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_AXLE_GEAR_RATIO_MEAS",
        source_fixture: "tests/test_cases/2017/commands/7E0.7E8.221E16|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.transmission.commanded_ratio",
        label: "Transmission commanded gear ratio",
        did: 0x1E19,
        request_id: 0x7E0,
        response_ids: &[0x7E8],
        bus: FordBus::HsCan500K,
        unit: "ratio",
        minimum_interval_ms: 1000,
        encoding: FordEncoding::Unsigned16BigEndian,
        multiplier: 16.0,
        divisor: 65535.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_PCM_CMD_TRANS_GEAR_RATIO",
        source_fixture: "tests/test_cases/2017/commands/7E0.7E8.221E19|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.transmission.commanded_line_pressure",
        label: "Transmission commanded line pressure",
        did: 0x1E1A,
        request_id: 0x7E0,
        response_ids: &[0x7E8],
        bus: FordBus::HsCan500K,
        unit: "kilopascal",
        minimum_interval_ms: 1000,
        encoding: FordEncoding::Signed16BigEndian,
        multiplier: 2.0,
        divisor: 1.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_PCM_CMD_TRANS_MAIN_LINE_P",
        source_fixture: "tests/test_cases/2017/commands/7E0.7E8.221E1A|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.bcm.tire_pressure_front_left",
        label: "Front left tire pressure",
        did: 0x2813,
        request_id: 0x726,
        response_ids: &[0x72E],
        bus: FordBus::Can11BitRouteUnverified,
        unit: "psi",
        minimum_interval_ms: 5000,
        encoding: FordEncoding::Unsigned16BigEndian,
        multiplier: 1.0,
        divisor: 20.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_TP_FL",
        source_fixture: "tests/test_cases/2017/commands/726.72E.222813|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.bcm.tire_pressure_front_right",
        label: "Front right tire pressure",
        did: 0x2814,
        request_id: 0x726,
        response_ids: &[0x72E],
        bus: FordBus::Can11BitRouteUnverified,
        unit: "psi",
        minimum_interval_ms: 5000,
        encoding: FordEncoding::Unsigned16BigEndian,
        multiplier: 1.0,
        divisor: 20.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_TP_FR",
        source_fixture: "tests/test_cases/2017/commands/726.72E.222814|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.bcm.tire_pressure_rear_right",
        label: "Rear right tire pressure (outer sensor)",
        did: 0x2815,
        request_id: 0x726,
        response_ids: &[0x72E],
        bus: FordBus::Can11BitRouteUnverified,
        unit: "psi",
        minimum_interval_ms: 5000,
        encoding: FordEncoding::Unsigned16BigEndian,
        multiplier: 1.0,
        divisor: 20.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_TP_RRO",
        source_fixture: "tests/test_cases/2017/commands/726.72E.222815|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.bcm.tire_pressure_rear_left",
        label: "Rear left tire pressure (outer sensor)",
        did: 0x2816,
        request_id: 0x726,
        response_ids: &[0x72E],
        bus: FordBus::Can11BitRouteUnverified,
        unit: "psi",
        minimum_interval_ms: 5000,
        encoding: FordEncoding::Unsigned16BigEndian,
        multiplier: 1.0,
        divisor: 20.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_TP_RLO",
        source_fixture: "tests/test_cases/2017/commands/726.72E.222816|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.bcm.battery_state_of_charge",
        label: "Battery state of charge",
        did: 0x4028,
        request_id: 0x726,
        response_ids: &[0x72E],
        bus: FordBus::Can11BitRouteUnverified,
        unit: "percent",
        minimum_interval_ms: 10000,
        encoding: FordEncoding::Unsigned8,
        multiplier: 1.0,
        divisor: 1.0,
        offset: 0.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_BATT_SOC",
        source_fixture: "tests/test_cases/2017/commands/726.72E.224028|f=2009-.yaml",
    },
    FordSignalDefinition {
        id: "fobd.bcm.battery_temperature",
        label: "Battery temperature",
        did: 0x4029,
        request_id: 0x726,
        response_ids: &[0x72E],
        bus: FordBus::Can11BitRouteUnverified,
        unit: "degree_Celsius",
        minimum_interval_ms: 10000,
        encoding: FordEncoding::Unsigned8,
        multiplier: 1.0,
        divisor: 1.0,
        offset: -40.0,
        enum_values: &[],
        validation_status: FordValidationStatus::CaptureVerifiedNotVehicleValidated,
        source_signal_id: "F150_BATT_TEMP",
        source_fixture: "tests/test_cases/2017/commands/726.72E.224029|f=2009-2020.yaml",
    },
];

pub fn definitions() -> &'static [FordSignalDefinition] {
    SIGNALS
}

pub fn lookup(id: &str) -> Option<&'static FordSignalDefinition> {
    SIGNALS.iter().find(|definition| definition.id == id)
}

/// A separate identity for each responder; a candidate is not a detected module.
pub fn observation_id(catalog_id: &str, response_id: u16) -> String {
    format!("{catalog_id}/{response_id:03X}")
}

pub fn signal_definitions() -> Vec<SignalDefinition> {
    definitions()
        .iter()
        .flat_map(|definition| {
            definition
                .response_ids
                .iter()
                .map(move |response_id| SignalDefinition {
                    id: observation_id(definition.id, *response_id),
                    label: format!("{} [CAN {response_id:03X}]", definition.label),
                    legacy_command: None,
                    mode: None,
                    pid: None,
                    request: SignalRequest::FordDid {
                        catalog_id: definition.id.into(),
                        did: definition.did,
                        request_can_id: definition.request_id,
                        response_can_id: *response_id,
                    },
                    provenance: Some(provenance("definition")),
                    unit: Some(definition.unit.into()),
                    minimum_interval_ms: definition.minimum_interval_ms,
                })
        })
        .collect()
}

pub fn provenance(kind: &str) -> SignalProvenance {
    SignalProvenance {
        kind: kind.into(),
        source: format!("{SOURCE_REPOSITORY}/tree/{SOURCE_COMMIT}"),
        license: SOURCE_LICENSE.into(),
        validated_against_vehicle: false,
        notes: PROVENANCE.vehicle_applicability.into(),
    }
}

pub fn module_for_response(response_id: u16) -> Option<&'static FordModuleDefinition> {
    MODULES
        .iter()
        .find(|module| module.response_id == response_id)
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct FordDecodedValue {
    pub value: f64,
    /// Unknown enum bytes remain numeric and unlabelled; they are never guessed.
    pub label: Option<&'static str>,
    pub response_id: u16,
    pub module_id: Option<&'static str>,
}

/// Decode one reassembled UDS payload, including its 0x62 service and DID.
/// The transport must strip the CAN ID and ISO-TP length/padding, and must not
/// join replies from separate ECUs. Multiple TFT responders stay separate.
pub fn decode(
    definition: &FordSignalDefinition,
    response_id: u16,
    payload: &[u8],
) -> Result<FordDecodedValue, EngineError> {
    if !definition.response_ids.contains(&response_id) {
        return Err(EngineError::new(
            ErrorCode::DecodeFailure,
            format!(
                "{} does not accept response ECU {response_id:03X}",
                definition.id
            ),
        ));
    }
    if payload.len() == 3 && payload[0] == 0x7F && payload[1] == 0x22 {
        let code = if matches!(payload[2], 0x11 | 0x12) {
            ErrorCode::Unsupported
        } else if payload[2] == 0x78 {
            ErrorCode::Unavailable
        } else {
            ErrorCode::RequestRejected
        };
        let meaning = match payload[2] {
            0x11 => "service not supported",
            0x12 => "subfunction not supported",
            0x13 => "incorrect message length or format",
            0x21 => "busy; repeat request",
            0x22 => "conditions not correct",
            0x31 => "request out of range on this ECU/route/session; not proof that the vehicle lacks this measurement",
            0x33 => "security access denied; no unlock attempted",
            0x78 => "response pending; no final positive reading received",
            _ => "unclassified negative response",
        };
        return Err(EngineError::new(
            code,
            format!(
                "ECU {response_id:03X} rejected DID {:04X}: UDS NRC {:02X} ({meaning})",
                definition.did, payload[2]
            ),
        ));
    }
    let did = definition.did.to_be_bytes();
    if payload.len() != 3 + definition.encoding.data_bytes()
        || payload.get(..3) != Some(&[0x62, did[0], did[1]])
    {
        return Err(EngineError::new(
            ErrorCode::DecodeFailure,
            format!(
                "Expected positive 62{:04X} response with {} data byte(s) for {}",
                definition.did,
                definition.encoding.data_bytes(),
                definition.id
            ),
        ));
    }
    let raw = match definition.encoding {
        FordEncoding::Unsigned8 => f64::from(payload[3]),
        FordEncoding::Unsigned16BigEndian => {
            f64::from(u16::from_be_bytes([payload[3], payload[4]]))
        }
        FordEncoding::Signed16BigEndian => f64::from(i16::from_be_bytes([payload[3], payload[4]])),
    };
    let value = raw * definition.multiplier / definition.divisor + definition.offset;
    if !value.is_finite() {
        return Err(EngineError::new(
            ErrorCode::DecodeFailure,
            "Non-finite Ford signal scaling result",
        ));
    }
    let label = if definition.encoding == FordEncoding::Unsigned8 {
        definition
            .enum_values
            .iter()
            .find(|item| item.raw == payload[3])
            .map(|item| item.label)
    } else {
        None
    };
    Ok(FordDecodedValue {
        value,
        label,
        response_id,
        module_id: module_for_response(response_id).map(|module| module.id),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    // These full, header-bearing frames are actual 2017-year fixtures from the
    // pinned source. They do not establish Raptor/10R80 or current-vehicle support.
    // Strip only single-frame ISO-TP length here; production parsing is separate.
    fn captured(id: &str, frame: &str) -> FordDecodedValue {
        let compact = frame
            .chars()
            .filter(|character| !character.is_ascii_whitespace())
            .collect::<String>();
        let response = u16::from_str_radix(&compact[..3], 16).unwrap();
        let bytes = compact.as_bytes()[3..]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|pair| u8::from_str_radix(std::str::from_utf8(pair).unwrap(), 16).unwrap())
            .collect::<Vec<_>>();
        assert_eq!(usize::from(bytes[0]), bytes.len() - 1);
        decode(lookup(id).unwrap(), response, &bytes[1..]).unwrap()
    }

    #[test]
    fn captured_gear_and_range_are_decoded_without_inference() {
        let gear = captured("fobd.transmission.current_gear", "7E804621E1206");
        assert_eq!(gear.value, 6.0);
        assert_eq!(gear.label, Some("6"));
        assert_eq!(gear.module_id, Some("fobd.pcm"));
        assert_eq!(
            captured("fobd.transmission.range", "7E804621E232E").label,
            Some("drive")
        );
        assert_eq!(
            captured("fobd.transmission.range", "7E804621E2346").label,
            Some("park")
        );
    }

    #[test]
    fn captured_tft_responses_retain_their_actual_module() {
        let pcm = captured(
            "fobd.transmission.fluid_temperature",
            "7E8 05 62 1E 1C 03 36",
        );
        let tcm = captured("fobd.transmission.fluid_temperature", "7E905621E1C00EA");
        assert_eq!(pcm.value, 51.375);
        assert_eq!(tcm.value, 14.625);
        assert_eq!(pcm.module_id, Some("fobd.pcm"));
        assert_eq!(tcm.module_id, Some("fobd.tcm"));
    }

    #[test]
    fn captured_ratios_and_commanded_pressure_keep_source_semantics() {
        assert_eq!(
            captured(
                "fobd.transmission.measured_axle_gear_ratio",
                "7E805621E160B0E"
            )
            .value,
            2830.0 / 4096.0
        );
        assert_eq!(
            captured("fobd.transmission.commanded_ratio", "7E805621E190B0E").value,
            2830.0 * 16.0 / 65535.0
        );
        assert_eq!(
            captured(
                "fobd.transmission.commanded_line_pressure",
                "7E805621E1A0078"
            )
            .value,
            240.0
        );
    }

    #[test]
    fn captured_bcm_pressure_and_battery_values_decode_exactly() {
        for (id, frame, expected) in [
            ("fobd.bcm.tire_pressure_front_left", "72E0562281302E2", 36.9),
            (
                "fobd.bcm.tire_pressure_front_right",
                "72E0562281402FB",
                38.15,
            ),
            (
                "fobd.bcm.tire_pressure_rear_right",
                "72E05622815030F",
                39.15,
            ),
            ("fobd.bcm.tire_pressure_rear_left", "72E0562281602FB", 38.15),
            ("fobd.bcm.battery_state_of_charge", "72E046240283C", 60.0),
            ("fobd.bcm.battery_temperature", "72E046240292F", 7.0),
        ] {
            let decoded = captured(id, frame);
            assert_eq!(decoded.value, expected);
            assert_eq!(decoded.module_id, Some("fobd.bcm"));
        }
    }

    #[test]
    fn malformed_unrelated_and_wrong_module_payloads_are_not_readings() {
        let tft = lookup("fobd.transmission.fluid_temperature").unwrap();
        for payload in [
            &[][..],
            &[0x62, 0x1E, 0x1C],
            &[0x62, 0x1E, 0x12, 0, 1],
            &[0x59, 0x02, 0xFF],
            &[0x62, 0x1E, 0x1C, 0, 1, 0],
        ] {
            assert_eq!(
                decode(tft, 0x7E8, payload).unwrap_err().code,
                ErrorCode::DecodeFailure
            );
        }
        assert_eq!(
            decode(tft, 0x72E, &[0x62, 0x1E, 0x1C, 0, 1])
                .unwrap_err()
                .code,
            ErrorCode::DecodeFailure
        );
        assert_eq!(
            decode(tft, 0x7E8, &[0x7F, 0x22, 0x31]).unwrap_err().code,
            ErrorCode::RequestRejected
        );
        assert_eq!(
            decode(tft, 0x7E8, &[0x7F, 0x22, 0x78]).unwrap_err().code,
            ErrorCode::Unavailable
        );
    }

    #[test]
    fn signed_scaling_and_unknown_enum_boundaries_are_explicit() {
        // Constructed boundary cases, not captured vehicle readings.
        let tft = lookup("fobd.transmission.fluid_temperature").unwrap();
        assert_eq!(
            decode(tft, 0x7E8, &[0x62, 0x1E, 0x1C, 0xFF, 0xF0])
                .unwrap()
                .value,
            -1.0
        );
        let range = lookup("fobd.transmission.range").unwrap();
        let unknown = decode(range, 0x7E8, &[0x62, 0x1E, 0x23, 0xFF]).unwrap();
        assert_eq!(unknown.value, 255.0);
        assert_eq!(unknown.label, None);
    }

    #[test]
    fn catalog_is_explicitly_not_vehicle_validated() {
        let mut ids = std::collections::BTreeSet::new();
        for definition in definitions() {
            assert!(ids.insert(definition.id));
            assert_eq!(
                definition.validation_status,
                FordValidationStatus::CaptureVerifiedNotVehicleValidated
            );
            assert_eq!(definition.request()[0], 0x22);
            assert!(!definition.response_ids.is_empty());
            assert!(definition
                .source_fixture
                .starts_with("tests/test_cases/2017/commands/"));
        }
        assert_eq!(definitions().len(), 12);
    }
}
