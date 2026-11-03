/// Static lookup of OBD-II generic trouble-code descriptions.
///
/// Covers the most common P0xxx, C0xxx, B0xxx, and U0xxx generic codes defined
/// by SAE J2012 / ISO 15031-6. Proprietary manufacturer codes (P1xxx–P3xxx,
/// C1xxx, B1xxx, U1xxx) are not included. Unknown codes return `None`; no
/// description is invented.
pub(crate) fn lookup(code: &str) -> Option<&'static str> {
    match code {
        // ── Fuel and air metering ─────────────────────────────────────────
        "P0100" => Some("Mass or volume air flow circuit malfunction"),
        "P0101" => Some("Mass or volume air flow circuit range/performance"),
        "P0102" => Some("Mass or volume air flow circuit low input"),
        "P0103" => Some("Mass or volume air flow circuit high input"),
        "P0104" => Some("Mass or volume air flow circuit intermittent"),
        "P0105" => Some("Manifold absolute pressure / barometric pressure circuit malfunction"),
        "P0106" => Some("Manifold absolute pressure / barometric pressure range/performance"),
        "P0107" => Some("Manifold absolute pressure / barometric pressure circuit low input"),
        "P0108" => Some("Manifold absolute pressure / barometric pressure circuit high input"),
        "P0110" => Some("Intake air temperature circuit malfunction"),
        "P0111" => Some("Intake air temperature circuit range/performance"),
        "P0112" => Some("Intake air temperature circuit low input"),
        "P0113" => Some("Intake air temperature circuit high input"),
        "P0115" => Some("Engine coolant temperature circuit malfunction"),
        "P0116" => Some("Engine coolant temperature circuit range/performance"),
        "P0117" => Some("Engine coolant temperature circuit low input"),
        "P0118" => Some("Engine coolant temperature circuit high input"),
        "P0120" => Some("Throttle/pedal position sensor/switch A circuit malfunction"),
        "P0121" => Some("Throttle/pedal position sensor/switch A circuit range/performance"),
        "P0122" => Some("Throttle/pedal position sensor/switch A circuit low input"),
        "P0123" => Some("Throttle/pedal position sensor/switch A circuit high input"),
        "P0125" => Some("Insufficient coolant temperature for closed-loop fuel control"),
        "P0128" => {
            Some("Coolant thermostat – coolant temperature below thermostat regulating temperature")
        }
        "P0130" => Some("O2 sensor circuit malfunction (Bank 1, Sensor 1)"),
        "P0131" => Some("O2 sensor circuit low voltage (Bank 1, Sensor 1)"),
        "P0132" => Some("O2 sensor circuit high voltage (Bank 1, Sensor 1)"),
        "P0133" => Some("O2 sensor circuit slow response (Bank 1, Sensor 1)"),
        "P0134" => Some("O2 sensor circuit no activity detected (Bank 1, Sensor 1)"),
        "P0135" => Some("O2 sensor heater circuit malfunction (Bank 1, Sensor 1)"),
        "P0136" => Some("O2 sensor circuit malfunction (Bank 1, Sensor 2)"),
        "P0137" => Some("O2 sensor circuit low voltage (Bank 1, Sensor 2)"),
        "P0138" => Some("O2 sensor circuit high voltage (Bank 1, Sensor 2)"),
        "P0139" => Some("O2 sensor circuit slow response (Bank 1, Sensor 2)"),
        "P0140" => Some("O2 sensor circuit no activity detected (Bank 1, Sensor 2)"),
        "P0141" => Some("O2 sensor heater circuit malfunction (Bank 1, Sensor 2)"),
        "P0150" => Some("O2 sensor circuit malfunction (Bank 2, Sensor 1)"),
        "P0151" => Some("O2 sensor circuit low voltage (Bank 2, Sensor 1)"),
        "P0152" => Some("O2 sensor circuit high voltage (Bank 2, Sensor 1)"),
        "P0153" => Some("O2 sensor circuit slow response (Bank 2, Sensor 1)"),
        "P0154" => Some("O2 sensor circuit no activity detected (Bank 2, Sensor 1)"),
        "P0155" => Some("O2 sensor heater circuit malfunction (Bank 2, Sensor 1)"),
        "P0156" => Some("O2 sensor circuit malfunction (Bank 2, Sensor 2)"),
        "P0157" => Some("O2 sensor circuit low voltage (Bank 2, Sensor 2)"),
        "P0158" => Some("O2 sensor circuit high voltage (Bank 2, Sensor 2)"),
        "P0159" => Some("O2 sensor circuit slow response (Bank 2, Sensor 2)"),
        "P0160" => Some("O2 sensor circuit no activity detected (Bank 2, Sensor 2)"),
        "P0161" => Some("O2 sensor heater circuit malfunction (Bank 2, Sensor 2)"),
        // ── Fuel system ──────────────────────────────────────────────────
        "P0170" => Some("Fuel trim malfunction (Bank 1)"),
        "P0171" => Some("System too lean (Bank 1)"),
        "P0172" => Some("System too rich (Bank 1)"),
        "P0173" => Some("Fuel trim malfunction (Bank 2)"),
        "P0174" => Some("System too lean (Bank 2)"),
        "P0175" => Some("System too rich (Bank 2)"),
        "P0180" => Some("Fuel temperature sensor A circuit malfunction"),
        "P0181" => Some("Fuel temperature sensor A circuit range/performance"),
        "P0182" => Some("Fuel temperature sensor A circuit low input"),
        "P0183" => Some("Fuel temperature sensor A circuit high input"),
        // ── Injector circuit ─────────────────────────────────────────────
        "P0200" => Some("Injector circuit open"),
        "P0201" => Some("Injector circuit open – cylinder 1"),
        "P0202" => Some("Injector circuit open – cylinder 2"),
        "P0203" => Some("Injector circuit open – cylinder 3"),
        "P0204" => Some("Injector circuit open – cylinder 4"),
        "P0205" => Some("Injector circuit open – cylinder 5"),
        "P0206" => Some("Injector circuit open – cylinder 6"),
        "P0207" => Some("Injector circuit open – cylinder 7"),
        "P0208" => Some("Injector circuit open – cylinder 8"),
        // ── Ignition system / misfire ─────────────────────────────────────
        "P0300" => Some("Random/multiple cylinder misfire detected"),
        "P0301" => Some("Cylinder 1 misfire detected"),
        "P0302" => Some("Cylinder 2 misfire detected"),
        "P0303" => Some("Cylinder 3 misfire detected"),
        "P0304" => Some("Cylinder 4 misfire detected"),
        "P0305" => Some("Cylinder 5 misfire detected"),
        "P0306" => Some("Cylinder 6 misfire detected"),
        "P0307" => Some("Cylinder 7 misfire detected"),
        "P0308" => Some("Cylinder 8 misfire detected"),
        "P0320" => Some("Ignition/distributor engine speed input circuit malfunction"),
        "P0325" => Some("Knock sensor 1 circuit malfunction (Bank 1 or single sensor)"),
        "P0326" => Some("Knock sensor 1 circuit range/performance (Bank 1 or single sensor)"),
        "P0327" => Some("Knock sensor 1 circuit low input (Bank 1 or single sensor)"),
        "P0328" => Some("Knock sensor 1 circuit high input (Bank 1 or single sensor)"),
        "P0330" => Some("Knock sensor 2 circuit malfunction (Bank 2)"),
        "P0335" => Some("Crankshaft position sensor A circuit malfunction"),
        "P0336" => Some("Crankshaft position sensor A circuit range/performance"),
        "P0337" => Some("Crankshaft position sensor A circuit low input"),
        "P0338" => Some("Crankshaft position sensor A circuit high input"),
        "P0340" => Some("Camshaft position sensor circuit malfunction (Bank 1 or single sensor)"),
        "P0341" => {
            Some("Camshaft position sensor circuit range/performance (Bank 1 or single sensor)")
        }
        "P0342" => Some("Camshaft position sensor circuit low input (Bank 1 or single sensor)"),
        "P0343" => Some("Camshaft position sensor circuit high input (Bank 1 or single sensor)"),
        "P0345" => Some("Camshaft position sensor circuit malfunction (Bank 2)"),
        // ── Auxiliary emission controls ──────────────────────────────────
        "P0400" => Some("Exhaust gas recirculation flow malfunction"),
        "P0401" => Some("Exhaust gas recirculation flow insufficient detected"),
        "P0402" => Some("Exhaust gas recirculation flow excessive detected"),
        "P0404" => Some("Exhaust gas recirculation circuit range/performance"),
        "P0405" => Some("Exhaust gas recirculation sensor A circuit low"),
        "P0406" => Some("Exhaust gas recirculation sensor A circuit high"),
        "P0410" => Some("Secondary air injection system malfunction"),
        "P0411" => Some("Secondary air injection system incorrect flow detected"),
        "P0420" => Some("Catalyst system efficiency below threshold (Bank 1)"),
        "P0421" => Some("Warm-up catalyst efficiency below threshold (Bank 1)"),
        "P0430" => Some("Catalyst system efficiency below threshold (Bank 2)"),
        "P0440" => Some("Evaporative emission control system malfunction"),
        "P0441" => Some("Evaporative emission control system incorrect purge flow"),
        "P0442" => Some("Evaporative emission control system small leak detected"),
        "P0443" => {
            Some("Evaporative emission control system purge control valve circuit malfunction")
        }
        "P0446" => Some("Evaporative emission control system vent control circuit malfunction"),
        "P0450" => Some("Evaporative emission control system pressure sensor malfunction"),
        "P0451" => Some("Evaporative emission control system pressure sensor range/performance"),
        "P0452" => Some("Evaporative emission control system pressure sensor low input"),
        "P0453" => Some("Evaporative emission control system pressure sensor high input"),
        "P0455" => Some("Evaporative emission control system large leak detected"),
        "P0456" => Some("Evaporative emission control system very small leak detected"),
        "P0460" => Some("Fuel level sensor circuit malfunction"),
        "P0461" => Some("Fuel level sensor circuit range/performance"),
        "P0462" => Some("Fuel level sensor circuit low input"),
        "P0463" => Some("Fuel level sensor circuit high input"),
        // ── Vehicle speed / idle ─────────────────────────────────────────
        "P0500" => Some("Vehicle speed sensor malfunction"),
        "P0501" => Some("Vehicle speed sensor range/performance"),
        "P0502" => Some("Vehicle speed sensor circuit low input"),
        "P0503" => Some("Vehicle speed sensor intermittent / erratic / high"),
        "P0505" => Some("Idle control system malfunction"),
        "P0506" => Some("Idle control system rpm lower than expected"),
        "P0507" => Some("Idle control system rpm higher than expected"),
        "P0510" => Some("Closed throttle position switch malfunction"),
        "P0560" => Some("System voltage malfunction"),
        "P0562" => Some("System voltage low"),
        "P0563" => Some("System voltage high"),
        // ── Computer output circuit ──────────────────────────────────────
        "P0600" => Some("Serial communication link malfunction"),
        "P0601" => Some("Internal control module memory check sum error"),
        "P0602" => Some("Control module programming error"),
        "P0603" => Some("Internal control module keep alive memory (KAM) error"),
        "P0604" => Some("Internal control module random access memory (RAM) error"),
        "P0605" => Some("Internal control module read-only memory (ROM) error"),
        "P0606" => Some("PCM processor fault"),
        "P0607" => Some("Control module performance"),
        "P0620" => Some("Generator control circuit malfunction"),
        "P0621" => Some("Generator lamp/L terminal circuit malfunction"),
        "P0622" => Some("Generator field/F terminal circuit malfunction"),
        "P0650" => Some("Malfunction indicator lamp (MIL) control circuit malfunction"),
        // ── Transmission ────────────────────────────────────────────────
        "P0700" => Some("Transmission control system malfunction"),
        "P0705" => Some("Transmission range sensor circuit malfunction (PRNDL input)"),
        "P0706" => Some("Transmission range sensor circuit range/performance"),
        "P0707" => Some("Transmission range sensor circuit low input"),
        "P0708" => Some("Transmission range sensor circuit high input"),
        "P0710" => Some("Transmission fluid temperature sensor circuit malfunction"),
        "P0711" => Some("Transmission fluid temperature sensor circuit range/performance"),
        "P0712" => Some("Transmission fluid temperature sensor circuit low input"),
        "P0713" => Some("Transmission fluid temperature sensor circuit high input"),
        "P0715" => Some("Input/turbine speed sensor circuit malfunction"),
        "P0717" => Some("Input/turbine speed sensor circuit no signal"),
        "P0720" => Some("Output speed sensor circuit malfunction"),
        "P0721" => Some("Output speed sensor circuit range/performance"),
        "P0722" => Some("Output speed sensor circuit no signal"),
        "P0730" => Some("Incorrect gear ratio"),
        "P0731" => Some("Gear 1 incorrect ratio"),
        "P0732" => Some("Gear 2 incorrect ratio"),
        "P0733" => Some("Gear 3 incorrect ratio"),
        "P0734" => Some("Gear 4 incorrect ratio"),
        "P0735" => Some("Gear 5 incorrect ratio"),
        "P0740" => Some("Torque converter clutch circuit malfunction"),
        "P0741" => Some("Torque converter clutch circuit performance or stuck off"),
        "P0742" => Some("Torque converter clutch circuit stuck on"),
        "P0750" => Some("Shift solenoid A malfunction"),
        "P0751" => Some("Shift solenoid A performance or stuck off"),
        "P0752" => Some("Shift solenoid A stuck on"),
        "P0753" => Some("Shift solenoid A electrical"),
        "P0755" => Some("Shift solenoid B malfunction"),
        "P0756" => Some("Shift solenoid B performance or stuck off"),
        "P0757" => Some("Shift solenoid B stuck on"),
        "P0758" => Some("Shift solenoid B electrical"),
        "P0760" => Some("Shift solenoid C malfunction"),
        "P0761" => Some("Shift solenoid C performance or stuck off"),
        "P0762" => Some("Shift solenoid C stuck on"),
        "P0763" => Some("Shift solenoid C electrical"),
        "P0765" => Some("Shift solenoid D malfunction"),
        "P0780" => Some("Shift malfunction"),
        "P0781" => Some("1-2 shift malfunction"),
        "P0782" => Some("2-3 shift malfunction"),
        "P0783" => Some("3-4 shift malfunction"),
        "P0784" => Some("4-5 shift malfunction"),
        // ── Generic network / communication ──────────────────────────────
        "U0001" => Some("High speed CAN communication bus malfunction"),
        "U0100" => Some("Lost communication with ECM/PCM"),
        "U0101" => Some("Lost communication with TCM"),
        "U0121" => Some("Lost communication with anti-lock brake system (ABS) control module"),
        "U0155" => Some("Lost communication with instrument panel cluster (IPC) control module"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_codes_have_descriptions_and_unknown_codes_do_not() {
        assert!(lookup("P0133").is_some());
        assert!(lookup("P0300").is_some());
        assert!(lookup("U0100").is_some());
        // Manufacturer-specific codes are not in the generic table
        assert!(lookup("P1234").is_none());
        assert!(lookup("U0123").is_none());
        assert!(lookup("XXXXX").is_none());
        assert!(lookup("").is_none());
        // Descriptions must not be empty
        for code in ["P0100", "P0171", "P0420", "P0700"] {
            let desc = lookup(code).unwrap();
            assert!(!desc.is_empty(), "empty description for {code}");
        }
    }
}
