from setuptools import setup, find_packages
import os

# Read long description from README
def read_long_description():
    try:
        with open('README.md', 'r', encoding='utf-8') as f:
            return f.read()
    except FileNotFoundError:
        return "Darbot Tuner - A comprehensive automotive diagnostic platform with LLM integration"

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
    version='0.1.0',
    description='A comprehensive automotive diagnostic platform with LLM integration',
    long_description=read_long_description(),
    long_description_content_type='text/markdown',
    author='Darbot Labs',
    author_email='info@darbotlabs.com',
    url='https://github.com/darbotlabs/darbot-tuner',
    project_urls={
        'Bug Reports': 'https://github.com/darbotlabs/darbot-tuner/issues',
        'Source': 'https://github.com/darbotlabs/darbot-tuner',
        'Documentation': 'https://github.com/darbotlabs/darbot-tuner/blob/main/README.md',
    },
    packages=find_packages(),
    include_package_data=True,
    package_data={
        'darbot_tuner': [
            'web_app/index.html',
            'web_app/static/*',
            'web_app/reference/*',
        ]
    },
    install_requires=[
        'obd>=0.7.0',
        'flask>=2.0.0',
        'requests>=2.25.0',
    ],
    extras_require={
        'full': [
            'pybluez>=0.23',  # Optional Bluetooth support
        ],
        'dev': [
            'pytest>=6.0',
            'pytest-cov>=2.0',
            'black>=21.0',
            'flake8>=3.8',
        ],
    },
    entry_points={
        'console_scripts': [
            'darbot-tuner=darbot_tuner:main',
            'darbot-install=install:main',
        ],
    },
    classifiers=[
        'Development Status :: 3 - Alpha',
        'Intended Audience :: Developers',
        'Intended Audience :: End Users/Desktop',
        'Topic :: System :: Hardware',
        'Topic :: Software Development :: Libraries :: Python Modules',
        'License :: OSI Approved :: MIT License',
        'Programming Language :: Python :: 3',
        'Programming Language :: Python :: 3.8',
        'Programming Language :: Python :: 3.9',
        'Programming Language :: Python :: 3.10',
        'Programming Language :: Python :: 3.11',
        'Programming Language :: Python :: 3.12',
        'Operating System :: OS Independent',
        'Environment :: Web Environment',
        'Environment :: Console',
    ],
    keywords='automotive obd-ii diagnostics llm mcp bluetooth car vehicle',
    python_requires='>=3.8',
    license='MIT',
    zip_safe=False,
)