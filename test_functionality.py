import sys
if 'pytest' in sys.modules:
    import pytest
    pytest.skip("manual test", allow_module_level=True)

from darbot_tuner import DarbotTuner

def main():
    print('Starting Darbot Tuner functionality test')
    tuner = DarbotTuner()
    
    try:
        print('Connecting to OBD device...')
        tuner.connect()
        print('Successfully connected!')
    except Exception as e:
        print(f'Connection error: {e}')
        print('Continuing with limited functionality')
    
    # Test freediag functionality
    print('\\nTesting freediag integration:')
    try:
        result = tuner.run_freediag_scan('--help')
        print(f'Freediag output: {result}')
    except Exception as e:
        print(f'Freediag error: {e}')
    
    # Test AndrOBD functionality
    print('\\nTesting AndrOBD integration:')
    try:
        result = tuner.run_androbd('--help')
        print(f'AndrOBD output: {result}')
    except Exception as e:
        print(f'AndrOBD error: {e}')
    
    print('\\nTest completed.')

if __name__ == '__main__':
    main()

