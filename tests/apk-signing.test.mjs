import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);

test('ein fehlender APK-Schlüssel wird bei Updates nicht stillschweigend ersetzt', () => {
  const temporary = mkdtempSync(join(tmpdir(), 'blitz-key-guard-'));
  try {
    const release = readFileSync(new URL('android/blitzblickzahlen/release.json', root));
    const missing = join(temporary, 'missing-signing');
    const result = spawnSync('python3', ['scripts/build-apk.py', '--sdk', join(temporary, 'missing-sdk'), '--signing-dir', missing], { cwd: root, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Existing release: restore the Google Drive backup/);
    assert.equal(existsSync(missing), false);
    assert.deepEqual(readFileSync(new URL('android/blitzblickzahlen/release.json', root)), release);
  } finally { rmSync(temporary, { recursive: true, force: true }); }
});

test('ein anderes oder beschädigtes Schlüsselbackup wird vor dem Wiederherstellen zurückgewiesen', () => {
  const temporary = mkdtempSync(join(tmpdir(), 'blitz-backup-guard-'));
  try {
    const wrong = join(temporary, 'wrong.zip');
    const target = join(temporary, 'restored-signing');
    writeFileSync(wrong, 'not the recorded private backup');
    const result = spawnSync('python3', ['scripts/restore-apk-signing.py', '--backup-file', wrong, '--signing-dir', target], { cwd: root, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Private backup checksum does not match/);
    assert.equal(existsSync(target), false);
  } finally { rmSync(temporary, { recursive: true, force: true }); }
});

test('ein weiterer Paketwechsel wird bei gewöhnlichen Updates vor dem Bauen abgelehnt', () => {
  const temporary = mkdtempSync(join(tmpdir(), 'rico-package-guard-'));
  try {
    const project = join(temporary, 'project');
    mkdirSync(join(project, 'scripts'), { recursive: true });
    mkdirSync(join(project, 'android/blitzblickzahlen'), { recursive: true });
    const signing = join(temporary, 'private-signing'); mkdirSync(signing);
    writeFileSync(join(signing, 'release.p12'), 'not a real key');
    writeFileSync(join(signing, 'password.txt'), 'test fixture');
    copyFileSync(new URL('../scripts/build-apk.py', import.meta.url), join(project, 'scripts/build-apk.py'));
    const config = JSON.parse(readFileSync(new URL('android/blitzblickzahlen/app.json', root), 'utf8'));
    writeFileSync(join(project, 'android/blitzblickzahlen/app.json'), JSON.stringify(config));
    writeFileSync(join(project, 'android/blitzblickzahlen/release.json'), JSON.stringify({ ...config, applicationId: 'de.example.other' }));
    const result = spawnSync('python3', ['scripts/build-apk.py', '--sdk', join(temporary, 'missing-sdk'), '--signing-dir', signing], { cwd: project, encoding: 'utf8' });
    assert.notEqual(result.status, 0); assert.match(result.stderr, /separate app requires --allow-new-application-id/);
    assert.equal(existsSync(join(project, '.android-build')), false);
  } finally { rmSync(temporary, { recursive: true, force: true }); }
});
