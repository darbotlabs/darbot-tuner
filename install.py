#!/usr/bin/env python3
"""
Darbot Tuner Cross-Platform Installer
=====================================

This script replaces the PowerShell-based installation with a cross-platform
Python solution that works on Windows, macOS, and Linux.

Usage:
    python install.py [options]

Options:
    --tools TOOLS       Comma-separated list of tools to install (default: all)
    --core-only         Install only core functionality without external tools
    --force             Force reinstallation of existing tools
    --no-build          Skip building tools (use placeholders)
    --docker            Generate Docker commands instead of local installation
    --help              Show this help message
"""

import argparse
import os
import platform
import shutil
import subprocess
import sys
import json
from pathlib import Path
from typing import List, Dict, Optional

class DarbotInstaller:
    """Cross-platform installer for Darbot Tuner and its dependencies."""
    
    def __init__(self):
        self.script_dir = Path(__file__).parent
        self.system = platform.system().lower()
        self.repo_urls = {
            'awesome-canbus': 'https://github.com/iDoka/awesome-canbus',
            'freediag': 'https://github.com/fenugrec/freediag',
            'CarHackingTools': 'https://github.com/jgamblin/CarHackingTools',
            'AndrOBD': 'https://github.com/fr3ts0n/AndrOBD'
        }
        
    def check_prerequisites(self) -> Dict[str, bool]:
        """Check if required tools are available."""
        prereqs = {
            'python': self._command_exists('python') or self._command_exists('python3'),
            'git': self._command_exists('git'),
            'java': self._command_exists('java'),
            'cmake': self._command_exists('cmake'),
            'pip': self._command_exists('pip') or self._command_exists('pip3'),
        }
        
        # Platform-specific checks
        if self.system == 'windows':
            prereqs['gcc'] = self._command_exists('gcc') or self._command_exists('cl')
        else:
            prereqs['gcc'] = self._command_exists('gcc') or self._command_exists('clang')
            
        return prereqs
    
    def _command_exists(self, command: str) -> bool:
        """Check if a command exists in PATH."""
        return shutil.which(command) is not None
    
    def _run_command(self, command: List[str], cwd: Optional[Path] = None, shell: bool = False) -> subprocess.CompletedProcess:
        """Run a command and return the result."""
        try:
            result = subprocess.run(
                command, 
                cwd=cwd, 
                capture_output=True, 
                text=True, 
                shell=shell
            )
            return result
        except FileNotFoundError as e:
            print(f"Command not found: {' '.join(command)}")
            raise e
    
    def install_python_requirements(self) -> bool:
        """Install Python requirements."""
        print("Installing Python requirements...")
        req_file = self.script_dir / 'requirements.txt'
        
        if not req_file.exists():
            print(f"Warning: {req_file} not found")
            return False
            
        pip_cmd = 'pip3' if self._command_exists('pip3') else 'pip'
        result = self._run_command([pip_cmd, 'install', '-r', str(req_file)])
        
        if result.returncode == 0:
            print("✓ Python requirements installed successfully")
            return True
        else:
            print(f"✗ Failed to install Python requirements: {result.stderr}")
            return False
    
    def install_package(self) -> bool:
        """Install the Darbot Tuner package."""
        print("Installing Darbot Tuner package...")
        
        setup_file = self.script_dir / 'setup.py'
        if not setup_file.exists():
            print("Warning: setup.py not found")
            return False
            
        # Use pip install instead of setup.py install for modern Python packaging
        pip_cmd = 'pip3' if self._command_exists('pip3') else 'pip'
        result = self._run_command([pip_cmd, 'install', '-e', '.'], cwd=self.script_dir)
        
        if result.returncode == 0:
            print("✓ Darbot Tuner package installed successfully")
            return True
        else:
            print(f"✗ Failed to install package: {result.stderr}")
            # Try user installation as fallback
            print("Trying user installation...")
            result = self._run_command([pip_cmd, 'install', '--user', '-e', '.'], cwd=self.script_dir)
            if result.returncode == 0:
                print("✓ Darbot Tuner package installed successfully (user installation)")
                return True
            else:
                print(f"✗ Failed to install package with user flag: {result.stderr}")
                return False
    
    def clone_repository(self, tool: str, force: bool = False) -> bool:
        """Clone a tool repository."""
        tool_path = self.script_dir / tool
        
        if tool_path.exists() and not force:
            print(f"Repository {tool} already exists (use --force to reinstall)")
            return True
            
        if tool_path.exists() and force:
            print(f"Removing existing {tool} directory...")
            shutil.rmtree(tool_path)
        
        print(f"Cloning {tool}...")
        result = self._run_command(['git', 'clone', self.repo_urls[tool], str(tool_path)])
        
        if result.returncode == 0:
            print(f"✓ {tool} cloned successfully")
            return True
        else:
            print(f"✗ Failed to clone {tool}: {result.stderr}")
            return False
    
    def build_freediag(self) -> bool:
        """Build the freediag tool."""
        freediag_path = self.script_dir / 'freediag'
        if not freediag_path.exists():
            print("freediag directory not found")
            return False
            
        build_dir = freediag_path / 'build'
        build_dir.mkdir(exist_ok=True)
        
        print("Building freediag...")
        
        # Run cmake
        cmake_result = self._run_command(['cmake', '..'], cwd=build_dir)
        if cmake_result.returncode != 0:
            print(f"✗ CMake configuration failed: {cmake_result.stderr}")
            return False
        
        # Build
        if self.system == 'windows':
            build_result = self._run_command(['cmake', '--build', '.'], cwd=build_dir)
        else:
            build_result = self._run_command(['make'], cwd=build_dir)
            
        if build_result.returncode == 0:
            print("✓ freediag built successfully")
            return True
        else:
            print(f"✗ freediag build failed: {build_result.stderr}")
            return False
    
    def create_placeholders(self, tools: List[str]) -> None:
        """Create placeholder files for tools that couldn't be built."""
        print("Creating placeholder files for development/testing...")
        
        for tool in tools:
            tool_path = self.script_dir / tool
            tool_path.mkdir(exist_ok=True)
            
            if tool == 'freediag':
                scantool_dir = tool_path / 'scantool'
                scantool_dir.mkdir(exist_ok=True)
                placeholder = scantool_dir / 'scantool_cli'
                if self.system == 'windows':
                    placeholder = placeholder.with_suffix('.exe')
                    
                # Create a placeholder executable/script
                if self.system == 'windows':
                    placeholder.write_text('@echo off\necho freediag placeholder - build freediag for full functionality\n')
                else:
                    placeholder.write_text('#!/bin/bash\necho "freediag placeholder - build freediag for full functionality"\n')
                    placeholder.chmod(0o755)
                    
            elif tool == 'AndrOBD':
                jar_dir = tool_path / 'library' / 'build' / 'libs'
                jar_dir.mkdir(parents=True, exist_ok=True)
                jar_file = jar_dir / 'androbd-headless.jar'
                jar_file.write_text('placeholder JAR file')
                
            elif tool == 'CarHackingTools':
                scripts_dir = tool_path / 'MiscScipts'
                scripts_dir.mkdir(parents=True, exist_ok=True)
                
                # Create placeholder Python scripts
                carinfo = scripts_dir / 'CarInfo.py'
                carinfo.write_text('# CarInfo placeholder\nif __name__ == "__main__":\n    print("CarInfo placeholder - install CarHackingTools for full functionality")\n')
                
                obd_info = scripts_dir / 'obd_info.py'
                obd_info.write_text('# OBD Info placeholder\nif __name__ == "__main__":\n    print("OBD Info placeholder - install CarHackingTools for full functionality")\n')
                
            elif tool == 'awesome-canbus':
                readme = tool_path / 'README.md'
                readme.write_text('# CAN Bus Reference Placeholder\nInstall awesome-canbus for full documentation.\n')
    
    def install_core_only(self) -> bool:
        """Install only core Darbot Tuner functionality without external tools."""
        print("Installing Darbot Tuner in core-only mode...")
        
        success = True
        success &= self.install_python_requirements()
        success &= self.install_package()
        
        # Create placeholder directories for MCP capabilities to work
        self.create_placeholders(list(self.repo_urls.keys()))
        
        if success:
            print("\n✓ Core installation completed successfully!")
            print("Run 'python darbot_tuner.py --web' to start the web interface")
            print("Use 'python install.py' without --core-only for full tool installation")
        
        return success
    
    def install_full(self, tools: List[str], force: bool = False, no_build: bool = False) -> bool:
        """Install full Darbot Tuner with specified tools."""
        print(f"Installing Darbot Tuner with tools: {', '.join(tools)}")
        
        # Check prerequisites
        prereqs = self.check_prerequisites()
        missing = [tool for tool, available in prereqs.items() if not available]
        
        if missing:
            print(f"\n⚠️  Missing prerequisites: {', '.join(missing)}")
            print("Please install missing prerequisites and try again.")
            
            # Provide helpful installation hints
            if 'java' in missing:
                print("Java: https://adoptopenjdk.net/ or install OpenJDK")
            if 'cmake' in missing:
                print("CMake: https://cmake.org/download/")
            if 'gcc' in missing:
                if self.system == 'windows':
                    print("C++ Compiler: Install Visual Studio Build Tools or MinGW")
                else:
                    print("C++ Compiler: Install build-essential (Ubuntu) or Xcode Command Line Tools (macOS)")
            
            if not no_build:
                response = input("\nContinue with placeholder installation? (y/N): ")
                if response.lower() != 'y':
                    return False
                no_build = True
        
        success = True
        success &= self.install_python_requirements()
        success &= self.install_package()
        
        # Clone repositories
        for tool in tools:
            if tool in self.repo_urls:
                success &= self.clone_repository(tool, force)
        
        if no_build:
            self.create_placeholders(tools)
        else:
            # Build tools that require compilation
            if 'freediag' in tools and prereqs.get('cmake', False) and prereqs.get('gcc', False):
                self.build_freediag()
        
        if success:
            print(f"\n✓ Installation completed successfully!")
            print("Run 'python darbot_tuner.py --web' to start the web interface")
        
        return success
    
    def generate_docker_commands(self) -> None:
        """Generate Docker commands for containerized installation."""
        print("Docker Installation Commands:")
        print("=" * 50)
        print("# Build the Docker image:")
        print("docker build -t darbot-tuner .")
        print()
        print("# Run the container:")
        print("docker run -p 5000:5000 darbot-tuner")
        print()
        print("# Run interactively:")
        print("docker run -it -p 5000:5000 darbot-tuner bash")
        print()
        print("# Mount local data directory:")
        print("docker run -p 5000:5000 -v $(pwd)/data:/app/data darbot-tuner")

def main():
    parser = argparse.ArgumentParser(
        description="Darbot Tuner Cross-Platform Installer",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__
    )
    
    parser.add_argument(
        '--tools',
        default='awesome-canbus,freediag,CarHackingTools,AndrOBD',
        help='Comma-separated list of tools to install'
    )
    parser.add_argument('--core-only', action='store_true', help='Install only core functionality')
    parser.add_argument('--force', action='store_true', help='Force reinstallation')
    parser.add_argument('--no-build', action='store_true', help='Skip building tools')
    parser.add_argument('--docker', action='store_true', help='Show Docker installation commands')
    
    args = parser.parse_args()
    
    installer = DarbotInstaller()
    
    if args.docker:
        installer.generate_docker_commands()
        return 0
    
    print("Darbot Tuner Cross-Platform Installer")
    print("=" * 40)
    print(f"Platform: {platform.system()} {platform.machine()}")
    print(f"Python: {sys.version}")
    print()
    
    try:
        if args.core_only:
            success = installer.install_core_only()
        else:
            tools = [tool.strip() for tool in args.tools.split(',')]
            success = installer.install_full(tools, args.force, args.no_build)
        
        return 0 if success else 1
        
    except KeyboardInterrupt:
        print("\n\nInstallation cancelled by user")
        return 1
    except Exception as e:
        print(f"\n\nInstallation failed with error: {e}")
        return 1

if __name__ == '__main__':
    sys.exit(main())