#!/usr/bin/env python3
"""
Comprehensive Validation Report for Darbot Tuner
Phase 1: Individual Tool Validation
Phase 2: Darbot Tuner Unified Tool Validation
"""

import os
import sys
import subprocess
import json
import time
from pathlib import Path

# Add the project to the path so we can import darbot_tuner
project_root = Path(__file__).parent
sys.path.insert(0, str(project_root))

# Import test stubs first
from tests.stubs import bluetooth as bluetooth_stub
from tests.stubs import obd as obd_stub
sys.modules['bluetooth'] = bluetooth_stub
sys.modules['obd'] = obd_stub

from darbot_tuner import DarbotTuner

class ValidationReport:
    def __init__(self):
        self.results = {
            "phase1": {
                "freediag": {},
                "androbd": {},
                "carhackingtools": {}
            },
            "phase2": {
                "unified_interface": {},
                "data_logging": {},
                "tuning_functionality": {},
                "monitoring": {},
                "llm_integration": {},
                "web_interface": {},
                "end_to_end": {}
            },
            "summary": {},
            "recommendations": []
        }
        
    def log_result(self, phase, tool, test, status, details="", error=""):
        """Log test results"""
        self.results[phase][tool][test] = {
            "status": status,
            "details": details,
            "error": error,
            "timestamp": time.time()
        }
        print(f"[{status.upper()}] {phase}/{tool}/{test}: {details}")
        if error:
            print(f"         Error: {error}")
    
    def run_phase1_freediag(self):
        """Phase 1: Validate freediag tool"""
        tool = "freediag"
        
        # Check README exists
        readme_path = project_root / "freediag" / "README.md"
        if readme_path.exists():
            self.log_result("phase1", tool, "readme_exists", "PASS", "README.md found")
        else:
            self.log_result("phase1", tool, "readme_exists", "FAIL", "README.md not found")
            
        # Check if build completed
        freediag_binary = project_root / "freediag" / "build" / "scantool" / "freediag"
        if freediag_binary.exists():
            self.log_result("phase1", tool, "build_successful", "PASS", "freediag binary found")
        else:
            self.log_result("phase1", tool, "build_successful", "FAIL", "freediag binary not found")
            
        # Test functionality
        if freediag_binary.exists():
            try:
                result = subprocess.run([str(freediag_binary), "--help"], 
                                      capture_output=True, text=True, timeout=10)
                output = result.stdout + result.stderr
                if result.returncode == 1 and "FreeDiag ScanTool" in output:
                    self.log_result("phase1", tool, "functionality_test", "PASS", 
                                  "Help command works correctly")
                else:
                    self.log_result("phase1", tool, "functionality_test", "FAIL", 
                                  f"Unexpected output: {output[:200]}...")
            except Exception as e:
                self.log_result("phase1", tool, "functionality_test", "FAIL", 
                              "Failed to run freediag", str(e))
        else:
            self.log_result("phase1", tool, "functionality_test", "SKIP", 
                          "Cannot test - binary not built")
    
    def run_phase1_androbd(self):
        """Phase 1: Validate AndrOBD tool"""
        tool = "androbd"
        
        # Check README exists
        readme_path = project_root / "AndrOBD" / "README.md"
        if readme_path.exists():
            self.log_result("phase1", tool, "readme_exists", "PASS", "README.md found")
        else:
            self.log_result("phase1", tool, "readme_exists", "FAIL", "README.md not found")
            
        # Check Gradle build files
        build_gradle = project_root / "AndrOBD" / "build.gradle"
        if build_gradle.exists():
            self.log_result("phase1", tool, "build_system_exists", "PASS", "Gradle build system found")
        else:
            self.log_result("phase1", tool, "build_system_exists", "FAIL", "Gradle build.gradle not found")
            
        # Check AWT startup scripts (desktop version)
        awt_script = project_root / "AndrOBD" / "awt_startup" / "JObd.sh"
        if awt_script.exists():
            self.log_result("phase1", tool, "desktop_version_exists", "PASS", "Desktop startup script found")
        else:
            self.log_result("phase1", tool, "desktop_version_exists", "FAIL", "Desktop startup script not found")
            
        # Check library JARs
        jar_found = False
        jar_dir = project_root / "AndrOBD" / "androbd" / "libs"
        if jar_dir.exists():
            jars = list(jar_dir.glob("*.jar"))
            if jars:
                jar_found = True
                self.log_result("phase1", tool, "dependencies_available", "PASS", 
                              f"Found {len(jars)} dependency JARs")
            
        if not jar_found:
            self.log_result("phase1", tool, "dependencies_available", "WARN", 
                          "No build artifacts found - Android app needs compilation")
    
    def run_phase1_carhackingtools(self):
        """Phase 1: Validate CarHackingTools"""
        tool = "carhackingtools"
        
        # Check README exists
        readme_path = project_root / "CarHackingTools" / "README.md"
        if readme_path.exists():
            self.log_result("phase1", tool, "readme_exists", "PASS", "README.md found")
        else:
            self.log_result("phase1", tool, "readme_exists", "FAIL", "README.md not found")
            
        # Check installation scripts
        tool_install = project_root / "CarHackingTools" / "toolinstall.sh"
        if tool_install.exists():
            self.log_result("phase1", tool, "install_script_exists", "PASS", "toolinstall.sh found")
        else:
            self.log_result("phase1", tool, "install_script_exists", "FAIL", "toolinstall.sh not found")
            
        # Check if script is executable
        if tool_install.exists() and os.access(tool_install, os.X_OK):
            self.log_result("phase1", tool, "install_script_executable", "PASS", "Installation script is executable")
        else:
            self.log_result("phase1", tool, "install_script_executable", "FAIL", "Installation script not executable")
            
        # Test basic can-utils availability (a key dependency)
        try:
            result = subprocess.run(["which", "candump"], capture_output=True, text=True, timeout=5)
            if result.returncode == 0:
                self.log_result("phase1", tool, "can_utils_available", "PASS", "can-utils found in system")
            else:
                self.log_result("phase1", tool, "can_utils_available", "WARN", 
                              "can-utils not installed (run toolinstall.sh to install)")
        except Exception as e:
            self.log_result("phase1", tool, "can_utils_available", "FAIL", 
                          "Failed to check can-utils", str(e))
    
    def run_phase2_unified_interface(self):
        """Phase 2: Test unified interface"""
        tool = "unified_interface"
        
        try:
            # Test DarbotTuner instantiation
            tuner = DarbotTuner()
            self.log_result("phase2", tool, "instantiation", "PASS", "DarbotTuner class instantiated successfully")
            
            # Test freediag integration
            try:
                result = tuner.run_freediag_scan("--help")
                if result and "freediag" in result.lower():
                    self.log_result("phase2", tool, "freediag_integration", "PASS", "freediag integrated in unified interface")
                else:
                    self.log_result("phase2", tool, "freediag_integration", "WARN", "freediag integration returns unexpected output")
            except Exception as e:
                self.log_result("phase2", tool, "freediag_integration", "FAIL", "freediag integration failed", str(e))
                
            # Test AndrOBD integration
            try:
                result = tuner.run_androbd("--help")
                self.log_result("phase2", tool, "androbd_integration", "PASS", "AndrOBD integrated in unified interface")
            except Exception as e:
                self.log_result("phase2", tool, "androbd_integration", "FAIL", "AndrOBD integration failed", str(e))
                
        except Exception as e:
            self.log_result("phase2", tool, "instantiation", "FAIL", "DarbotTuner instantiation failed", str(e))
    
    def run_phase2_data_logging(self):
        """Phase 2: Test data logging capabilities"""
        tool = "data_logging"
        
        try:
            tuner = DarbotTuner()
            
            # Test OBD connection (with stubs)
            try:
                tuner.connect()
                self.log_result("phase2", tool, "obd_connection", "PASS", "OBD connection established (stub)")
            except Exception as e:
                self.log_result("phase2", tool, "obd_connection", "FAIL", "OBD connection failed", str(e))
                
            # Test sensor data retrieval
            try:
                data = tuner.get_all_sensor_data()
                if isinstance(data, dict):
                    self.log_result("phase2", tool, "sensor_data_retrieval", "PASS", 
                                  f"Retrieved {len(data)} sensor data points")
                else:
                    self.log_result("phase2", tool, "sensor_data_retrieval", "FAIL", "Invalid data format returned")
            except Exception as e:
                self.log_result("phase2", tool, "sensor_data_retrieval", "FAIL", "Sensor data retrieval failed", str(e))
                
            # Test Bluetooth scanning
            try:
                devices = tuner.scan_bluetooth()
                self.log_result("phase2", tool, "bluetooth_scanning", "PASS", 
                              f"Bluetooth scan completed, found {len(devices)} devices")
            except Exception as e:
                self.log_result("phase2", tool, "bluetooth_scanning", "FAIL", "Bluetooth scanning failed", str(e))
                
        except Exception as e:
            self.log_result("phase2", tool, "initialization", "FAIL", "Data logging test setup failed", str(e))
    
    def run_phase2_tuning_functionality(self):
        """Phase 2: Test tuning functionality"""
        tool = "tuning_functionality"
        
        try:
            tuner = DarbotTuner()
            
            # Test Holley Sniper integration
            try:
                # This should fail gracefully without a real device
                tuner.connect_sniper("00:00:00:00:00:00", 1)
                self.log_result("phase2", tool, "holley_sniper_connection", "WARN", 
                              "Sniper connection attempted (no device)")
            except Exception as e:
                if "No such device" in str(e) or "Connection refused" in str(e):
                    self.log_result("phase2", tool, "holley_sniper_connection", "PASS", 
                                  "Sniper connection properly handles missing device")
                else:
                    self.log_result("phase2", tool, "holley_sniper_connection", "FAIL", 
                                  "Unexpected Sniper connection error", str(e))
                    
            # Test comprehensive OBD management
            try:
                status = tuner.comprehensive_obd.get_tool_integration_status()
                self.log_result("phase2", tool, "comprehensive_obd", "PASS", 
                              "Comprehensive OBD manager accessible")
            except Exception as e:
                self.log_result("phase2", tool, "comprehensive_obd", "FAIL", 
                              "Comprehensive OBD manager failed", str(e))
                
        except Exception as e:
            self.log_result("phase2", tool, "initialization", "FAIL", "Tuning functionality test setup failed", str(e))
    
    def run_phase2_monitoring(self):
        """Phase 2: Test monitoring features"""
        tool = "monitoring"
        
        try:
            tuner = DarbotTuner()
            
            # Test CAN bus monitoring
            try:
                interfaces = tuner.canbus_manager.scan_can_interfaces()
                self.log_result("phase2", tool, "can_interface_scan", "PASS", 
                              f"CAN interface scan completed, found {len(interfaces)} interfaces")
            except Exception as e:
                self.log_result("phase2", tool, "can_interface_scan", "FAIL", 
                              "CAN interface scanning failed", str(e))
                
            # Test monitoring start/stop
            try:
                result = tuner.canbus_manager.start_monitoring("vcan0")
                self.log_result("phase2", tool, "can_monitoring_start", "PASS", 
                              "CAN monitoring started (simulated)")
            except Exception as e:
                if "No such device" in str(e):
                    self.log_result("phase2", tool, "can_monitoring_start", "PASS", 
                                  "CAN monitoring properly handles missing interface")
                else:
                    self.log_result("phase2", tool, "can_monitoring_start", "FAIL", 
                                  "CAN monitoring start failed", str(e))
                    
        except Exception as e:
            self.log_result("phase2", tool, "initialization", "FAIL", "Monitoring test setup failed", str(e))
    
    def run_phase2_llm_integration(self):
        """Phase 2: Test LLM integration and natural language analysis"""
        tool = "llm_integration"
        
        try:
            tuner = DarbotTuner()
            
            # Test LLM analysis
            try:
                response = tuner.analyze_with_llm("What is my engine RPM?")
                if isinstance(response, str) and len(response) > 0:
                    self.log_result("phase2", tool, "llm_analysis", "PASS", 
                                  "LLM analysis returns valid response")
                else:
                    self.log_result("phase2", tool, "llm_analysis", "FAIL", "LLM analysis returns invalid response")
            except Exception as e:
                self.log_result("phase2", tool, "llm_analysis", "FAIL", "LLM analysis failed", str(e))
                
            # Test NLWeb integration
            try:
                capabilities = tuner.nlweb.get_capabilities()
                self.log_result("phase2", tool, "nlweb_integration", "PASS", 
                              "NLWeb integration accessible")
            except Exception as e:
                self.log_result("phase2", tool, "nlweb_integration", "FAIL", 
                              "NLWeb integration failed", str(e))
                
        except Exception as e:
            self.log_result("phase2", tool, "initialization", "FAIL", "LLM integration test setup failed", str(e))
    
    def run_phase2_web_interface(self):
        """Phase 2: Test web interface and navigation"""
        tool = "web_interface"
        
        try:
            tuner = DarbotTuner()
            
            # Check web app directory
            web_dir = project_root / "darbot_tuner" / "web_app"
            if web_dir.exists():
                self.log_result("phase2", tool, "web_directory_exists", "PASS", "Web app directory found")
                
                # Check for index file
                index_file = web_dir / "index.html"
                if index_file.exists():
                    self.log_result("phase2", tool, "index_file_exists", "PASS", "index.html found")
                else:
                    self.log_result("phase2", tool, "index_file_exists", "FAIL", "index.html not found")
            else:
                self.log_result("phase2", tool, "web_directory_exists", "FAIL", "Web app directory not found")
                
            # Test Flask availability
            try:
                from flask import Flask
                self.log_result("phase2", tool, "flask_available", "PASS", "Flask web framework available")
            except ImportError:
                self.log_result("phase2", tool, "flask_available", "WARN", "Flask not available - limited web functionality")
                
            # Test web server start (don't actually start it in validation)
            if hasattr(tuner, 'start_web_server'):
                self.log_result("phase2", tool, "web_server_method", "PASS", "Web server start method exists")
            else:
                self.log_result("phase2", tool, "web_server_method", "FAIL", "Web server start method missing")
                
        except Exception as e:
            self.log_result("phase2", tool, "initialization", "FAIL", "Web interface test setup failed", str(e))
    
    def run_phase2_end_to_end(self):
        """Phase 2: Perform end-to-end functionality testing"""
        tool = "end_to_end"
        
        try:
            # Test complete workflow
            tuner = DarbotTuner()
            
            # Connect -> Read Data -> Analyze -> Disconnect
            try:
                tuner.connect()
                self.log_result("phase2", tool, "e2e_connect", "PASS", "E2E: Connection successful")
                
                try:
                    data = tuner.read_data()
                    self.log_result("phase2", tool, "e2e_read_data", "PASS", "E2E: Data reading successful")
                    
                    try:
                        analysis = tuner.analyze_with_llm("Analyze this data", {"RPM": {"value": "800", "unit": "rpm"}})
                        self.log_result("phase2", tool, "e2e_analyze", "PASS", "E2E: Data analysis successful")
                    except Exception as e:
                        self.log_result("phase2", tool, "e2e_analyze", "FAIL", "E2E: Analysis failed", str(e))
                        
                except Exception as e:
                    self.log_result("phase2", tool, "e2e_read_data", "FAIL", "E2E: Data reading failed", str(e))
                    
                try:
                    tuner.disconnect()
                    self.log_result("phase2", tool, "e2e_disconnect", "PASS", "E2E: Disconnection successful")
                except Exception as e:
                    self.log_result("phase2", tool, "e2e_disconnect", "FAIL", "E2E: Disconnection failed", str(e))
                    
            except Exception as e:
                self.log_result("phase2", tool, "e2e_connect", "FAIL", "E2E: Connection failed", str(e))
                
        except Exception as e:
            self.log_result("phase2", tool, "initialization", "FAIL", "End-to-end test setup failed", str(e))
    
    def generate_summary(self):
        """Generate validation summary and recommendations"""
        total_tests = 0
        passed_tests = 0
        failed_tests = 0
        warned_tests = 0
        skipped_tests = 0
        
        for phase_name, phase_data in self.results.items():
            if phase_name in ["summary", "recommendations"]:
                continue
                
            for tool_name, tool_data in phase_data.items():
                for test_name, test_data in tool_data.items():
                    total_tests += 1
                    status = test_data.get("status", "UNKNOWN")
                    if status == "PASS":
                        passed_tests += 1
                    elif status == "FAIL":
                        failed_tests += 1
                    elif status == "WARN":
                        warned_tests += 1
                    elif status == "SKIP":
                        skipped_tests += 1
        
        self.results["summary"] = {
            "total_tests": total_tests,
            "passed": passed_tests,
            "failed": failed_tests,
            "warnings": warned_tests,
            "skipped": skipped_tests,
            "pass_rate": (passed_tests / total_tests * 100) if total_tests > 0 else 0
        }
        
        # Generate recommendations
        recommendations = []
        
        # Phase 1 recommendations
        if not self.results["phase1"]["freediag"].get("build_successful", {}).get("status") == "PASS":
            recommendations.append("Build freediag tool using './build_simple.sh' in freediag directory")
            
        if not self.results["phase1"]["androbd"].get("dependencies_available", {}).get("status") == "PASS":
            recommendations.append("Build AndrOBD using Gradle: './gradlew assembleDebug' or use pre-built JAR for desktop version")
            
        if not self.results["phase1"]["carhackingtools"].get("can_utils_available", {}).get("status") == "PASS":
            recommendations.append("Install CarHackingTools dependencies using './toolinstall.sh'")
        
        # Phase 2 recommendations
        if failed_tests > 0:
            recommendations.append("Address failed tests to improve system reliability")
            
        if warned_tests > 0:
            recommendations.append("Review warnings - they may indicate missing optional dependencies")
            
        # Feature recommendations
        recommendations.extend([
            "Consider adding more comprehensive error handling for hardware absence",
            "Implement configuration management for different deployment scenarios",
            "Add automated testing for CI/CD pipeline",
            "Consider adding simulation modes for demonstration purposes",
            "Enhance documentation with setup guides for each tool",
            "Add integration tests with real hardware when available"
        ])
        
        self.results["recommendations"] = recommendations
    
    def run_full_validation(self):
        """Run complete validation of both phases"""
        print("Starting Comprehensive Darbot Tuner Validation")
        print("=" * 60)
        
        print("\nPhase 1: Individual Tool Validation")
        print("-" * 40)
        print("Testing freediag...")
        self.run_phase1_freediag()
        print("\nTesting AndrOBD...")
        self.run_phase1_androbd()
        print("\nTesting CarHackingTools...")
        self.run_phase1_carhackingtools()
        
        print("\nPhase 2: Darbot Tuner Unified Tool Validation")
        print("-" * 50)
        print("Testing unified interface...")
        self.run_phase2_unified_interface()
        print("\nTesting data logging capabilities...")
        self.run_phase2_data_logging()
        print("\nTesting tuning functionality...")
        self.run_phase2_tuning_functionality()
        print("\nTesting monitoring features...")
        self.run_phase2_monitoring()
        print("\nTesting LLM integration...")
        self.run_phase2_llm_integration()
        print("\nTesting web interface...")
        self.run_phase2_web_interface()
        print("\nTesting end-to-end functionality...")
        self.run_phase2_end_to_end()
        
        print("\nGenerating summary and recommendations...")
        self.generate_summary()
        
        print("\n" + "=" * 60)
        print("VALIDATION COMPLETE")
        print("=" * 60)
        
    def print_report(self):
        """Print formatted validation report"""
        summary = self.results["summary"]
        
        print(f"\nVALIDATION SUMMARY:")
        print(f"Total Tests: {summary['total_tests']}")
        print(f"Passed: {summary['passed']} ({summary['pass_rate']:.1f}%)")
        print(f"Failed: {summary['failed']}")
        print(f"Warnings: {summary['warnings']}")
        print(f"Skipped: {summary['skipped']}")
        
        print(f"\nRECOMMENDATIONS:")
        for i, rec in enumerate(self.results["recommendations"], 1):
            print(f"{i}. {rec}")
            
    def save_report(self, filename="validation_report.json"):
        """Save detailed report to JSON file"""
        with open(filename, 'w') as f:
            json.dump(self.results, f, indent=2)
        print(f"\nDetailed report saved to: {filename}")

if __name__ == "__main__":
    validator = ValidationReport()
    validator.run_full_validation()
    validator.print_report()
    validator.save_report()