from setuptools import setup, find_packages
import json
import os
import re


def build_canbus_json():
    readme = os.path.join(os.path.dirname(__file__), 'awesome-canbus', 'README.md')
    output = os.path.join(os.path.dirname(__file__), 'darbot_tuner', 'web_app', 'canbus_reference.json')
    if not os.path.exists(readme):
        return

    sections = []
    current = None
    with open(readme, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if line.startswith('## '):
                title = line[3:].strip()
                current = {'title': title, 'items': []}
                sections.append(current)
            elif line.startswith('* ') or line.startswith('- '):
                text = line[2:].strip()
                m = re.search(r'\[(.*?)\]\((.*?)\)', text)
                if m:
                    item = {'text': m.group(1), 'link': m.group(2)}
                else:
                    item = {'text': text, 'link': None}
                if current is not None:
                    current['items'].append(item)

    with open(output, 'w', encoding='utf-8') as out_f:
        json.dump({'sections': sections}, out_f, indent=2)


build_canbus_json()

setup(
    name='darbot-tuner',
    version='0.1',
    description='A tool to extend the capabilities of Bluetooth OBD-II readers to LLMs',
    packages=find_packages(),
    include_package_data=True,
    package_data={
        'darbot_tuner': [
            'web_app/index.html',
            'web_app/reference.html',
            'web_app/canbus_reference.json',
            'web_app/static/*',
        ]
    },
    install_requires=[
        'pybluez',
        'obd',
        'flask',
        'requests',
    ],
    py_modules=[],
)
