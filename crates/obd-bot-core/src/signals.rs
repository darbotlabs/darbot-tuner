use crate::{EngineError, ErrorCode, SignalDefinition};

pub(crate) fn all_definitions() -> Vec<SignalDefinition> {
    definitions()
        .into_iter()
        .chain(crate::fobd::signal_definitions())
        .collect()
}

pub(crate) fn definitions() -> Vec<SignalDefinition> {
    [
        (
            "obd2.engine_speed",
            "Engine speed",
            "RPM",
            0x0C,
            "revolutions_per_minute",
            200,
        ),
        (
            "obd2.vehicle_speed",
            "Vehicle speed",
            "SPEED",
            0x0D,
            "kilometer_per_hour",
            200,
        ),
        (
            "obd2.coolant_temperature",
            "Coolant temperature",
            "COOLANT_TEMP",
            0x05,
            "degree_Celsius",
            2000,
        ),
        (
            "obd2.engine_load",
            "Calculated engine load",
            "ENGINE_LOAD",
            0x04,
            "percent",
            1000,
        ),
        (
            "obd2.throttle_position",
            "Throttle position",
            "THROTTLE_POS",
            0x11,
            "percent",
            1000,
        ),
        (
            "obd2.mass_air_flow",
            "Mass air flow",
            "MAF",
            0x10,
            "gram_per_second",
            1000,
        ),
        (
            "obd2.fuel_level",
            "Fuel level",
            "FUEL_LEVEL",
            0x2F,
            "percent",
            5000,
        ),
        (
            "obd2.intake_air_temperature",
            "Intake air temperature",
            "INTAKE_TEMP",
            0x0F,
            "degree_Celsius",
            2000,
        ),
        (
            "obd2.intake_manifold_pressure",
            "Intake manifold pressure",
            "INTAKE_PRESSURE",
            0x0B,
            "kilopascal",
            1000,
        ),
        (
            "obd2.control_module_voltage",
            "Control module voltage",
            "CONTROL_MODULE_VOLTAGE",
            0x42,
            "volt",
            2000,
        ),
        (
            "obd2.timing_advance",
            "Timing advance",
            "TIMING_ADVANCE",
            0x0E,
            "degree",
            1000,
        ),
        (
            "obd2.short_term_fuel_trim_bank_1",
            "Short-term fuel trim, bank 1",
            "SHORT_FUEL_TRIM_1",
            0x06,
            "percent",
            1000,
        ),
        (
            "obd2.commanded_equivalence_ratio",
            "Commanded equivalence ratio",
            "COMMANDED_EQUIV_RATIO",
            0x44,
            "ratio",
            2000,
        ),
        (
            "obd2.fuel_rail_pressure",
            "Direct-injection fuel rail pressure",
            "FUEL_RAIL_PRESSURE_DIRECT",
            0x23,
            "kilopascal",
            2000,
        ),
        (
            "obd2.ambient_air_temperature",
            "Ambient air temperature",
            "AMBIANT_AIR_TEMP",
            0x46,
            "degree_Celsius",
            5000,
        ),
        (
            "obd2.oil_temperature",
            "Oil temperature",
            "OIL_TEMP",
            0x5C,
            "degree_Celsius",
            5000,
        ),
        (
            "obd2.engine_runtime",
            "Engine runtime",
            "RUN_TIME",
            0x1F,
            "second",
            1000,
        ),
        (
            "obd2.barometric_pressure",
            "Barometric pressure",
            "BAROMETRIC_PRESSURE",
            0x33,
            "kilopascal",
            5000,
        ),
        (
            "obd2.long_term_fuel_trim_bank_1",
            "Long-term fuel trim, bank 1",
            "LONG_FUEL_TRIM_1",
            0x07,
            "percent",
            2000,
        ),
        (
            "obd2.short_term_fuel_trim_bank_2",
            "Short-term fuel trim, bank 2",
            "SHORT_FUEL_TRIM_2",
            0x08,
            "percent",
            1000,
        ),
        (
            "obd2.long_term_fuel_trim_bank_2",
            "Long-term fuel trim, bank 2",
            "LONG_FUEL_TRIM_2",
            0x09,
            "percent",
            2000,
        ),
        (
            "obd2.distance_with_mil",
            "Distance traveled with MIL on",
            "DISTANCE_W_MIL",
            0x21,
            "kilometer",
            5000,
        ),
        (
            "obd2.commanded_egr",
            "Commanded EGR",
            "COMMANDED_EGR",
            0x2C,
            "percent",
            2000,
        ),
        (
            "obd2.egr_error",
            "EGR error",
            "EGR_ERROR",
            0x2D,
            "percent",
            2000,
        ),
        (
            "obd2.distance_since_dtc_clear",
            "Distance since DTCs cleared",
            "DISTANCE_SINCE_DTC_CLEAR",
            0x31,
            "kilometer",
            5000,
        ),
        (
            "obd2.absolute_load",
            "Absolute load value",
            "ABSOLUTE_LOAD_VALUE",
            0x43,
            "percent",
            1000,
        ),
        (
            "obd2.relative_throttle_position",
            "Relative throttle position",
            "RELATIVE_THROTTLE_POS",
            0x45,
            "percent",
            1000,
        ),
        (
            "obd2.absolute_throttle_b",
            "Absolute throttle position B",
            "THROTTLE_POS_B",
            0x47,
            "percent",
            1000,
        ),
        (
            "obd2.accelerator_pedal_d",
            "Accelerator pedal position D",
            "PEDAL_D",
            0x49,
            "percent",
            500,
        ),
        (
            "obd2.accelerator_pedal_e",
            "Accelerator pedal position E",
            "PEDAL_E",
            0x4A,
            "percent",
            500,
        ),
        (
            "obd2.commanded_throttle_actuator",
            "Commanded throttle actuator",
            "COMMANDED_THROTTLE_ACTUATOR",
            0x4C,
            "percent",
            1000,
        ),
        (
            "obd2.time_run_with_mil",
            "Time run with MIL on",
            "TIME_WITH_MIL",
            0x4D,
            "minute",
            5000,
        ),
        (
            "obd2.time_since_dtc_clear",
            "Time since DTCs cleared",
            "TIME_SINCE_DTC_CLEARED",
            0x4E,
            "minute",
            5000,
        ),
        (
            "obd2.ethanol_fuel",
            "Ethanol fuel percentage",
            "ETHANOL_FUEL",
            0x52,
            "percent",
            5000,
        ),
        (
            "obd2.fuel_injection_timing",
            "Fuel injection timing",
            "FUEL_INJECT_TIMING",
            0x5D,
            "degree",
            1000,
        ),
        (
            "obd2.engine_fuel_rate",
            "Engine fuel rate",
            "ENGINE_FUEL_RATE",
            0x5E,
            "liter_per_hour",
            2000,
        ),
    ]
    .into_iter()
    .map(
        |(id, label, command, pid, unit, interval)| SignalDefinition {
            id: id.into(),
            label: label.into(),
            legacy_command: Some(command.into()),
            mode: Some(1),
            pid: Some(pid),
            request: crate::SignalRequest::ObdPid { mode: 1, pid },
            provenance: None,
            unit: Some(unit.into()),
            minimum_interval_ms: interval,
        },
    )
    .collect()
}

pub(crate) fn decode(pid: u8, payload: &[u8]) -> Result<f64, EngineError> {
    let required = if matches!(
        pid,
        0x0C | 0x10 | 0x1F | 0x21 | 0x23 | 0x31 | 0x42 | 0x43 | 0x44 | 0x4D | 0x4E | 0x5D | 0x5E
    ) {
        2
    } else {
        1
    };
    if payload.len() < required {
        return Err(EngineError::new(
            ErrorCode::DecodeFailure,
            format!("Truncated Mode 01 PID {pid:02X}: expected {required} data bytes"),
        ));
    }
    let a = f64::from(payload[0]);
    let word = || f64::from(u16::from_be_bytes([payload[0], payload[1]]));
    match pid {
        0x04 | 0x11 | 0x2F => Ok(a * 100.0 / 255.0),
        0x05 | 0x0F | 0x46 | 0x5C => Ok(a - 40.0),
        0x06 => Ok((a - 128.0) * 100.0 / 128.0),
        0x07..=0x09 => Ok((a - 128.0) * 100.0 / 128.0),
        0x0B | 0x0D | 0x33 => Ok(a),
        0x0C => Ok(word() / 4.0),
        0x0E => Ok(a / 2.0 - 64.0),
        0x10 => Ok(word() / 100.0),
        0x1F => Ok(word()),
        0x21 | 0x31 => Ok(word()),
        0x23 => Ok(word() * 10.0),
        0x2C | 0x45 | 0x47 | 0x49 | 0x4A | 0x4C | 0x52 => Ok(a * 100.0 / 255.0),
        0x2D => Ok((a - 128.0) * 100.0 / 128.0),
        0x42 => Ok(word() / 1000.0),
        0x43 => Ok(word() * 100.0 / 255.0),
        0x44 => Ok(word() / 32768.0),
        0x4D | 0x4E => Ok(word()),
        0x5D => Ok((word() - 26_880.0) / 128.0),
        0x5E => Ok(word() / 20.0),
        _ => Err(EngineError::new(
            ErrorCode::Unsupported,
            format!("No approved numeric decoder for Mode 01 PID {pid:02X}"),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numeric_decoding_preserves_zero_and_signed_offsets() {
        assert_eq!(decode(0x0C, &[0, 0]).unwrap(), 0.0);
        assert_eq!(decode(0x06, &[128]).unwrap(), 0.0);
        assert_eq!(decode(0x07, &[128]).unwrap(), 0.0);
        assert_eq!(decode(0x05, &[0]).unwrap(), -40.0);
        assert_eq!(decode(0x21, &[0, 10]).unwrap(), 10.0);
        assert_eq!(decode(0x4D, &[0, 5]).unwrap(), 5.0);
        assert_eq!(decode(0x5D, &[0x69, 0x00]).unwrap(), 0.0); // 26880 / 128 = 210, (26880 - 26880)/128 = 0
        assert_eq!(decode(0x5E, &[0, 20]).unwrap(), 1.0); // 20 / 20 = 1
        assert_eq!(decode(0x23, &[1, 0]).unwrap(), 2560.0);
        assert_eq!(decode(0x44, &[0x80, 0]).unwrap(), 1.0);
        assert_eq!(decode(0x1F, &[0, 1]).unwrap(), 1.0);
        assert_eq!(
            decode(0x0C, &[0]).unwrap_err().code,
            ErrorCode::DecodeFailure
        );
        assert_eq!(
            decode(0x43, &[0]).unwrap_err().code,
            ErrorCode::DecodeFailure
        );
    }

    #[test]
    fn driving_signals_have_fast_minimum_intervals_without_relabeling_source_units() {
        let definitions = definitions();
        let rpm = definitions
            .iter()
            .find(|signal| signal.legacy_command.as_deref() == Some("RPM"))
            .unwrap();
        let speed = definitions
            .iter()
            .find(|signal| signal.legacy_command.as_deref() == Some("SPEED"))
            .unwrap();
        assert_eq!(rpm.minimum_interval_ms, 200);
        assert_eq!(speed.minimum_interval_ms, 200);
        assert_eq!(speed.unit.as_deref(), Some("kilometer_per_hour"));
        // Accelerator pedal signals are fast-changing driving signals (500 ms)
        let fast_pids: &[Option<u8>] = &[Some(0x0C), Some(0x0D), Some(0x49), Some(0x4A)];
        assert!(definitions
            .iter()
            .filter(|signal| !fast_pids.contains(&signal.pid))
            .all(|signal| signal.minimum_interval_ms >= 1000));
        let pedal_d = definitions.iter().find(|s| s.pid == Some(0x49)).unwrap();
        let pedal_e = definitions.iter().find(|s| s.pid == Some(0x4A)).unwrap();
        assert_eq!(pedal_d.minimum_interval_ms, 500);
        assert_eq!(pedal_e.minimum_interval_ms, 500);
    }
}
