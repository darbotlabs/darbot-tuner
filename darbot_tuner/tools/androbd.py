"""Launch the real AndrOBD Android app or an explicitly supplied runnable JAR."""

import os
import shlex
import zipfile
from pathlib import Path

from .process_runner import arguments, executable_path, run_process, unavailable

# AndrOBD/androbd/build.gradle and src/main/AndroidManifest.xml.
ANDROID_COMPONENT = "com.fr3ts0n.ecu.gui.androbd/.MainActivity"


class AndrOBDRunner:
    """No build, installation, device connection, or launch occurs at construction."""

    def __init__(
        self,
        jar_path=None,
        *,
        mode=None,
        adb_path=None,
        java_path=None,
        device_serial=None,
        timeout=60,
    ):
        self.jar_path = jar_path or os.environ.get("ANDROBD_JAR_PATH")
        self.mode = mode or ("jar" if self.jar_path else "android")
        if self.mode not in {"android", "jar"}:
            raise ValueError("AndrOBD mode must be android or jar")
        self.adb_path = adb_path or os.environ.get("ADB_PATH", "adb")
        self.java_path = java_path or os.environ.get("JAVA_PATH", "java")
        self.device_serial = device_serial or os.environ.get("ANDROID_SERIAL")
        self.timeout = timeout

    def _adb_executable(self):
        executable = executable_path(self.adb_path)
        if executable or self.adb_path != "adb":
            return executable
        sdk_roots = [os.environ.get("ANDROID_HOME"), os.environ.get("ANDROID_SDK_ROOT")]
        if os.environ.get("LOCALAPPDATA"):
            sdk_roots.append(str(Path(os.environ["LOCALAPPDATA"]) / "Android" / "Sdk"))
        for sdk_root in sdk_roots:
            if sdk_root:
                executable = executable_path(
                    Path(sdk_root)
                    / "platform-tools"
                    / ("adb.exe" if os.name == "nt" else "adb")
                )
                if executable:
                    return executable
        return None

    def capabilities(self) -> dict:
        runner = (
            executable_path(self.java_path)
            if self.mode == "jar"
            else self._adb_executable()
        )
        reason = None
        if not runner:
            reason = (
                "Java executable not found"
                if self.mode == "jar"
                else "Android adb executable not found"
            )
        if self.mode == "jar":
            if not self.jar_path or not Path(self.jar_path).is_file():
                reason = "Configure ANDROBD_JAR_PATH with a real runnable JAR; no headless JAR is bundled"
            else:
                try:
                    with zipfile.ZipFile(self.jar_path) as archive:
                        manifest = archive.read("META-INF/MANIFEST.MF").decode("utf-8")
                        manifest = manifest.replace("\r\n", "\n").replace("\n ", "")
                        main = next(
                            (
                                line.split(":", 1)[1].strip()
                                for line in manifest.splitlines()
                                if line.lower().startswith("main-class:")
                            ),
                            "",
                        )
                        if (
                            not main
                            or main.replace(".", "/") + ".class"
                            not in archive.namelist()
                        ):
                            reason = "JAR has no packaged executable Main-Class"
                except (
                    OSError,
                    KeyError,
                    ValueError,
                    zipfile.BadZipFile,
                    UnicodeError,
                ) as exc:
                    reason = f"Cannot validate runnable JAR: {exc}"
        return {
            "available": reason is None,
            "reason": reason,
            "mode": self.mode,
            "executable": runner,
            "jar_path": str(self.jar_path) if self.jar_path else None,
            "component": ANDROID_COMPONENT,
            "device_serial": self.device_serial,
            "installation_verified": False,
            "vehicle_connection_verified": False,
            "requires_confirmation": True,
        }

    def run(self, args=None) -> dict:
        """Start Android activity with explicit extras; --help requests runner help."""
        supplied = arguments(args)
        capability = self.capabilities()
        runner = capability["executable"] or (
            self.java_path if self.mode == "jar" else self.adb_path
        )
        if self.mode == "jar":
            command = [runner, "-jar", str(self.jar_path or ""), *supplied]
        else:
            command = [runner]
            if self.device_serial:
                command.extend(["-s", self.device_serial])
            if supplied == ["--help"]:
                command.append("help")
            else:
                # adb forwards shell commands to Android's shell. Quote each
                # remote argument as well as avoiding a local shell.
                command.extend(
                    [
                        "shell",
                        shlex.join(
                            ["am", "start", "-W", "-n", ANDROID_COMPONENT, *supplied]
                        ),
                    ]
                )
        if not capability["available"]:
            return unavailable(command, capability["reason"])
        result = run_process(command, timeout=self.timeout)
        if self.mode == "android" and result["status"] == "succeeded":
            # Some Activity Manager failures leave adb's exit status at zero.
            output = result["stdout"] + "\n" + result["stderr"]
            if any(
                line.strip().startswith(("Error:", "Error type", "Exception occurred"))
                for line in output.splitlines()
            ):
                result.update(status="failed", error=output.strip())
        result["vehicle_connection_verified"] = False
        return result


def capabilities() -> dict:
    return AndrOBDRunner().capabilities()


def run_androbd(args=None) -> dict:
    return AndrOBDRunner().run(args)
