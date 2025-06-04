RFCOMM = 1

def discover_devices(duration=8, lookup_names=True):
    """Stub function that returns mock Bluetooth devices"""
    return [
        ("00:1D:A5:68:98:8B", "OBDLink MX+"),
        ("00:04:3E:44:AC:5C", "ELM327")
    ]

class BluetoothSocket:
    def __init__(self, *args, **kwargs):
        pass

    def connect(self, address):
        pass

    def send(self, data):
        pass

    def recv(self, size):
        return b''

    def close(self):
        pass
