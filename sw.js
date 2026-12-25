/* Keeps the whole tutorial on this device, so that it opens without a network.
   pages.py fills in VERSION and FILES; each entry is [path, bytes, sha256]. */
'use strict';
var VERSION = '4f6227a719';
var FILES = [
  ["./", 10576080, "624c61278ab0cde6a62cb4af7506470fd8d063911c3a1ebe6c6012640dbc9530"],
  ["demos.js", 602434, "01eb74ebc977829dbcb5479214800dd2702adf80fc386454caf987be1a66d011"],
  ["library.js", 161706, "ddfda4be22105120bcc23ba140489fd096fa4c235a66b9d1dc66c4a860a6773f"],
  ["data.js", 54116, "6de6d9dd32df2bbd7c3c664b19cf4e3114eb56c12c90ef45de79665beff97471"],
  ["style.css", 37624, "a97c48eedd1faad2d68cd2c10a1df9f940787a06cf3ade4dfb1298f64d850ea6"],
  ["app.js", 31780, "4f1ea63a640537246dfb9bd7bfd58d6a723008c61ac6641ea6843c44cc749bd1"],
  ["icon-512.png", 10775, "23edceb0138da166be15fa269a1668ae11d361d58cc49c40bf1c10c62c67c255"],
  ["icon-192.png", 7558, "0d66b8249217ee61b3dc1bd2154efb13aff0eb50f1f2f0243f3a4ae2e0c1d688"],
  ["icon-180.png", 7387, "1817cf9e8afb6c7abf23da0ae4cf9765c2215a8fffd3a4c97d3fca14b9951854"],
  ["offline.js", 5964, "a405019c943e4c354db8819085bc99ae89e6570257f1d34afac4fd469b04f80e"],
  ["manifest.webmanifest", 422, "038cc7dc4d77afc861316c55136422ed5d683237f773559952e8042c62ccf671"]
];
var PREFIX = 'llm-tutorial-';   // other sites of the same account share this origin, so only touch our own caches
var CACHE = PREFIX + VERSION;

function at(path) { return new URL(path, self.registration.scope).href; }

async function sha256(buffer) {
  var digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return Array.from(digest, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

// true only if the stored copy is, byte for byte, the file of this version
async function stored(cache, file) {
  var hit = await cache.match(at(file[0]));
  return !!hit && await sha256(await hit.arrayBuffer()) === file[2];
}

async function tell(message) {
  var pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  pages.forEach(function (page) { page.postMessage(message); });
}

// Fetches what is missing. Files that are already here stay, so a broken connection costs nothing twice.
async function fill() {
  var cache = await caches.open(CACHE);
  for (var i = 0; i < FILES.length; i += 1) {
    var file = FILES[i];
    if (!await stored(cache, file)) {
      // 'reload' goes past the browser's own cache; the hash keeps files of two versions from mixing
      var answer = await fetch(at(file[0]), { cache: 'reload' });
      if (!answer.ok) throw new Error(file[0] + ': HTTP ' + answer.status);
      var body = await answer.arrayBuffer();
      if (await sha256(body) !== file[2]) throw new Error(file[0] + ': not the file of version ' + VERSION);
      await cache.put(at(file[0]), new Response(body, { headers: { 'Content-Type': answer.headers.get('Content-Type') || 'application/octet-stream' } }));
    }
    await tell({ kind: 'saving', version: VERSION, done: i + 1, total: FILES.length });
  }
}

// the same, and the page is told why it stopped
async function fillOrSay() {
  try { await fill(); } catch (e) { await tell({ kind: 'stopped', why: String(e && e.message || e) }); throw e; }
}

async function report(port) {
  var cache = await caches.open(CACHE);
  var have = 0;
  for (var i = 0; i < FILES.length; i += 1) if (await stored(cache, FILES[i])) have += 1;
  port.postMessage({ version: VERSION, have: have, total: FILES.length });
}

self.addEventListener('install', function (e) { e.waitUntil(fillOrSay()); });

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var names = await caches.keys();
    await Promise.all(names.filter(function (n) { return n.indexOf(PREFIX) === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', function (e) {
  if (e.data === 'use') self.skipWaiting();
  if (e.data === 'check') e.waitUntil(report(e.ports[0]));
  if (e.data === 'fill') e.waitUntil(fillOrSay().catch(function () { /* report() counts what is still missing */ }).then(function () { return report(e.ports[0]); }));
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  var scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== scope.origin || url.pathname.indexOf(scope.pathname) !== 0) return;
  var path = url.pathname.slice(scope.pathname.length);
  if (path === 'index.html') path = '';
  e.respondWith((async function () {
    var hit = await (await caches.open(CACHE)).match(at(path || './'));
    return hit || fetch(e.request);
  })());
});
