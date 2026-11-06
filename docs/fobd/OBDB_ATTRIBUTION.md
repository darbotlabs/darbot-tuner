# Ford signal-definition provenance and attribution

The source-derived Ford signal catalog and captured-response examples in
`crates/fobd/src/lib.rs` are adapted from **OBDb/Ford-F-150**, by the
OBDb editors and contributors, under **Creative Commons Attribution-ShareAlike
4.0 International (CC BY-SA 4.0)**. Those adapted data and fixtures are distributed
under that same license. Original decoding/control implementation remains under
the repository license; this notice does not relicense unrelated project files.

- Source repository: https://github.com/OBDb/Ford-F-150
- Pinned source revision: `4882e5919395fbe5d9791d66e031d127e89796ce`
- Signal set: https://github.com/OBDb/Ford-F-150/blob/4882e5919395fbe5d9791d66e031d127e89796ce/signalsets/v3/default.json
- Source license: https://github.com/OBDb/Ford-F-150/blob/4882e5919395fbe5d9791d66e031d127e89796ce/LICENSE
- License terms: https://creativecommons.org/licenses/by-sa/4.0/legalcode
- Captures: https://github.com/OBDb/Ford-F-150/tree/4882e5919395fbe5d9791d66e031d127e89796ce/tests/test_cases/2017/commands

Changes made by Darbot: translated selected JSON definitions into typed Rust,
assigned stable `fobd.*` identities and canonical unit strings, retained original
source identities and fixture paths, added strict response ECU/service/DID/length
validation, retained unknown enums as unlabelled numeric values, and assigned
Darbot polling intervals. Polling intervals are scheduling policy, not measured
vehicle response rates. No original min/max metadata is used to clamp readings.

## Selected definitions

All data bytes are measured after positive service `62` and the two-byte DID.
All 16-bit data is big-endian. `u16` is unsigned; `i16` is signed two's-complement.

| DID | Request / accepted response | Decode | Original signal ID |
| --- | --- | --- | --- |
| `1E12` | `7E0 / 7E8` | u8 gear; named map 1 through 10 | `F150_GEAR` |
| `1E1C` | `7DF / 7E8 or 7E9` | i16 / 16 degrees Celsius | `F150_TOT` |
| `1E23` | `7E0 / 7E8` | u8 range: 10 manual, 46 drive, 50 neutral, 60 reverse, 70 park | `F150_GEAR_SHFT` |
| `1E16` | `7E0 / 7E8` | u16 / 4096; source labels this measured axle gear ratio | `F150_AXLE_GEAR_RATIO_MEAS` |
| `1E19` | `7E0 / 7E8` | u16 * 16 / 65535, commanded ratio | `F150_PCM_CMD_TRANS_GEAR_RATIO` |
| `1E1A` | `7E0 / 7E8` | i16 * 2 kPa, commanded pressure, not measured pressure | `F150_PCM_CMD_TRANS_MAIN_LINE_P` |
| `2813` | `726 / 72E` | u16 / 20 psi, front left | `F150_TP_FL` |
| `2814` | `726 / 72E` | u16 / 20 psi, front right | `F150_TP_FR` |
| `2815` | `726 / 72E` | u16 / 20 psi, rear right outer | `F150_TP_RRO` |
| `2816` | `726 / 72E` | u16 / 20 psi, rear left outer | `F150_TP_RLO` |
| `4028` | `726 / 72E` | u8 percent battery charge | `F150_BATT_SOC` |
| `4029` | `726 / 72E` | u8 - 40 degrees Celsius battery temperature | `F150_BATT_TEMP` |

## Evidence limits

The upstream fixture directory identifies **2017 Ford F-150**, but does not
identify the trim, engine, calibration, VIN or transmission for each sample.
The gear capture examples cover gears 1 through 6, despite the source enum also
defining 7 through 10. These are **capture-verified, not vehicle-validated**
definitions, not a claim that they work on the user's Raptor or every 10R80.

Transmission-temperature captures contain replies from both `7E8` and `7E9`.
One also contains an unrelated `59 02 FF` response. Decoding must retain the
actual responder, match service and DID, and never merge multiple modules into
one unlabelled value. ISO-TP framing/padding must be removed by the transport.

The source captures establish 11-bit diagnostic addresses. They do **not**
establish the physical BCM bus, gateway routing or MS-CAN switching procedure.
BCM definitions therefore declare `can11_bit_route_unverified`; module entries
are addressing expectations, not claims that modules have been discovered.

This catalog does not yet define converter slip, shaft speeds, shift duration,
drive mode, door/lighting/lock status, security access, As-Built configuration,
actuator control or firmware programming. It does not establish FORScan parity.
No command in this file writes vehicle state; the only request service is `22`
(ReadDataByIdentifier), and the decoder itself performs no I/O.

2026-11-03 recheck: the pinned catalog also includes engaged-gear DID `1E1F`,
but its available captures start in 2018, not 2017. Its applicability to this
Raptor was not inferred and it was not substituted for rejected DID `1E12`.
NRC `31` is now represented as `request_rejected` (request out of range for this
ECU/route/session), not a blanket statement that the vehicle has no gear data.
