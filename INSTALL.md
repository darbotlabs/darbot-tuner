# Darbot Tuner Installation Guide

This document provides detailed instructions for installing and configuring darbot-tuner.

## Prerequisites

Before installing darbot-tuner, ensure you have the following prerequisites:

1. **Python 3.8+**
   - Required for running the darbot-tuner package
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
   python -m pip install requests flask obd
   ```

4. Install darbot-tuner package:
   ```powershell
   python setup.py install
   ```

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

### Testing the Installation

Run the validation script to check if all components are correctly installed:

```powershell
powershell -ExecutionPolicy Bypass -File test_installation.ps1
```

This script will check for:
- Python dependencies
- darbot-tuner package
- Repository directories
- Binary files
- Prerequisites for each tool

## Contact

If you encounter any issues that aren't covered in this guide, please create an issue on our GitHub repository.
