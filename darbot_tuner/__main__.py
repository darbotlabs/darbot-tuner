#!/usr/bin/env python3
"""
Darbot Tuner CLI entry point
"""

import sys
from pathlib import Path

# Add the parent directory to Python path so we can import darbot_tuner.py
sys.path.insert(0, str(Path(__file__).parent.parent))

if __name__ == '__main__':
    from darbot_tuner import main
    sys.exit(main())