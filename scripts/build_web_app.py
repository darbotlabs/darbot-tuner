import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from convert_canbus_readme import convert_readme


def main():
    repo_root = os.path.dirname(os.path.dirname(__file__))
    convert_readme(
        os.path.join(repo_root, 'awesome-canbus', 'README.md'),
        os.path.join(repo_root, 'darbot_tuner', 'web_app', 'reference', 'canbus.json')
    )


if __name__ == '__main__':
    main()
