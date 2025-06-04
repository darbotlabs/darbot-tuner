class OBDResponse:
    def __init__(self, value=None, unit=None):
        self.value = value
        self.unit = unit

class RPMCommand:
    name = 'RPM'

class SpeedCommand:
    name = 'SPEED'

class CoolantTempCommand:
    name = 'COOLANT_TEMP'

class Commands(dict):
    RPM = RPMCommand()
    SPEED = SpeedCommand()
    COOLANT_TEMP = CoolantTempCommand()
    
    def __getitem__(self, item):
        return RPMCommand()

commands = Commands()

class OBD:
    def __init__(self, port=None):
        self.connected = True
        self.port = port or "/dev/ttyUSB0"
        self.supported_commands = [commands.RPM, commands.SPEED, commands.COOLANT_TEMP]

    def query(self, command):
        if command.name == 'RPM':
            return OBDResponse(850, 'rpm')
        elif command.name == 'SPEED':
            return OBDResponse(65, 'kph')
        elif command.name == 'COOLANT_TEMP':
            return OBDResponse(90, 'celsius')
        return OBDResponse(0)
    
    def close(self):
        self.connected = False
        
    @property
    def _port(self):
        class MockPort:
            def close(self):
                pass
        return MockPort()
