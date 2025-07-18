# Darbot Tuner PyPI Package

This is the PyPI distribution of Darbot Tuner - a comprehensive automotive diagnostic platform with LLM integration.

## Quick Installation

### Core Installation (Recommended for first-time users)
```bash
pip install darbot-tuner
python -m darbot_tuner.install --core-only
darbot-tuner --web
```

### Full Installation with all tools
```bash
pip install darbot-tuner[full]
python -m darbot_tuner.install
darbot-tuner --web
```

### Docker Installation (Easiest)
```bash
docker run -p 5000:5000 darbotlabs/darbot-tuner
```

## Features

- **Unified Interface**: Combines multiple vehicle diagnostic tools
- **Bluetooth OBD-II**: Connect to your vehicle using Bluetooth adapters
- **LLM Integration**: Natural language analysis of vehicle data
- **Real-time Monitoring**: Live vehicle sensor data and performance
- **Cross-Platform**: Windows, macOS, Linux support
- **MCP Integration**: 5 specialized automotive diagnostic capabilities

## Usage

After installation, start the web interface:
```bash
darbot-tuner --web
```

Then open http://localhost:5000 in your browser.

## Command Line Options

```bash
darbot-tuner --help
darbot-tuner --scan                    # Scan for Bluetooth devices
darbot-tuner --connect --device ADDR  # Connect to specific device
darbot-tuner --freediag               # Run FreeDiag tool
darbot-tuner --androbd                # Run AndrOBD tool
```

## Documentation

For detailed installation and usage instructions, see:
- [Installation Guide](https://github.com/darbotlabs/darbot-tuner/blob/main/INSTALL.md)
- [Main Documentation](https://github.com/darbotlabs/darbot-tuner/blob/main/README.md)

## Requirements

- Python 3.8+
- Optional: Java (for AndrOBD integration)
- Optional: CMake and C++ compiler (for FreeDiag)

## License

MIT License - see LICENSE file for details.

## Support

- Issues: https://github.com/darbotlabs/darbot-tuner/issues
- Documentation: https://github.com/darbotlabs/darbot-tuner