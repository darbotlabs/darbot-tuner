from setuptools import find_namespace_packages, setup


# Read long description from README
def read_long_description():
    try:
        with open("README.md", "r", encoding="utf-8") as f:
            return f.read()
    except FileNotFoundError:
        return "Darbot Tuner - read-only OBD-II telemetry with native Ford diagnostics foundations"


setup(
    name="darbot-tuner",
    version="0.4.0",
    description="Read-only OBD-II telemetry with native Ford diagnostics foundations",
    long_description=read_long_description(),
    long_description_content_type="text/markdown",
    author="Darbot Labs",
    author_email="info@darbotlabs.com",
    url="https://github.com/darbotlabs/darbot-tuner",
    project_urls={
        "Bug Reports": "https://github.com/darbotlabs/darbot-tuner/issues",
        "Source": "https://github.com/darbotlabs/darbot-tuner",
        "Documentation": "https://github.com/darbotlabs/darbot-tuner/blob/main/README.md",
    },
    packages=find_namespace_packages(include=["darbot_tuner*"]),
    include_package_data=True,
    package_data={
        "darbot_tuner": [
            "mcp.json",
            "web_app/index.html",
            "web_app/static/*",
            "web_app/reference/*",
        ]
    },
    install_requires=[
        "obd>=0.7.0",
        "pyserial>=3.5",
        "flask>=2.0.0",
        "requests>=2.25.0",
    ],
    extras_require={
        "full": [
            "python-can>=4.4",
        ],
        "nearby-bluetooth": [
            "pybluez>=0.23",
        ],
        "dev": [
            "black>=21.0",
            "flake8>=3.8",
            "ruff>=0.14.0",
            "PyYAML>=6.0",
        ],
    },
    entry_points={
        "console_scripts": [
            "darbot-tuner=darbot_tuner:main",
        ],
    },
    classifiers=[
        "Development Status :: 3 - Alpha",
        "Intended Audience :: Developers",
        "Intended Audience :: End Users/Desktop",
        "Topic :: System :: Hardware",
        "Topic :: Software Development :: Libraries :: Python Modules",
        "Programming Language :: Python :: 3",
        "Programming Language :: Python :: 3.10",
        "Programming Language :: Python :: 3.11",
        "Programming Language :: Python :: 3.12",
        "Programming Language :: Python :: 3.13",
        "Operating System :: OS Independent",
        "Environment :: Web Environment",
        "Environment :: Console",
    ],
    keywords="automotive obd-ii diagnostics fobd bluetooth can vehicle telemetry",
    python_requires=">=3.10",
    license="MIT",
    zip_safe=False,
)
