import sys
if 'pytest' in sys.modules:
    import pytest
    pytest.skip("manual test", allow_module_level=True)

from darbot_tuner import DarbotTuner

def main():
    print('Testing Darbot Tuner functionality')
    tuner = DarbotTuner()
    
    print('\nTesting freediag functionality:')
    try:
        result = tuner.run_freediag_scan('--help')
        print(f'Freediag result: {result}')
    except Exception as e:
        print(f'Freediag error: {e}')
    
    print('\nTesting AndrOBD functionality:')
    try:
        result = tuner.run_androbd('--help')
        print(f'AndrOBD result: {result}')
    except Exception as e:
        print(f'AndrOBD error: {e}')
    
    print('\nTest complete.')

if __name__ == '__main__':
    main()
