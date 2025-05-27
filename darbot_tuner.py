#!/usr/bin/env python3
"""
Darbot Tuner - An integrated vehicle diagnostics platform with LLM integration
"""

import argparse
import sys
from darbot_tuner import DarbotTuner

def parse_args():
    parser = argparse.ArgumentParser(description='Darbot Tuner - Vehicle Diagnostics Tool')
    parser.add_argument('--web', action='store_true', help='Start the web application')
    parser.add_argument('--port', type=int, default=5000, help='Port for the web server (default: 5000)')
    parser.add_argument('--connect', action='store_true', help='Auto-connect to available OBD-II device')
    parser.add_argument('--scan', action='store_true', help='Scan for Bluetooth devices')
    parser.add_argument('--device', type=str, help='Bluetooth device address or serial port to connect to')
    parser.add_argument('--androbd', action='store_true', help='Launch AndrOBD integration')
    parser.add_argument('--freediag', action='store_true', help='Launch FreeDiag integration')
    parser.add_argument('--carhacking', action='store_true', help='Launch Car Hacking Tools')
    
    return parser.parse_args()

def main():
    args = parse_args()
    tuner = DarbotTuner()
    
    print('Darbot Tuner - Integrated Vehicle Diagnostics Platform')
    
    # Scan for devices if requested
    if args.scan:
        print('Scanning for Bluetooth devices...')
        devices = tuner.scan_bluetooth()
        if devices:
            print(f'Found {len(devices)} devices:')
            for device in devices:
                print(f"  - {device.get('name', 'Unknown')} ({device.get('address')})")
        else:
            print('No Bluetooth devices found')
    
    # Connect to device if requested
    if args.connect:
        try:
            if args.device:
                print(f'Connecting to device: {args.device}...')
                tuner.connect(args.device)
            else:
                print('Connecting to default OBD-II device...')
                tuner.connect()
            print('Connected successfully')
        except Exception as e:
            print(f'Connection error: {e}')
            if not args.web:  # If not running web, exit on connection failure
                return 1
    
    # Launch specific tools if requested
    if args.androbd:
        print('Launching AndrOBD integration...')
        try:
            result = tuner.run_androbd()
            print(f'AndrOBD result: {result}')
        except Exception as e:
            print(f'AndrOBD error: {e}')
    
    if args.freediag:
        print('Launching FreeDiag integration...')
        try:
            result = tuner.run_freediag_scan()
            print(f'FreeDiag result: {result}')
        except Exception as e:
            print(f'FreeDiag error: {e}')
    
    if args.carhacking:
        print('Launching Car Hacking Tools...')
        # This would implement car hacking tools functionality
        print('Car Hacking Tools launched')
    
    # Start web server if requested or no specific action was given
    if args.web or not any([args.scan, args.androbd, args.freediag, args.carhacking]) and not args.connect:
        print(f'Starting web server on port {args.port}...')
        print(f'Open your browser to http://localhost:{args.port}')
        try:
            tuner.serve_web_app()
        except KeyboardInterrupt:
            print('\nWeb server stopped')
        except Exception as e:
            print(f'Web server error: {e}')
            return 1
    
    return 0

if __name__ == '__main__':
    sys.exit(main())
