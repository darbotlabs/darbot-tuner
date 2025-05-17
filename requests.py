import json as json_module
import urllib.request

class Response:
    def __init__(self, data, status):
        self.text = data.decode('utf-8') if isinstance(data, (bytes, bytearray)) else ''
        self.status_code = status

    def json(self):
        return json_module.loads(self.text or '{}')

def get(url):
    with urllib.request.urlopen(url) as resp:
        data = resp.read()
        return Response(data, resp.getcode())

def post(url, json=None):
    data_bytes = None
    if json is not None:
        data_bytes = json_module.dumps(json).encode()
    req = urllib.request.Request(url, data=data_bytes, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req) as resp:
        data = resp.read()
        return Response(data, resp.getcode())
