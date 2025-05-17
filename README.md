# Darbot Tuner

Darbot Tuner is a tool designed to extend the capabilities of Bluetooth OBD-II readers to Large Language Models (LLMs). It provides full functionality covering the majority of Bluetooth OBD-II functionality as an MCP tool within this connector.

## Installation

To install Darbot Tuner, follow these steps:

1. Clone the repository:
   ```
   git clone https://github.com/darbotlabs/darbot-tuner.git
   cd darbot-tuner
   ```

2. Install the required libraries (only `requests` is needed for testing):
   ```
   pip install -r requirements.txt
   ```

3. Install the package:
   ```
   python setup.py install
   ```

## Usage

To use Darbot Tuner, follow these steps:

### Python

1. Import the `DarbotTuner` class in your Python script:
   ```python
   from darbot_tuner import DarbotTuner
   ```

2. Create an instance of the `DarbotTuner` class and connect to the OBD-II device:
   ```python
   tuner = DarbotTuner()
   tuner.connect()
   ```

3. Read data from the OBD-II device:
   ```python
   data = tuner.read_data()
   print(data)
   ```

4. Send commands to the OBD-II device:
   ```python
   tuner.send_command('YOUR_COMMAND_HERE')
   ```


### Web App

1. Start the web server:
   ```python
   tuner = DarbotTuner()
   tuner.serve_web_app()
   ```

2. Open your web browser and navigate to `http://localhost:5000`.

3. Use the web app to input OBD-II commands and run built-in actions such as `car_info`, `obd_info`, `freediag` and `androbd`.

4. The server also exposes helper routes:
   - `/car_info` – show vehicle details.
   - `/obd_info` – list supported OBD-II PIDs.
   - `/freediag` – run a freediag scan.
   - `/androbd` – launch the AndrOBD interface.

### WinUI Desktop App

The `DarbotTuner.WinUI` directory contains a WinUI 3 application targeting .NET 9.
To run the desktop app, execute:

```bash
dotnet run --project DarbotTuner.WinUI
```

To package the application as an MSIX installer, use:

```bash
dotnet publish -c Release -p:PublishProfile=DefaultAppx -o publish DarbotTuner.WinUI
```

The generated package can be found in the `publish` folder.

### Automated Unit Testing

To run the automated unit tests, follow these steps:

1. Ensure you have installed the required libraries:
   ```
   pip install -r requirements.txt
   ```

2. Run the tests using the following command:
   ```
   python -m unittest discover tests
   ```

The tests are located in the `tests/test_darbot_tuner.py` file.

## Additional Tools

Darbot Tuner can integrate several third‑party projects for extended
functionality. Each project includes a `darbot` folder with a PowerShell
script for setup. Run `install_all_tools.ps1` to execute all scripts or
specify a subset via the `-Tools` parameter.

Integrated projects:

* [awesome-canbus](https://github.com/iDoka/awesome-canbus)
* [freediag](https://github.com/fenugrec/freediag)
* [CarHackingTools](https://github.com/jgamblin/CarHackingTools)
* [AndrOBD](https://github.com/fr3ts0n/AndrOBD)

### Tool Dependencies

Each tool has a `darbot` folder containing a setup script and, where
applicable, a `requirements.txt` or `DEPENDENCIES.txt` file listing
its prerequisites.

* **awesome-canbus** – no additional dependencies.
* **freediag** – requires CMake, Make and a C compiler such as GCC or
  MinGW (see `DEPENDENCIES.txt`).
* **CarHackingTools** – Python packages listed in
  `darbot/requirements.txt`.
* **AndrOBD** – Java JDK 11+ and Android SDK to build the Android APK
  (see `DEPENDENCIES.txt`).

### MCP Capabilities

Darbot Tuner exposes these utilities as [MCP](https://github.com/darbotlabs/mcp) capabilities.  
The capability manifest is provided in `mcp.json`.

| Capability ID | Category | Description |
|---------------|----------|-------------|
| `darbot.car_info` | CarHackingTools | Retrieve vehicle information |
| `darbot.obd_info` | CarHackingTools | Get supported OBD‑II PIDs |
| `darbot.freediag_scan` | freediag | Run freediag scanning tool |
| `darbot.androbd` | AndrOBD | Invoke AndrOBD diagnostics |
| `darbot.can_reference` | awesome-canbus | Browse CAN bus reference docs |

## Contributing

We welcome contributions to Darbot Tuner! To contribute, follow these steps:

1. Fork the repository.
2. Create a new branch for your feature or bugfix.
3. Make your changes and commit them with a clear message.
4. Push your changes to your forked repository.
5. Create a pull request to the main repository.

Please ensure that your code follows the project's coding standards and includes appropriate tests.

## Style Guide

codex/add-style-guide-md-and-update-readme-md
See [STYLE_GUIDE.md](STYLE_GUIDE.md) for the Retro Cyber Modern Fluent guidelines used throughout this project. The style guide explains how to keep documentation and comments concise and consistent.
=======
For UI and documentation guidelines, see the [STYLE_GUIDE.md](STYLE_GUIDE.md) document.


## License

This project is licensed under the MIT License. See the LICENSE file for more details.
