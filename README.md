# Darbot Tuner

Darbot Tuner is a comprehensive platform designed to extend the capabilities of OBD-II diagnostic systems by integrating multiple powerful tools into a single, unified interface with Large Language Model (LLM) integration. It provides full functionality covering the majority of OBD-II diagnostic capabilities as an MCP tool within this connector.

## Features

- **Unified Interface**: Combines multiple vehicle diagnostic tools into a single platform
- **Bluetooth OBD-II**: Connect to your vehicle using Bluetooth OBD-II adapters
- **LLM Integration**: Use natural language to analyze vehicle data and get meaningful insights
- **Real-time Data**: Monitor vehicle sensors and performance in real-time
- **Advanced Diagnostics**: Access specialized tools for deep vehicle analysis
- **Cross-Platform**: Available as both a web app and a desktop application

## Installation

### 🚀 Quick Start (2 minutes)
```bash
# Core installation - fastest way to get started
python install.py --core-only
python darbot_tuner.py --web
```
Open `http://localhost:5000` - you're ready to go!

### 🐳 Docker Installation (5 minutes)
```bash
# No dependencies to manage - everything included
docker build -t darbot-tuner .
docker run -p 5000:5000 darbot-tuner

# Or use Docker Compose
docker-compose up
```

### 📦 PyPI Installation 
```bash
# Install from PyPI (when published)
pip install darbot-tuner
darbot-install --core-only
darbot-tuner --web
```

### 🔧 Full Installation (15 minutes)
For advanced users who want all integrated tools:
```bash
# Full installation with all external tools
python install.py
```

See [INSTALL.md](INSTALL.md) for detailed installation instructions and troubleshooting.

### ✅ Verify Installation
```bash
python verify_installation.py
```
This script checks that everything is properly installed and working.

## Usage

### Web App

1. Start the web server:
   ```python
   tuner = DarbotTuner()
   tuner.serve_web_app()
   ```
2. Open your browser to `http://localhost:5000`.
3. Use the web app's navigation menu to access all integrated tools:
   - **Dashboard**: Real-time vehicle monitoring with gauges and statistics
   - **AndrOBD**: Interface with the AndrOBD tool for advanced diagnostics
   - **FreeDiag**: Access the FreeDiag scanning tool for detailed vehicle communication
   - **Car Hacking**: Tools from the CarHackingTools repository
   - **LLM Analysis**: Natural language analysis of vehicle data using LLM integration

### Building the Web App

Run the build script to refresh the reference data:

```sh
python scripts/build_web_app.py
```

The **Build Web App** workflow executes this command on every push and uploads the result as an artifact.

### WinUI Desktop App

The `DarbotTuner.WinUI` directory contains a WinUI 3 application targeting .NET 9.
To run the desktop app:
```sh
dotnet run --project DarbotTuner.WinUI
```
To package as an MSIX installer:
```sh
dotnet publish -c Release -p:PublishProfile=DefaultAppx -o publish DarbotTuner.WinUI
```

## Integrated Tools

Darbot Tuner integrates several third‑party projects for extended functionality:

* **[awesome-canbus](https://github.com/iDoka/awesome-canbus)**: Comprehensive CAN bus information and resources
* **[freediag](https://github.com/fenugrec/freediag)**: Vehicle diagnostic communication tool
* **[CarHackingTools](https://github.com/jgamblin/CarHackingTools)**: Collection of tools for vehicle security analysis
* **[AndrOBD](https://github.com/fr3ts0n/AndrOBD)**: OBD diagnostics Android application integrated into Darbot Tuner
* **Holley Sniper Bluetooth support**: Connect to and control Holley Sniper EFI systems

Each project includes a `darbot` folder with a PowerShell script for setup. Run `install_all_tools.ps1` to execute all scripts or specify a subset via the `-Tools` parameter.

## Connectivity Options

### OBD-II Connection

Connect to your vehicle's OBD-II port using:

1. **Bluetooth adapters**:
   - ELM327 Bluetooth adapters (widely available)
   - Other OBD-II Bluetooth devices

2. **USB/Serial adapters**:
   - ELM327 USB adapters
   - Direct serial connections

### LLM Integration as MCP

Darbot Tuner extends vehicle diagnostics capabilities with LLM integration:

- Ask natural language questions about your vehicle's performance
- Get intelligent analysis of sensor data
- Identify potential issues through pattern recognition
- Receive suggestions for maintenance or performance improvement

## Style Guide

See [STYLE_GUIDE.md](STYLE_GUIDE.md) for the Retro Cyber Modern Fluent guidelines used throughout this project. The style guide explains how to keep documentation and comments concise and consistent.

## License

This project is licensed under the MIT License. See the LICENSE file for more details.