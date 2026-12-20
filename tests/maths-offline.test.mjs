import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

test('die vollständige Rechen-App samt Modulabhängigkeiten wird für den Offline-Start gespeichert und aus dem Cache geladen', async () => {
  const scope = 'https://example.test/blitzblickzahlen/';
  const source = readFileSync(new URL('../docs/blitzblickzahlen/service-worker.js', import.meta.url), 'utf8');
  const saved = new Map(), handlers = new Map();
  const cache = {
    async addAll(requests) {
      for (const request of requests) {
        const path = new URL(request.url).pathname.replace('/blitzblickzahlen/', '') || 'index.html';
        assert.ok(existsSync(new URL('../docs/blitzblickzahlen/' + path, import.meta.url)), path);
        saved.set(request.url, { offline: path });
      }
    },
    async match(url) { return saved.get(url); },
  };
  const self = { registration: { scope }, location: new URL(scope), addEventListener(name, callback) { handlers.set(name, callback); } };
  vm.runInNewContext(source, { self, URL, Request, caches: { open: async () => cache }, fetch: () => { throw new Error('Network unavailable in offline test'); } });
  let pending;
  handlers.get('install')({ waitUntil(promise) { pending = promise; } }); await pending;
  for (const file of ['index.html', 'styles.css', 'maths.css', 'app.js', 'maths.js', 'maths-ui.js', 'game.js', 'audio.js']) {
    let response;
    handlers.get('fetch')({ request: new Request(scope + file), respondWith(promise) { response = promise; } });
    assert.deepEqual(await response, { offline: file });
    // Every static module import is in the pre-cache too.
    if (file.endsWith('.js')) {
      const module = readFileSync(new URL('../docs/blitzblickzahlen/' + file, import.meta.url), 'utf8');
      for (const [, path] of module.matchAll(/from ['"](.+?)['"]/g)) assert.ok(saved.has(new URL(path, scope).href), path);
    }
  }
  const html = readFileSync(new URL('../docs/blitzblickzahlen/index.html', import.meta.url), 'utf8');
  for (const [, path] of html.matchAll(/(?:src|href)="(\.\/(?:[^"/]+\.(?:css|js|webmanifest)|icons\/[^" ]+))"/g)) assert.ok(saved.has(new URL(path, scope).href), path);
  for (const topic of ['split','bonds','plus','swap','fill','wall','minus','inverse','family','mix']) {
    const path = `icons/activities/${topic}.svg`;
    let response;
    handlers.get('fetch')({request:new Request(scope + path),respondWith(promise){response=promise;}});
    assert.deepEqual(await response,{offline:path});
  }
});
