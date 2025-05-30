from tests.stubs import bluetooth as bluetooth_stub
from tests.stubs import obd as obd_stub
import sys
sys.modules['bluetooth'] = bluetooth_stub
sys.modules['obd'] = obd_stub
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
