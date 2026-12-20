#!/usr/bin/env python3
"""Check that the downloadable APK contains the current game and matches its release record."""
import hashlib
import json
import os
from pathlib import Path
import struct
import subprocess
import xml.etree.ElementTree as ET
import zipfile

root = Path(__file__).resolve().parents[1]
release = json.loads((root / 'android/blitzblickzahlen/release.json').read_text())
config = json.loads((root / 'android/blitzblickzahlen/app.json').read_text())
backup = json.loads((root / 'android/blitzblickzahlen/signing-backup.json').read_text())
for field in ['applicationId', 'versionName', 'versionCode', 'minSdk', 'targetSdk', 'displayName']:
    assert release[field] == config[field], f'Release configuration differs: {field}'
assert config['applicationId'] == backup['applicationId'], 'Backup reference uses a different application ID'
manifest = ET.parse(root / 'android/blitzblickzahlen/AndroidManifest.xml').getroot()
android = '{http://schemas.android.com/apk/res/android}'
assert manifest.get('package') == config['applicationId'], 'Manifest package differs'
assert manifest.find('application').get(android + 'label') == config['displayName'], 'App label differs'
provider = manifest.find('application/provider')
assert provider.get(android + 'authorities') == config['applicationId'] + '.apk', 'Sharing provider must belong to this package'
assert release['certificateSha256'] == backup['certificateSha256'], 'APK identity differs from its private backup'
apk_path = root / release['apk']
assert hashlib.sha256(apk_path.read_bytes()).hexdigest() == release['sha256'], 'APK checksum differs'
assert apk_path.stat().st_size == release['sizeBytes'], 'APK size differs'
zip_path = root / release['zip']
assert hashlib.sha256(zip_path.read_bytes()).hexdigest() == release['zipSha256'], 'ZIP checksum differs'
with zipfile.ZipFile(zip_path) as package:
    assert set(package.namelist()) == {apk_path.name, apk_path.name + '.sha256', 'INSTALLATION.txt'}
    assert package.read(apk_path.name) == apk_path.read_bytes(), 'ZIP contains a different APK'
    assert package.read('INSTALLATION.txt') == (root / 'android/blitzblickzahlen/INSTALLATION.txt').read_bytes()
with zipfile.ZipFile(apk_path) as apk:
    names = set(apk.namelist())
    assert {'AndroidManifest.xml', 'classes.dex', 'resources.arsc'} <= names
    assert not any(name.endswith(('.p12', '.jks', '.keystore')) for name in names)
    assert not any(name.endswith('password.txt') or 'signaturschluessel' in name.lower() or 'schluessel-privat' in name.lower() for name in names)
    # Android 11+ rejects compressed or unaligned resource tables for modern targets.
    resource = apk.getinfo('resources.arsc')
    assert resource.compress_type == zipfile.ZIP_STORED, 'Resource table must be uncompressed'
    with apk_path.open('rb') as binary:
        binary.seek(resource.header_offset)
        header = binary.read(30)
        name_length, extra_length = struct.unpack_from('<HH', header, 26)
    assert (resource.header_offset + 30 + name_length + extra_length) % 4 == 0, 'Resource table must be aligned'
    dex = apk.read('classes.dex')
    for component in manifest.findall('application/activity') + manifest.findall('application/provider'):
        name = component.get(android + 'name')
        qualified = config['applicationId'] + name if name.startswith('.') else name
        assert ('L' + qualified.replace('.', '/') + ';').encode() in dex, f'Missing Android component: {qualified}'
    game = root / 'docs/blitzblickzahlen'
    for path in game.rglob('*'):
        if not path.is_file(): continue
        relative = path.relative_to(game).as_posix()
        assert apk.read('assets/web/blitzblickzahlen/' + relative) == path.read_bytes(), f'Stale APK asset: {relative}'
        assert hashlib.sha256(path.read_bytes()).hexdigest() == release['bundledGameFiles'][relative]
sdk = Path(os.environ.get('ANDROID_SDK_ROOT', '/workspace/android-sdk'))
tools = sdk / 'build-tools/35.0.0'
if (tools / 'aapt').exists():
    badging = subprocess.check_output([str(tools / 'aapt'), 'dump', 'badging', str(apk_path)], text=True)
    for value in [f"name='{config['applicationId']}'", f"versionCode='{config['versionCode']}'", f"versionName='{config['versionName']}'", f"application-label:'{config['displayName']}'"]:
        assert value in badging, f'Compiled Android package differs: {value}'
print('APK checksum, required files and all bundled game assets verified.')
