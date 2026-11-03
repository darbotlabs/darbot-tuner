"""Argument-safe external process execution with truthful result metadata."""

import ctypes
import math
import os
import shlex
import shutil
import subprocess
from collections.abc import Iterable
from pathlib import Path


def arguments(value: Iterable[str] | str | None) -> list[str]:
    """Parse command arguments without a shell; preserve Windows path quoting."""
    if value is None:
        return []
    if isinstance(value, str):
        if "\0" in value:
            raise ValueError("Arguments cannot contain NUL characters")
        if os.name == "nt":
            from ctypes import wintypes

            shell32 = ctypes.WinDLL("shell32", use_last_error=True)
            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            shell32.CommandLineToArgvW.argtypes = [
                wintypes.LPCWSTR,
                ctypes.POINTER(ctypes.c_int),
            ]
            shell32.CommandLineToArgvW.restype = ctypes.POINTER(wintypes.LPWSTR)
            kernel32.LocalFree.argtypes = [ctypes.c_void_p]
            kernel32.LocalFree.restype = ctypes.c_void_p
            count = ctypes.c_int()
            parsed = shell32.CommandLineToArgvW("darbot " + value, ctypes.byref(count))
            if not parsed:
                raise ctypes.WinError(ctypes.get_last_error())
            try:
                result = [parsed[index] for index in range(1, count.value)]
            finally:
                kernel32.LocalFree(parsed)
        else:
            result = shlex.split(value)
    else:
        if isinstance(value, (bytes, dict)):
            raise ValueError("Arguments must be a string or sequence of strings")
        result = list(value)
    if any(not isinstance(item, str) or "\0" in item for item in result):
        raise ValueError("Arguments must be strings without NUL characters")
    return result


def executable_path(value: str | os.PathLike | None) -> str | None:
    """Resolve an executable without starting it or probing hardware."""
    if not value:
        return None
    resolved = shutil.which(os.fspath(value))
    return str(Path(resolved).resolve()) if resolved else None


def unavailable(command: list[str], reason: str) -> dict:
    return {
        "command": command,
        "returncode": None,
        "stdout": "",
        "stderr": "",
        "status": "unavailable",
        "error": reason,
    }


def _text(value) -> str:
    return (
        value.decode("utf-8", errors="replace")
        if isinstance(value, bytes)
        else (value or "")
    )


def run_process(
    command: list[str], *, timeout: float = 60, cwd=None, wait: bool = True
) -> dict:
    """Run once; a launched process is not reported as a ready application."""
    if isinstance(timeout, bool) or not isinstance(timeout, (int, float)):
        raise ValueError("Timeout must be a positive finite number")
    if not math.isfinite(timeout) or timeout <= 0:
        raise ValueError("Timeout must be a positive finite number")
    command = arguments(command)
    if not command or not command[0]:
        raise ValueError("An executable is required")
    result = {
        "command": command,
        "returncode": None,
        "stdout": "",
        "stderr": "",
        "status": "failed",
    }
    try:
        if not wait:
            process = subprocess.Popen(
                command,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                cwd=cwd,
                shell=False,
            )
            result.update(status="started", pid=process.pid, readiness_verified=False)
            return result
        process = subprocess.run(
            command,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            errors="replace",
            timeout=timeout,
            cwd=cwd,
            shell=False,
            check=False,
        )
        result.update(
            returncode=process.returncode,
            stdout=process.stdout,
            stderr=process.stderr,
            status="succeeded" if process.returncode == 0 else "failed",
        )
        if process.returncode:
            result["error"] = (
                process.stderr.strip()
                or f"Process exited with code {process.returncode}"
            )
    except subprocess.TimeoutExpired as exc:
        result.update(
            status="timed_out",
            stdout=_text(exc.stdout),
            stderr=_text(exc.stderr),
            error=f"Process exceeded {timeout} seconds",
        )
    except FileNotFoundError as exc:
        result.update(status="unavailable", error=str(exc))
    except OSError as exc:
        result["error"] = str(exc)
    return result
