/* Increase VERSION whenever any shipped game file changes. */
const VERSION = '1.15.3';
const CACHE_PREFIX = `silbengenerator:${self.registration.scope}:`;
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const ASSETS = [
  './', './index.html', './styles.css', './app.js', './config.js', './curriculum.js', './practice.js', './audio.js', './native-script.js', './generator.js', './reading-generator.js', './reading-plan.js', './lexicon/word-guard.js', './lexicon/SOURCE.txt', './lexicon/CC-BY-SA-4.0.txt', './reading-units.js', './words.js', './presentation.js', './school-script.js', './typography.js',
  './fonts/FibelNord.ttf', './fonts/FibelNord-OFL.txt', './fonts/school-outlines.js', './fonts/SilbenLA.ttf', './fonts/SilbenVA.ttf', './fonts/LPPL.txt',
  './learning-history.js', './learning-ui.js', './reading-sync.js', './auto-reading.js', './speech-assessment.js', './speech-feedback.js', './video-reward.js', './media/six-seven.mp4', './media/six-seven-preview.jpg', './media/SOURCE.txt',
  './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png',
  './icons/icon-512.png', './icons/maskable-512.png'
];
const absolute = (path) => new URL(path, self.registration.scope).href;
const expectedUrls = new Set(ASSETS.map(absolute));

self.addEventListener('install', (event) => {
  // Installation only succeeds after the complete app has been saved.
  // Existing clients keep their version until the user accepts the update.
  event.waitUntil(caches.open(CACHE_NAME).then((cache) =>
    cache.addAll(ASSETS.map((path) => new Request(absolute(path), { cache: 'reload' })))
  ));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  url.search = '';
  url.hash = '';
  if (!expectedUrls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(url.href);
    if(cached&&event.request.headers.has('Range'))return rangedResponse(cached,event.request.headers.get('Range'));
    return cached || fetch(event.request);
  })());
});

/** Video players request byte ranges even when the complete clip is cached. */
async function rangedResponse(response,range){
  const blob=await response.blob(),length=blob.size;
  const match=/^bytes=(\d*)-(\d*)$/.exec(range||'');
  let start=0,end=length-1;
  if(match&&(match[1]||match[2])){
    if(match[1]){start=Number(match[1]);if(match[2])end=Number(match[2]);}
    else start=Math.max(0,length-Number(match[2]));
  }else start=length;
  end=Math.min(end,length-1);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=length||end<start){
    return new Response(null,{status:416,headers:{'Content-Range':`bytes */${length}`}});
  }
  return new Response(blob.slice(start,end+1),{status:206,headers:{
    'Content-Type':response.headers.get('Content-Type')||'application/octet-stream',
    'Content-Range':`bytes ${start}-${end}/${length}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'
  }});
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
  if (event.data?.type === 'OFFLINE_STATUS') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      const present = await Promise.all(ASSETS.map((asset) => cache.match(absolute(asset))));
      if (present.every(Boolean)) event.source?.postMessage({ type: 'OFFLINE_READY' });
    })());
  }
});
