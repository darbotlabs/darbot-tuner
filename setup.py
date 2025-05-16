from setuptools import setup, find_packages

setup(
    name='darbot-tuner',
    version='0.1',
    description='A tool to extend the capabilities of Bluetooth OBD-II readers to LLMs',
    packages=find_packages(),
    install_requires=[
        'pybluez',
        'obd',
        'flask',
        'unittest',
        'requests',
    ],
    py_modules=['darbot_tuner'],
)
