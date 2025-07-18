#!/usr/bin/env python3
"""
Installation Verification Script for Darbot Tuner
=================================================

This script verifies that Darbot Tuner is properly installed and functioning.
Run this after installation to ensure everything is working correctly.
"""

import sys
import subprocess
import importlib
import os
from pathlib import Path

def check_python_version():
    """Check if Python version is supported."""
    print("🐍 Checking Python version...")
    version = sys.version_info
    if version.major == 3 and version.minor >= 8:
        print(f"  ✅ Python {version.major}.{version.minor}.{version.micro} - Supported")
        return True
    else:
        print(f"  ❌ Python {version.major}.{version.minor}.{version.micro} - Requires Python 3.8+")
        return False

def check_package_installed():
    """Check if darbot_tuner package is installed."""
    print("\n📦 Checking package installation...")
    try:
        import darbot_tuner
        print(f"  ✅ darbot_tuner package found")
        print(f"  📍 Location: {darbot_tuner.__file__}")
        return True
    except ImportError as e:
        print(f"  ❌ darbot_tuner package not found: {e}")
        return False

def check_dependencies():
    """Check if required dependencies are available."""
    print("\n🔧 Checking dependencies...")
    required_deps = ['flask', 'obd', 'requests']
    optional_deps = ['pybluez']
    
    success = True
    
    for dep in required_deps:
        try:
            importlib.import_module(dep)
            print(f"  ✅ {dep} - Available")
        except ImportError:
            print(f"  ❌ {dep} - Missing (required)")
            success = False
    
    for dep in optional_deps:
        try:
            importlib.import_module(dep)
            print(f"  ✅ {dep} - Available (optional)")
        except ImportError:
            print(f"  ⚠️  {dep} - Missing (optional)")
    
    return success

def check_cli_command():
    """Check if CLI command is available."""
    print("\n💻 Checking CLI command...")
    try:
        result = subprocess.run(['python', '-m', 'darbot_tuner', '--help'], 
                              capture_output=True, text=True, timeout=10)
        if result.returncode == 0:
            print("  ✅ CLI command works")
            return True
        else:
            print(f"  ❌ CLI command failed: {result.stderr}")
            return False
    except Exception as e:
        print(f"  ❌ CLI command error: {e}")
        return False

def check_web_server():
    """Check if web server can start."""
    print("\n🌐 Checking web server...")
    try:
        # Try to import and create the main class
        from darbot_tuner import DarbotTuner
        import darbot_tuner
        tuner = DarbotTuner()
        print("  ✅ DarbotTuner class instantiated")
        
        # Check if web files exist
        web_dir = Path(darbot_tuner.__file__).parent / 'web_app'
        if web_dir.exists():
            print(f"  ✅ Web app directory found: {web_dir}")
            
            index_file = web_dir / 'index.html'
            if index_file.exists():
                print("  ✅ Web app index.html found")
            else:
                print("  ⚠️  Web app index.html missing")
        else:
            print("  ❌ Web app directory missing")
            return False
            
        return True
    except Exception as e:
        print(f"  ❌ Web server check failed: {e}")
        return False

def check_tools_availability():
    """Check if external tools are available."""
    print("\n🔨 Checking external tools...")
    
    script_dir = Path.cwd()
    tools = {
        'freediag': script_dir / 'freediag' / 'scantool' / 'scantool_cli',
        'AndrOBD': script_dir / 'AndrOBD' / 'library' / 'build' / 'libs' / 'androbd-headless.jar',
        'CarHackingTools': script_dir / 'CarHackingTools' / 'MiscScipts',
        'awesome-canbus': script_dir / 'awesome-canbus' / 'README.md'
    }
    
    available_tools = 0
    for tool_name, tool_path in tools.items():
        if tool_path.exists():
            print(f"  ✅ {tool_name} - Available")
            available_tools += 1
        else:
            print(f"  ⚠️  {tool_name} - Not installed (run 'python install.py' for full installation)")
    
    print(f"  📊 {available_tools}/{len(tools)} external tools available")
    return available_tools > 0

def run_basic_functionality_test():
    """Run a basic functionality test."""
    print("\n🧪 Running basic functionality test...")
    try:
        from darbot_tuner import DarbotTuner
        tuner = DarbotTuner()
        
        # Test Bluetooth scan (should not fail even without Bluetooth)
        try:
            devices = tuner.scan_bluetooth()
            print(f"  ✅ Bluetooth scan completed ({len(devices)} devices found)")
        except Exception as e:
            print(f"  ⚠️  Bluetooth scan: {e}")
        
        # Test tool integration
        try:
            result = tuner.run_androbd("--help")
            print("  ✅ AndrOBD integration test passed")
        except Exception as e:
            print(f"  ⚠️  AndrOBD integration: {e}")
        
        return True
    except Exception as e:
        print(f"  ❌ Basic functionality test failed: {e}")
        return False

def main():
    """Run all verification checks."""
    print("🚀 Darbot Tuner Installation Verification")
    print("=" * 50)
    
    checks = [
        ("Python Version", check_python_version),
        ("Package Installation", check_package_installed),
        ("Dependencies", check_dependencies),
        ("CLI Command", check_cli_command),
        ("Web Server", check_web_server),
        ("External Tools", check_tools_availability),
        ("Basic Functionality", run_basic_functionality_test),
    ]
    
    passed = 0
    total = len(checks)
    
    for check_name, check_func in checks:
        try:
            if check_func():
                passed += 1
        except Exception as e:
            print(f"  ❌ {check_name} check failed with exception: {e}")
    
    print("\n" + "=" * 50)
    print(f"📊 VERIFICATION SUMMARY: {passed}/{total} checks passed")
    
    if passed == total:
        print("🎉 All checks passed! Darbot Tuner is ready to use.")
        print("\n🚀 Next steps:")
        print("  1. Run 'python darbot_tuner.py --web' to start the web interface")
        print("  2. Open http://localhost:5000 in your browser")
        print("  3. For full functionality, run 'python install.py' to install all tools")
        return 0
    elif passed >= total - 2:
        print("✅ Most checks passed! Basic functionality should work.")
        print("⚠️  Some optional features may not be available.")
        print("\n🔧 To fix issues:")
        print("  - Run 'python install.py --core-only' to reinstall core components")
        print("  - Run 'python install.py' for full installation")
        return 0
    else:
        print("❌ Multiple checks failed. Installation may have issues.")
        print("\n🔧 Troubleshooting:")
        print("  1. Ensure Python 3.8+ is installed")
        print("  2. Run 'pip install -r requirements.txt'")
        print("  3. Run 'python install.py --core-only'")
        print("  4. Check the installation guide: https://github.com/darbotlabs/darbot-tuner/blob/main/INSTALL.md")
        return 1

if __name__ == '__main__':
    sys.exit(main())