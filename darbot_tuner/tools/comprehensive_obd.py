"""Comprehensive OBD-II functionality integrating all available tools."""
import json
import logging
import subprocess
from pathlib import Path
from typing import Dict, List, Any, Optional
import obd

from .freediag import run_scantool, run_scan
from .androbd import AndrOBDRunner
from .carhacking import car_info, obd_info
from .canbus import open_reference


class ComprehensiveOBDManager:
    """Comprehensive OBD-II manager integrating freediag, AndrOBD, and Car Hacking Tools."""
    
    def __init__(self):
        self.logger = logging.getLogger('ComprehensiveOBD')
        self.connection = None
        self.androbd = AndrOBDRunner()
        self.active_monitors = {}
        
    def connect_obd(self, port=None):
        """Enhanced OBD connection with multiple fallback strategies."""
        try:
            if port:
                self.connection = obd.OBD(port)
            else:
                self.connection = obd.OBD()
            
            self.logger.info("OBD-II connection established")
            return True
        except Exception as e:
            self.logger.error(f"OBD connection failed: {e}")
            return False
    
    def get_comprehensive_vehicle_info(self) -> Dict[str, Any]:
        """Get comprehensive vehicle information from all available sources."""
        info = {
            'basic_info': {},
            'obd_info': {},
            'car_hacking_info': {},
            'supported_commands': [],
            'dtcs': []
        }
        
        # Basic OBD info
        if self.connection:
            try:
                info['basic_info'] = {
                    'port': str(self.connection.port) if hasattr(self.connection, 'port') else 'Unknown',
                    'protocol': str(self.connection.protocol) if hasattr(self.connection, 'protocol') else 'Unknown',
                    'connected': True
                }
                
                # Get supported commands
                if hasattr(self.connection, 'supported_commands'):
                    info['supported_commands'] = [cmd.name for cmd in self.connection.supported_commands]
                    
                # Get trouble codes
                try:
                    dtc_response = self.connection.query(obd.commands.GET_DTC)
                    if dtc_response.value:
                        info['dtcs'] = [str(dtc) for dtc in dtc_response.value]
                except Exception as e:
                    self.logger.debug(f"DTC retrieval failed: {e}")
                    
            except Exception as e:
                self.logger.error(f"Failed to get basic OBD info: {e}")
        
        # Car hacking tools info
        try:
            info['car_hacking_info'] = car_info()
        except Exception as e:
            self.logger.error(f"Car hacking info failed: {e}")
            
        try:
            info['obd_info'] = obd_info()
        except Exception as e:
            self.logger.error(f"OBD info from car hacking tools failed: {e}")
            
        return info
    
    def run_comprehensive_scan(self) -> Dict[str, Any]:
        """Run comprehensive scan using all available tools."""
        results = {
            'freediag': {},
            'androbd': {},
            'basic_obd': {},
            'canbus_analysis': {}
        }
        
        # FreeDiag scan
        try:
            freediag_result = run_scan()
            results['freediag'] = {'output': freediag_result}
        except Exception as e:
            results['freediag'] = {'error': str(e)}
            
        # AndrOBD analysis
        try:
            androbd_result = self.androbd.run("--scan")
            results['androbd'] = {'output': androbd_result}
        except Exception as e:
            results['androbd'] = {'error': str(e)}
            
        # Basic OBD-II data
        if self.connection:
            try:
                sensor_data = self._get_all_available_sensors()
                results['basic_obd'] = sensor_data
            except Exception as e:
                results['basic_obd'] = {'error': str(e)}
                
        # CAN bus analysis (placeholder for future implementation)
        results['canbus_analysis'] = {
            'reference': open_reference(),
            'status': 'Available for manual reference'
        }
        
        return results
    
    def _get_all_available_sensors(self) -> Dict[str, Any]:
        """Get data from all available OBD-II sensors."""
        if not self.connection:
            return {}
            
        sensor_data = {}
        
        # Common OBD-II PIDs
        common_commands = [
            'RPM', 'SPEED', 'COOLANT_TEMP', 'INTAKE_TEMP', 'MAF', 'THROTTLE_POS',
            'FUEL_LEVEL', 'BAROMETRIC_PRESSURE', 'ENGINE_LOAD', 'SHORT_FUEL_TRIM_1',
            'LONG_FUEL_TRIM_1', 'FUEL_PRESSURE', 'INTAKE_PRESSURE'
        ]
        
        for cmd_name in common_commands:
            try:
                if hasattr(obd.commands, cmd_name):
                    cmd = getattr(obd.commands, cmd_name)
                    response = self.connection.query(cmd)
                    if response.value is not None:
                        sensor_data[cmd_name] = {
                            'value': str(response.value),
                            'unit': str(response.unit) if hasattr(response, 'unit') else None,
                            'timestamp': response.time.isoformat() if hasattr(response, 'time') else None
                        }
            except Exception as e:
                self.logger.debug(f"Failed to query {cmd_name}: {e}")
                
        return sensor_data
    
    def get_freediag_capabilities(self) -> Dict[str, Any]:
        """Get FreeDiag tool capabilities."""
        try:
            # Check if FreeDiag is built
            freediag_path = Path(__file__).resolve().parents[2] / "freediag"
            capabilities = {
                'available': freediag_path.exists(),
                'scantool_built': (freediag_path / "scantool" / "freediag").exists(),
                'protocols_supported': [
                    'ISO9141', 'ISO14230', 'SAE J1850', 'CAN'
                ],
                'features': [
                    'OBD-II Diagnostic Scantool',
                    'Multiple protocol support',
                    'Low-level diagnostic access',
                    'Custom protocol implementation'
                ]
            }
            
            if capabilities['scantool_built']:
                # Try to get version info
                try:
                    result = run_scantool(["--version"])
                    capabilities['version_info'] = result
                except Exception:
                    pass
                    
            return capabilities
        except Exception as e:
            return {'error': str(e), 'available': False}
    
    def get_canbus_capabilities(self) -> Dict[str, Any]:
        """Get CAN bus analysis capabilities."""
        canbus_tools = {
            'awesome_canbus_reference': {
                'available': True,
                'path': open_reference(),
                'description': 'Comprehensive CAN bus resource collection'
            },
            'socketcan_support': {
                'available': self._check_socketcan(),
                'description': 'Linux SocketCAN interface support'
            },
            'j2534_support': {
                'available': False,  # Would need actual J2534 implementation
                'description': 'SAE J2534 PassThru support (requires additional setup)'
            }
        }
        
        return canbus_tools
    
    def _check_socketcan(self) -> bool:
        """Check if SocketCAN is available on the system."""
        try:
            result = subprocess.run(['ip', 'link', 'show', 'type', 'can'], 
                                  capture_output=True, text=True)
            return result.returncode == 0
        except FileNotFoundError:
            return False
    
    def get_tool_integration_status(self) -> Dict[str, Any]:
        """Get status of all integrated tools."""
        status = {
            'freediag': self.get_freediag_capabilities(),
            'androbd': {
                'available': True,
                'description': 'AndrOBD integration for advanced OBD analysis'
            },
            'car_hacking_tools': {
                'available': True,
                'tools': ['car_info', 'obd_info'],
                'description': 'Vehicle security and reverse engineering tools'
            },
            'canbus': self.get_canbus_capabilities(),
            'holley_sniper': {
                'available': True,
                'description': 'Holley Sniper EFI Bluetooth integration'
            }
        }
        
        return status
    
    def start_live_monitoring(self, pids: List[str], interval: float = 1.0):
        """Start live monitoring of specified PIDs."""
        if not self.connection:
            raise RuntimeError("No OBD connection available")
            
        # This would start a background thread for continuous monitoring
        # Implementation would depend on specific requirements
        pass
    
    def stop_live_monitoring(self):
        """Stop all live monitoring."""
        # Stop background monitoring threads
        pass