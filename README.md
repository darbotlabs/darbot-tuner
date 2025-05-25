# Darbot Tuner

Darbot Tuner is a tool designed to extend the capabilities of Bluetooth OBD-II readers to Large Language Models (LLMs). It provides full functionality covering the majority of Bluetooth OBD-II functionality as an MCP tool within this connector.

## Installation

To install Darbot Tuner and all its dependencies, follow these steps:

1. Clone the repository:
   ```sh
   git clone https://github.com/darbotlabs/darbot-tuner.git
   cd darbot-tuner
   ```

2. Install prerequisites:
   - Python 3.8 or higher
   - Java Runtime Environment (JRE) for AndrOBD
   - CMake for freediag
   - Git with Git Bash for CarHackingTools

3. Use the installation script to set up all components:
   ```powershell
   powershell -ExecutionPolicy Bypass -File install_all_tools.ps1
   ```
     This script will:
   - Clone all required repositories (AndrOBD, freediag, CarHackingTools, awesome-canbus)
   - Install Python dependencies
   - Install the darbot-tuner package

4. Verify installation:
   ```powershell
   powershell -ExecutionPolicy Bypass -File test_installation.ps1
   ```

For detailed installation instructions and troubleshooting tips, see [INSTALL.md](INSTALL.md).

## Usage

### Python

1. Import the `DarbotTuner` class in your Python script:
   ```python
   from darbot_tuner import DarbotTuner
   ```
2. Create an instance and connect:
   ```python
   tuner = DarbotTuner()
   tuner.connect()
   ```
3. Read data:
   ```python
   data = tuner.read_data()
   print(data)
   ```
4. Send commands:
   ```python
   tuner.send_command('YOUR_COMMAND_HERE')
   ```
5. Connect to a Holley Sniper EFI unit:
   ```python
   tuner.connect_sniper('00:11:22:33:44:55')
   ```

### Web App

1. Start the web server:
   ```python
   tuner = DarbotTuner()
   tuner.serve_web_app()
   ```
2. Open your browser to `http://localhost:5000`.
3. Use the web app to input OBD-II commands and run built-in actions such as `car_info`, `obd_info`, `freediag`, and `androbd`.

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

### WinUI Desktop App

A minimal WinUI 3 application is located in the `DarbotTuner.WinUI` folder.

1. Restore and build the project:
   ```
   dotnet restore DarbotTuner.WinUI/DarbotTuner.WinUI.csproj
   dotnet build DarbotTuner.WinUI/DarbotTuner.WinUI.csproj
   ```

2. Run the app:
   ```
   dotnet run --project DarbotTuner.WinUI/DarbotTuner.WinUI.csproj
   ```

3. Package the app:
   ```
   dotnet publish DarbotTuner.WinUI/DarbotTuner.WinUI.csproj -c Release -r win10-x64
   ```

The UI can launch the Python backend or communicate with it via HTTP on `http://localhost:8000`.

### Automated Unit Testing

To run the automated unit tests:
```sh
pip install -r requirements.txt
python -m unittest discover tests
```

## Additional Tools

Darbot Tuner can integrate several third‑party projects for extended functionality. Each project includes a `darbot` folder with a PowerShell script for setup. Run `install_all_tools.ps1` to execute all scripts or specify a subset via the `-Tools` parameter.

Integrated projects:

* [awesome-canbus](https://github.com/iDoka/awesome-canbus)
* [freediag](https://github.com/fenugrec/freediag)
* [CarHackingTools](https://github.com/jgamblin/CarHackingTools)
* [AndrOBD](https://github.com/fr3ts0n/AndrOBD)
* Holley Sniper Bluetooth support

## Style Guide

See [STYLE_GUIDE.md](STYLE_GUIDE.md) for the Retro Cyber Modern Fluent guidelines used throughout this project. The style guide explains how to keep documentation and comments concise and consistent.

## License

This project is licensed under the MIT License. See the LICENSE file for more details.
