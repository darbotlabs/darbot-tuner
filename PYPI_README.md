# Darbot Tuner

Darbot Tuner 0.4.0 provides local, read-only OBD-II telemetry through one shared `python-obd` connection, a schema-driven web dashboard, and a native `fobd` Ford diagnostics foundation.

```bash
python -m pip install darbot-tuner
darbot-tuner --scan
darbot-tuner --web --host 127.0.0.1 --port 5000
```

Current scope:

- Generic SAE J1979 powertrain telemetry and DTC reads.
- Real serial/Bluetooth adapter discovery with OBDLink preferred.
- Live port/protocol/connection reporting.
- Read-only native `fobd` capability and topology status.
- No actuator writes, module configuration, security access, or firmware flashing.
- No bundled MCP protocol server; packaged MCP files are local HTTP capability manifests.

Python 3.10+ is required. See the repository README and `docs/fobd/FEATURE_PARITY.md` for the current feature matrix.
