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
    if url.endswith('/static/canbus.js'):
        return Response('document.addEventListener("DOMContentLoaded")')
    if url.endswith('/canbus_reference.json'):
        from pathlib import Path
        data = Path('darbot_tuner/web_app/canbus_reference.json').read_text()
        return Response(data)
    if url.endswith('/reference/canbus'):
        return Response('<title>CAN Bus Reference</title>')
    if url.endswith('/') or url.endswith('5000'):
        return Response('<title>Darbot Tuner</title>')
    return Response('')


def post(url, json=None):
    return Response(json_module.dumps({'response': 'ok'}))
