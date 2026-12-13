/* افحص أرضي — offline support: the app shell is kept on the device; fresh copies are fetched when online. */
var CACHE = 'ia-shell-v3';
var SHELL = ['app.html', 'login.html', 'manifest.webmanifest', 'assets/css/main.css', 'assets/css/app.css', 'assets/vendor/leaflet/leaflet.css', 'assets/vendor/leaflet/leaflet.js', 'assets/img/mark.svg',
  'assets/js/common.js', 'assets/js/geo.js', 'assets/js/field.js', 'assets/js/tiff.js', 'assets/js/checks.js', 'assets/js/hazards.js', 'assets/js/pmtiles.js', 'assets/js/more.js', 'assets/js/sats.js', 'assets/js/verdict.js', 'assets/js/lab.js', 'assets/js/relief.js', 'assets/js/artmap.js', 'assets/js/imagery.js', 'assets/js/app.js', 'assets/data/iq-adm.json'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') === 0) return;
  e.respondWith(fetch(e.request).then(function (r) { if (r.ok) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, cp); }); } return r; }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
