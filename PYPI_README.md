# Darbot Tuner

This Python package is the preserved Darbot Tuner 0.4.0 migration baseline.
The target OBD Bot application is implemented in Rust/Tauri and is not installed
by pip. See the repository's native specification and per-application burn-down.

The Python baseline provides passive OBD-II telemetry, explicitly confirmed manual
diagnostics, a schema-driven dashboard, external-tool launchers, and a `fobd`
diagnostic facade. These are not native Rust capability claims.

```bash
python -m pip install darbot-tuner
darbot-tuner --scan
darbot-tuner --web --host 127.0.0.1 --port 5000
```

Current scope:

- Generic SAE J1979 powertrain telemetry, DTC reads and confirmed generic DTC clearing.
- Real serial/Bluetooth adapter discovery with OBDLink preferred.
- Live port/protocol/connection reporting.
- Native `fobd` capability and topology status, plus explicit generic DTC-clear operations.
- Manual CAN transmission and Holley RFCOMM exchange with per-operation confirmation; external tool launchers report actual installed dependencies.
- Enhanced actuator/configuration/security/flashing providers are not yet implemented; they are not permanently retired by policy.
- No bundled MCP protocol server; packaged MCP files are local HTTP capability manifests.

Python 3.10+ is required. See the repository README and `docs/fobd/FEATURE_PARITY.md` for the current feature matrix.
