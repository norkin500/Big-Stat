/* =====================================================
   ОФЛАЙН: «сначала сеть, потом кэш».
   Есть связь: берём свежий файл (ждём не дольше 3 секунд)
   и кладём копию в кэш. Связи нет: берём копию из кэша.
   Старых и новых файлов вперемешку не бывает, версии
   вручную менять не нужно.
   При первой установке в кэш кладутся все файлы,
   перечисленные в index.html (script, link).
   ===================================================== */

const CACHE = 'basket-tracker';
const WAIT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const html = await (await fetch('./index.html', { cache: 'no-cache' })).text();
    const files = new Set(['./', './index.html']);
    const re = /(?:src|href)="([^"#?:]+\.(?:js|css|json|png))"/g;
    let m;
    while ((m = re.exec(html))) files.add('./' + m[1]);
    await Promise.all(Array.from(files).map(async (f) => {
      try {
        const res = await fetch(f, { cache: 'no-cache' });
        if (res.ok) await cache.put(f, res);
      } catch (e) {}
    }));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetchWithTimeout(req.url, WAIT_MS);
    if (res.ok) cache.put(req.url, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(req.url, { ignoreSearch: true });
    if (hit) return hit;
    throw e;
  }
}

function fetchWithTimeout(url, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    fetch(url, { cache: 'no-cache' }).then(
      (res) => { clearTimeout(timer); resolve(res); },
      (err) => { clearTimeout(timer); reject(err); });
  });
}
