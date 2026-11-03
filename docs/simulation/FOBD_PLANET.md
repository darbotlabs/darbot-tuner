# FOBD — Darbot Test Planet

FOBD is the requested new Darbot Test Planet for Darbot Tuner, the obd-bot platform. It starts at the user-designated Reasoning Ranch in Montana, with a fun open-build campus that grows to support automotive diagnostics, synthetic vehicle experiments, and participants joining when ready.

## Verified state

The world is **unprovisioned**. Both `oasis_planet_read` and `oasis_agents_list` returned `unknown_world` for the user-provided slug `fobd`. The enabled Oasis connector exposes reads, agent lessons, build validation/application, conversations, and activity operations, but no world-create, world-list, agent-create, or bootstrap operation. No world, agent, allocation, recording session, or build receipt has been created.

The world manifest is an actionable requested-state contract, not an API response. After the service creates the world, its real identity, revision, and receipt must replace the pending fields. The workshop blueprint then needs translation into the actual shape library, terrain, plot, and fair piece budget before validation and atomic application.

## Real time and real-world conditions

- Simulation time advances at exactly 1× elapsed time. Fast-forward, compressed replay, and rapid catch-up execution are disabled.
- A monotonic duration clock prevents wall-clock adjustments from changing simulation speed. Events keep UTC timestamps; wall-clock skew is observable.
- Outages produce gap events. Missing observations are never silently invented.
- The ranch name and Montana region are user supplied. Exact coordinates and elevation are unknown; the manifest does not invent them.
- Real weather and solar-time lighting require verified georeferencing and a configured observation provider. Until then weather remains unavailable with explicit provenance.
- Synthetic track telemetry remains separately labeled as synthetic. It does not become a real ranch observation merely because the world is configured for realistic environmental conditions.

`simulation/oasis-world/world_clock.py` is a tested local reference for the 1× clock policy. It is not an installed Oasis service or scheduler.

## Open building and surface expansion

The requested experience is free open surface expansion and open-build Darbots. Actual access, surface quota, builder identity, and piece budget remain unverified. No price, unlimited quota, or public write permission is asserted. Preserve existing structures and protected areas; require revision checks, validation, and idempotent receipts for each live build.

The campus includes a workshop/dyno, OBD I/II bay, parallel-runtime lab, showcase, pit lane, proving loop, slalom, and skidpad. The visuals are stylized and unmeasured. The two 8 GiB runtime labels are requested per-runtime limits, not allocated VRAM.

## Participants join when ready

The participant contract records capability and readiness declarations. It does not itself enroll or wake a vehicle. Initially there are no vehicle participants, cellular wake, remote enrollment, or real vehicle controls. A later user-directed enrollment flow can introduce verified identities and read-only sources while preserving source provenance and actual compatibility.

Vehicles, automotive agents, and open-build Darbots can declare readiness using the companion schema. Declaring readiness does not create a network connection, service subscription, token, real actuator authority, or background automation.

## Provisioning handoff

1. Use a supported Oasis UI or world-create API to create a **new** world named **Darbot Test Planet**, slug **fobd**.
2. Read its identity, fresh revision, saved terrain, plot, and agents. Save the real creation receipt.
3. Confirm the service's actual open-build and surface-expansion capabilities.
4. Bind the ranch georeference and observation provider without fabricating source data.
5. Read the selected builder's lesson, adapt the authored shop layout to its allowed shapes and budget, then validate and apply.
6. Read the saved build and revision before reporting it as live.
7. Begin local 1× telemetry only after the corresponding source or simulator is actually running. Preserve gaps, failures, and origins.

No unsupported invoke, guessed endpoint, or invented default world identifier is used by this pack.

## Validation

Run `python -m unittest discover -s simulation/oasis-world -p test_*.py` with `jsonschema` installed. Tests cover world/participant contracts, rejection of fast-forward and accidental real-vehicle activation, receipt requirements, georeferencing integrity, and monotonic 1× clock behavior.
