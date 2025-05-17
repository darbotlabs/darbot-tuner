class OBDResponse:
    def __init__(self, value=None):
        self.value = value

class RPMCommand:
    name = 'RPM'

class Commands(dict):
    RPM = RPMCommand()
    def __getitem__(self, item):
        return RPMCommand()

commands = Commands()

class OBD:
    def __init__(self):
        self.connected = True

    def query(self, command):
        return OBDResponse(0)
