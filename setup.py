from setuptools import setup, find_packages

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
