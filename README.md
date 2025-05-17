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

3. Use the web app to input OBD-II commands and view the results.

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

### Installer Workflow

1. `install_all_tools.ps1` verifies Git is available and clones any missing
   repositories (or re-clones them when `-Force` is supplied). Existing `darbot`
   folders are backed up before cloning.
2. For each tool, dependencies defined in `requirements.txt` or
   `DEPENDENCIES.txt` are installed if the files are present.
3. The tool's `darbot/setup.ps1` script is executed with error handling to build
   binaries or perform additional configuration.
4. After all tools run, the script installs root Python requirements and calls
   `setup.py install` to register the package.

## Contributing

We welcome contributions to Darbot Tuner! To contribute, follow these steps:

1. Fork the repository.
2. Create a new branch for your feature or bugfix.
3. Make your changes and commit them with a clear message.
4. Push your changes to your forked repository.
5. Create a pull request to the main repository.

Please ensure that your code follows the project's coding standards and includes appropriate tests.

## License

This project is licensed under the MIT License. See the LICENSE file for more details.
