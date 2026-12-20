"""The offline builder must reject permissions other than optional recording."""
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
builder.validate_permissions(manifest("android.permission.RECORD_AUDIO"))
builder.validate_permissions(ET.parse(Path(__file__).parents[1] / "AndroidManifest.xml").getroot())
for tag in ("uses-permission", "uses-permission-sdk-23", "uses-permission-sdk-m"):
    for permission in ("android.permission.INTERNET", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.CAMERA", ""):
        try:
            builder.validate_permissions(manifest(permission, tag))
        except ValueError:
            pass
        else:
            raise AssertionError(f"Permission unexpectedly allowed: {tag} {permission}")
print("Offline builder microphone permission whitelist passed.")
