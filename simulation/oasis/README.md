# Darbot Tuner — OBD-BOT Oasis workshop

The shop blueprint includes two diagnostic bays, a dyno, a parallel-runtime lab, a vehicle showcase, a pit lane, a closed proving loop, a slalom, and a skidpad. Four stylized vehicle placements and five synthetic telemetry scenarios are defined.

## Files

- `darbot-tuner-shop.svg`: visual campus concept.
- `darbot-tuner-shop.blueprint.json`: placement and scenario design.
- `oasis-shop-blueprint.schema.json`: validates this portable authoring design.

## Current state

The blueprint passes JSON Schema validation. It has not been applied to a live Oasis world. The blueprint schema is not a substitute for the Oasis build API's own proposal format.

The live connector requires a world ID, an existing builder-agent ID, a fresh revision, saved terrain, shape-library information, and a fair piece budget. Those must be read from the user's actual world before generating a build proposal. Existing pieces and the protected campus must be preserved. Validation must precede atomic application, and a read after application must confirm the saved result.

Vehicle visuals are stylized parametric exhibits, not measured vehicle digital twins. All scenarios are explicitly synthetic; they do not assert access to real ECU data, running GPU inference, vehicle controls, or an external simulator. The runtime rack labels show the requested 8 GiB per-runtime design, not a measured hardware allocation.

## World binding sequence

1. Read the selected world's terrain, revision, and build plot.
2. List its saved agents and select an authorized builder.
3. Read the builder lesson for the platform's actual shapes and budget.
4. Translate and scale the additive design onto the verified plot.
5. Validate the exact platform proposal against the fresh world revision.
6. Apply it with an idempotent request identifier.
7. Read saved pieces and revision; report the receipt and world link.

No live world or build receipt is included because the required world identifiers have not yet been supplied or discovered.
