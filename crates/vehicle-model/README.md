# Darbot vehicle model

Transport-independent Rust contracts shared by OBD Bot and `fobd`. Definitions,
timestamped observations, quality, decoded states and provenance have one owner.
This package does not depend on Tauri, Python, serial ports, SQLite or JavaScript.

`observation_pointer` produces RFC 6901 paths into the schema-2 snapshot. Signal
IDs remain intact, including dots and responder slashes:

`fobd.transmission.fluid_temperature/7E8` binds to
`/observations/fobd.transmission.fluid_temperature~17E8`.

`signal_cards` exposes definition-only cards. `compose_cards` builds ordered
decks with user-selected vehicle-view and drive-mode labels. Those labels are
presentation context, not detected vehicle identity, supported modes or module
qualification. Decks contain no telemetry, VIN, connection state or executable
agent instructions. The native endpoints are `GET /api/v1/cards` and
`POST /api/v1/cards/compose` with `signal_ids` and optional `context`.

Widgets and agents may share these bindings; consuming a card does not authorize
acquisition or a vehicle operation. Unknown IDs and duplicate selections fail
explicitly instead of creating inferred bindings.
