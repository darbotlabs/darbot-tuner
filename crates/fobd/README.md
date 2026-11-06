# FOBD

Native Ford definitions and pure payload decoding for Darbot Tuner / OBD Bot.
This Cargo package consumes `darbot-vehicle-model` and owns no vehicle connection.
`obd-bot-core` supplies transport, schedules requests through its exclusive owner,
and publishes canonical observations keyed separately for each CAN responder.

The existing sourced Ford DID catalog and decoder tests moved here without
changing decoder scope. A package extraction does not add OBD-I, MS-CAN, module
programming, tuning or vehicle qualification. Unknown states remain unknown.

Definitions/capture examples retain CC-BY-SA-4.0 attribution to the pinned OBDb
source in `docs/fobd/OBDB_ATTRIBUTION.md` at repository root. Original Rust decoder
implementation remains under the repository license; catalog provenance is not
silently relicensed by this package manifest.
