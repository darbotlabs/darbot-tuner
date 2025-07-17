from setuptools import setup, find_packages
import os
import shutil

# Create necessary directories if they don't exist
web_app_reference_dir = os.path.join('darbot_tuner', 'web_app', 'reference')
if not os.path.exists(web_app_reference_dir):
    os.makedirs(web_app_reference_dir, exist_ok=True)

# Create an empty canbus.json file if it doesn't exist  
canbus_json_path = os.path.join('darbot_tuner', 'web_app', 'reference', 'canbus.json')
if not os.path.exists(canbus_json_path):
    with open(canbus_json_path, 'w') as f:
        f.write('{"data": []}')
    print(f"Created empty canbus.json file at {canbus_json_path}")

setup(
    name='darbot-tuner',
    version='0.1',
    description='A tool to extend the capabilities of Bluetooth OBD-II readers to LLMs',
    packages=find_packages(),
    include_package_data=True,
    package_data={
        'darbot_tuner': [
            'web_app/index.html',
            'web_app/static/*',
            'web_app/reference/*',
        ]
    },    install_requires=[
        'obd',
        'flask',
        'requests',
        # pybluez is optional and commented out due to installation challenges
        # 'pybluez',
    ],
    py_modules=[],
)
