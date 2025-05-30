"""Simple Holley Sniper Bluetooth interface."""
try:
    import bluetooth
except ImportError:
    bluetooth = None

class HolleySniper:
    """Communicate with Holley Sniper EFI over Bluetooth."""

    def __init__(self, address: str | None = None, port: int = 1):
        self.address = address
        self.port = port
        self.socket = None

    def connect(self, address: str | None = None, port: int | None = None) -> None:
        """Establish a Bluetooth connection to the Sniper EFI."""
        if bluetooth is None:
            raise ImportError("bluetooth module not available. Install pybluez to use Holley Sniper functionality.")
        if address:
            self.address = address
        if port:
            self.port = port
        if not self.address:
            raise ValueError("Bluetooth address is required")
        self.socket = bluetooth.BluetoothSocket(bluetooth.RFCOMM)
        self.socket.connect((self.address, self.port))

    def disconnect(self) -> None:
        """Close the Bluetooth connection."""
        if self.socket:
            self.socket.close()
            self.socket = None

    def send(self, data: bytes) -> bytes:
        """Send raw bytes and return the response."""
        if not self.socket:
            raise ConnectionError("Not connected to Holley Sniper")
        self.socket.send(data)
        return self.socket.recv(1024)
