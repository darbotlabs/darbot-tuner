# Darbot Tuner Installer

Cross-platform installer for Darbot Tuner that works on Windows, macOS, and Linux.

## Usage

### Quick Start (Core Only)
```bash
python install.py --core-only
```
Installs basic functionality in ~2 minutes.

### Full Installation
```bash
python install.py
```
Installs all external tools (requires Java, CMake, etc.).

### Installation Options
```bash
python install.py --help                    # Show all options
python install.py --tools "freediag,AndrOBD" # Install specific tools
python install.py --no-build                # Skip building (placeholders only)
python install.py --force                   # Force reinstallation
python install.py --docker                  # Show Docker commands
```

### Docker Alternative
```bash
python install.py --docker
# Shows Docker commands for containerized installation
```

## What Gets Installed

### Core Installation (`--core-only`)
- Python package with all dependencies
- Web interface (http://localhost:5000)
- Basic OBD-II functionality
- Placeholder files for external tools
- **Time:** ~2 minutes
- **Requirements:** Python 3.8+

### Full Installation
- Everything in core installation
- External tool repositories:
  - **freediag** - Vehicle diagnostic communication
  - **AndrOBD** - OBD diagnostics Android app integration  
  - **CarHackingTools** - Vehicle security analysis tools
  - **awesome-canbus** - CAN bus documentation
- **Time:** ~15 minutes
- **Requirements:** Python 3.8+, Java, CMake, C++ compiler

## Troubleshooting

### Missing Prerequisites
The installer detects missing tools and provides installation links:
- **Java:** https://adoptopenjdk.net/
- **CMake:** https://cmake.org/download/
- **C++ Compiler:** Platform-specific build tools

### Permission Errors
```bash
pip install --user -r requirements.txt
python install.py --core-only
```

### Build Failures
```bash
python install.py --no-build
# Creates placeholders for testing
```

## Verification

After installation, verify everything works:
```bash
python verify_installation.py
```

## Legacy Support

The original PowerShell installer is still available:
```powershell
powershell -ExecutionPolicy Bypass -File install_all_tools.ps1
```