"""The builder allows optional recording and local sync, without WiFi/location/storage access."""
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
for permission in ("android.permission.RECORD_AUDIO", "android.permission.INTERNET", "android.permission.ACCESS_NETWORK_STATE"):
    builder.validate_permissions(manifest(permission))
builder.validate_permissions(ET.parse(Path(__file__).parents[1] / "AndroidManifest.xml").getroot())
for tag in ("uses-permission", "uses-permission-sdk-23", "uses-permission-sdk-m"):
    for permission in ("android.permission.ACCESS_WIFI_STATE", "android.permission.ACCESS_FINE_LOCATION", "android.permission.NEARBY_WIFI_DEVICES", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.CAMERA", ""):
        try:
            builder.validate_permissions(manifest(permission, tag))
        except ValueError:
            pass
        else:
            raise AssertionError(f"Permission unexpectedly allowed: {tag} {permission}")
print("Android microphone and local-sync network permission whitelist passed.")
