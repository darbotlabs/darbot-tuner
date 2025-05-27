# Darbot Tuner Installation Guide

This document provides detailed instructions for installing and configuring Darbot Tuner, a comprehensive vehicle diagnostics and tuning platform that integrates multiple tools.

## Prerequisites

Before installing Darbot Tuner, ensure you have the following prerequisites:

1. **Python 3.8+**
   - Required for running the Darbot Tuner package
   - Download from [python.org](https://www.python.org/downloads/)

2. **Java Runtime Environment (JRE) or JDK**
   - Required for AndrOBD
   - Download from [Oracle Java](https://www.oracle.com/java/technologies/javase-jre8-downloads.html) or use OpenJDK

3. **CMake**
   - Required for building the freediag tool
   - Download from [cmake.org](https://cmake.org/download/)

4. **Git with Git Bash**
   - Required for cloning repositories and running bash scripts in CarHackingTools
   - Download from [git-scm.com](https://git-scm.com/downloads)

5. **Visual Studio or Build Tools**
   - Required for compiling C/C++ code for freediag
   - Download Build Tools from [Visual Studio Downloads](https://visualstudio.microsoft.com/downloads/)

6. **Bluetooth Support**
   - Optional: For Bluetooth OBD-II and Holley Sniper connectivity
   - Required packages: PyBluez (`pip install pybluez`)
   - On Windows, you may need to install additional drivers for your Bluetooth adapter

## Installation Steps

### Automatic Installation

Run the installation script:

```powershell
powershell -ExecutionPolicy Bypass -File install_all_tools.ps1
```

### Manual Installation

If the automatic installation fails, follow these steps:

1. Clone the required repositories:
   ```powershell
   git clone https://github.com/iDoka/awesome-canbus awesome-canbus
   git clone https://github.com/fenugrec/freediag freediag
   git clone https://github.com/jgamblin/CarHackingTools CarHackingTools
   git clone https://github.com/fr3ts0n/AndrOBD AndrOBD
   ```

2. Build freediag:
   ```powershell
   cd freediag
   mkdir build && cd build
   cmake ..
   cmake --build .
   ```

3. Install Python dependencies:
   ```powershell
   python -m pip install -r requirements.txt
   ```

4. Install optional Bluetooth support:
   ```powershell
   python -m pip install pybluez
   ```

5. Install Darbot Tuner package:
   ```powershell
   python setup.py install
   ```

## Running the Application

### Web Interface

1. Start the web server:
   ```python
   from darbot_tuner import DarbotTuner
   tuner = DarbotTuner()
   tuner.serve_web_app()
   ```
   
2. Open your browser to `http://localhost:5000`

3. Use the web app's navigation menu to access all integrated tools:
   - Dashboard: Shows real-time vehicle data
   - AndrOBD: Interface with the AndrOBD tool
   - FreeDiag: Access the FreeDiag scanning tool
   - Car Hacking: Tools from the CarHackingTools repository
   - LLM Analysis: Natural language analysis of vehicle data

### WinUI Desktop App

1. Build the WinUI app:
   ```powershell
   dotnet build DarbotTuner.WinUI
   ```

2. Run the WinUI app:
   ```powershell
   dotnet run --project DarbotTuner.WinUI
   ```

## Connecting to OBD-II Devices

### Bluetooth OBD-II Adapters

1. In the web app, navigate to the Dashboard
2. Click "Scan for Devices" to find Bluetooth OBD-II adapters
3. Select your device from the dropdown list
4. Click "Connect"

### USB/Serial OBD-II Adapters

1. Plug in your OBD-II adapter
2. Go to Settings > Connection
3. Enter the COM port (or leave as "Auto" to auto-detect)
4. Click "Connect" on the Dashboard

## Using the LLM Analysis Feature

The LLM Analysis feature allows you to ask natural language questions about your vehicle's data:

1. Make sure you're connected to your OBD-II device
2. Go to the LLM Analysis tab
3. Type a question like "How is my engine performing?" or "What's my fuel efficiency?"
4. The system will analyze your vehicle data and provide insights

## Troubleshooting

### Common Issues

1. **Missing Python dependencies**
   - Ensure you've installed all required packages: `python -m pip install -r requirements.txt`

2. **freediag build errors**
   - On Windows, ensure you have Visual Studio Build Tools installed
   - Check for compatibility issues with your C/C++ compiler

3. **Java not found**
   - Ensure Java is installed and added to your system PATH

4. **AndrOBD JAR not found**
   - For testing purposes, you can create an empty file: `mkdir -p AndrOBD/build && echo "placeholder" > AndrOBD/build/androbd.jar`

5. **Git Bash not found**
   - Add Git's bin directory to your PATH: `$env:PATH += ";C:\Program Files\Git\bin"`

6. **Bluetooth connectivity issues**
   - Ensure your Bluetooth adapter is enabled and functioning correctly
   - Some OBD-II adapters require pairing in the system Bluetooth settings before use
   - Try reinstalling PyBluez or updating your Bluetooth drivers

### Testing the Installation

Run the validation script to check if all components are correctly installed:

```powershell
powershell -ExecutionPolicy Bypass -File test_installation.ps1
```

This script will check for:
- Python dependencies
- Darbot Tuner package
- Repository directories
- Binary files
- Prerequisites for each tool

## Contact

If you encounter any issues that aren't covered in this guide, please create an issue on our GitHub repository.
