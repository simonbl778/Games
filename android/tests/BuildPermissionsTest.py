"""Only local-sync networking is allowed; native speech and microphone access stay removed."""
import importlib.util
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("silben_android_builder", Path(__file__).parents[1] / "build.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def manifest(permission=None, tag="uses-permission"):
    root = ET.Element("manifest")
    if permission is not None:
        ET.SubElement(root, tag, {"{http://schemas.android.com/apk/res/android}name": permission})
    return root


builder.validate_permissions(manifest())
for permission in ("android.permission.INTERNET", "android.permission.ACCESS_NETWORK_STATE"):
    builder.validate_permissions(manifest(permission))
android = Path(__file__).parents[1]
current = ET.parse(android / "AndroidManifest.xml").getroot()
builder.validate_permissions(current)
ns = "{http://schemas.android.com/apk/res/android}"
assert not any(item.attrib.get(ns + "name") == "android.speech.RecognitionService"
               for item in current.findall("./queries/intent/action")), "Speech service query remains"
assert not any(item.attrib.get(ns + "name") == "android.hardware.microphone"
               for item in current.findall("uses-feature")), "Microphone declaration remains"
for source in (android / "src").rglob("*.java"):
    code = source.read_text()
    for removed in ("android.speech.", "SpeechRecognizer", "SilbenSpeech", "silben-speech", "RECORD_AUDIO"):
        assert removed not in code, f"Removed speech capability remains in {source.name}"
for removed in ("SpeechReader.java", "SpeechTiming.java"):
    assert not list((android / "src").rglob(removed)), "Removed speech implementation remains"
for tag in ("uses-permission", "uses-permission-sdk-23", "uses-permission-sdk-m"):
    for permission in ("android.permission.RECORD_AUDIO", "android.permission.ACCESS_WIFI_STATE", "android.permission.ACCESS_FINE_LOCATION", "android.permission.NEARBY_WIFI_DEVICES", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.CAMERA", ""):
        try:
            builder.validate_permissions(manifest(permission, tag))
        except ValueError:
            pass
        else:
            raise AssertionError(f"Permission unexpectedly allowed: {tag} {permission}")
print("Android local-sync permission whitelist and native speech removal passed.")
