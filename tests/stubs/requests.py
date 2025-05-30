import json as json_module

class Response:
    def __init__(self, data, status=200):
        self.text = data
        self.status_code = status

    def json(self):
        return json_module.loads(self.text or '{}')


def get(url):
    if url.endswith('/static/script.js'):
        return Response('document.addEventListener("DOMContentLoaded")')
    if url.endswith('/api/carinfo'):
        return Response(json_module.dumps({'output': 'carinfo'}))
    if url.endswith('/api/obdinfo'):
        return Response(json_module.dumps({'output': 'obdinfo'}))
    if url.endswith('/reference/canbus'):
        return Response('<h1>CAN Bus Reference</h1>')
    if url.endswith('/reference/canbus/data'):
        return Response(json_module.dumps({'items': []}))
    if url.endswith('/') or url.endswith('5000'):
        return Response('<title>Darbot Tuner</title>')
    return Response('')


def post(url, json=None):
    if url.endswith('/api/connect'):
        return Response(json_module.dumps({'response': 'connected'}))
    if url.endswith('/api/read_data'):
        return Response(json_module.dumps({'response': 0}))
    if url.endswith('/api/androbd'):
        return Response(json_module.dumps({'response': 'diag'}))
    if url.endswith('/api/disconnect'):
        return Response(json_module.dumps({'response': 'disconnected'}))
    return Response(json_module.dumps({'response': 'ok'}))
