# Darbot Tuner Installation Guide

This document provides detailed instructions for installing and configuring Darbot Tuner, a comprehensive vehicle diagnostics and tuning platform that integrates multiple tools.

## 🚀 Quick Installation (Recommended)

### Option 1: Core Installation (Fastest)
Get started in under 5 minutes with core functionality:

```bash
# Download and install core functionality only
python install.py --core-only

# Start the web interface
python darbot_tuner.py --web
```

Open your browser to `http://localhost:5000` - you're ready to go!

### Option 2: Docker Installation (Easiest)
No dependencies to manage - everything included:

```bash
# Build and run with Docker
docker build -t darbot-tuner .
docker run -p 5000:5000 darbot-tuner

# Or use Docker Compose
docker-compose up
```

### Option 3: Full Installation
For advanced users who want all integrated tools:

```bash
# Full installation with all tools
python install.py

# Or install specific tools only
python install.py --tools "freediag,AndrOBD"
```

## 📦 Installation Options Comparison

| Method | Time | Requirements | Features |
|--------|------|-------------|----------|
| **Core Only** | ~2 minutes | Python 3.8+ | OBD-II diagnostics, Web interface, Basic MCP |
| **Docker** | ~5 minutes | Docker | All features, No dependency issues |
| **Full Install** | ~15 minutes | Python, Java, CMake, Git | All tools, Native performance |

## Prerequisites (for non-Docker installations)

### Minimum Requirements
- **Python 3.8+** - Required for running Darbot Tuner
- **Git** - For downloading the repository

### Optional Requirements (for full installation)
- **Java 8+** - Required for AndrOBD integration
- **CMake** - Required for building freediag
- **C++ Compiler** - Required for freediag compilation
  - Windows: Visual Studio Build Tools or MinGW
  - macOS: Xcode Command Line Tools
  - Linux: GCC (build-essential package)

The installer will check for missing prerequisites and guide you through installation.

## Advanced Installation Options

### Progressive Installation
Start with core features and add tools as needed:

```bash
# Start with core
python install.py --core-only

# Add specific tools later
python install.py --tools "freediag" --force
python install.py --tools "AndrOBD" --force
```

### Cross-Platform Installer Features

```bash
# See all options
python install.py --help

# Install without building (use placeholders)
python install.py --no-build

# Force reinstallation
python install.py --force

# Show Docker commands
python install.py --docker
```

## Legacy Installation (PowerShell)

For compatibility, the original PowerShell installation is still available:

```powershell
# Windows PowerShell (legacy method)
powershell -ExecutionPolicy Bypass -File install_all_tools.ps1
```

## Running the Application

### Web Interface (Recommended)
```bash
python darbot_tuner.py --web
```
Then open `http://localhost:5000` in your browser.

### Command Line Interface
```bash
# Scan for Bluetooth devices
python darbot_tuner.py --scan

# Connect to specific device
python darbot_tuner.py --connect --device "00:1D:A5:68:98:8B"

# Run specific tools
python darbot_tuner.py --freediag
python darbot_tuner.py --androbd
```

### WinUI Desktop App (Windows only)
```bash
dotnet run --project DarbotTuner.WinUI
```

## Troubleshooting

### Installation Issues

**Permission Errors:**
```bash
# Use user installation
pip install --user -r requirements.txt
python install.py --core-only
```

**Missing Prerequisites:**
The installer will detect missing tools and provide download links:
- Java: https://adoptopenjdk.net/
- CMake: https://cmake.org/download/
- Build Tools: Platform-specific instructions provided

**Tool Build Failures:**
```bash
# Skip building, use placeholders for testing
python install.py --no-build
```

### Runtime Issues

**Module Import Errors:**
```bash
# Reinstall dependencies
pip install -r requirements.txt
python install.py --core-only
```

**Tool Not Found:**
```bash
# Check if tools are properly installed
python darbot_tuner.py --web
# Navigate to the tool in the web interface to see status
```

**Bluetooth Connection Issues:**
```bash
# Install Bluetooth support (optional)
pip install pybluez

# On Linux, you may need:
sudo apt-get install libbluetooth-dev
```

## Docker Troubleshooting

### Container Issues
```bash
# View logs
docker logs [container-id]

# Run interactively for debugging
docker run -it darbot-tuner bash

# Rebuild without cache
docker build --no-cache -t darbot-tuner .
```

### Port Conflicts
```bash
# Use different port
docker run -p 8080:5000 darbot-tuner
# Then access via http://localhost:8080
```

## Verification

Test your installation:

```bash
# Quick functionality test
python test_darbot.py

# Verify web interface
python darbot_tuner.py --web
# Open http://localhost:5000 and check all tabs load
```

## Getting Help

1. **Check the logs** - Web interface shows detailed error messages
2. **Run diagnostics** - Use `python darbot_tuner.py --scan` to test connectivity
3. **Use core mode** - If tools fail, `python install.py --core-only` provides basic functionality
4. **Docker fallback** - When all else fails, Docker provides a clean environment

## Next Steps

After installation:
1. **Connect your OBD-II adapter** - Use the web interface to scan and connect
2. **Explore the tools** - Each tab in the web interface provides different capabilities
3. **Try LLM analysis** - Ask natural language questions about your vehicle data
4. **Customize settings** - Configure your preferred tools and connection methods

For advanced usage and development, see the main [README.md](README.md).
