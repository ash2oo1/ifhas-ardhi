/* افحص أرضي — geometry and satellite-archive helpers. window.GEO */
(function (w) {
  'use strict';
  var G = w.GEO = {}, R = 6378137, rad = Math.PI / 180;

  /* ring = [[lat, lon], ...] (open ring) */
  G.area = function (ring) { /* m², spherical excess on the WGS84 sphere */
    if (!ring || ring.length < 3) return 0; var s = 0, n = ring.length;
    for (var i = 0; i < n; i++) { var p1 = ring[i], p2 = ring[(i + 1) % n]; s += (p2[1] - p1[1]) * rad * (2 + Math.sin(p1[0] * rad) + Math.sin(p2[0] * rad)); }
    return Math.abs(s * R * R / 2);
  };
  G.dist = function (a, b) { /* metres between [lat, lon] */
    var dLa = (b[0] - a[0]) * rad, dLo = (b[1] - a[1]) * rad, x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  };
  G.perimeter = function (ring) { var s = 0; for (var i = 0; i < ring.length; i++) s += G.dist(ring[i], ring[(i + 1) % ring.length]); return s; };
  G.centroid = function (ring) {
    var a = 0, x = 0, y = 0, n = ring.length;
    for (var i = 0; i < n; i++) { var p = ring[i], q = ring[(i + 1) % n], f = p[1] * q[0] - q[1] * p[0]; a += f; x += (p[1] + q[1]) * f; y += (p[0] + q[0]) * f; }
    if (Math.abs(a) < 1e-14) { var la = 0, lo = 0; ring.forEach(function (p) { la += p[0]; lo += p[1]; }); return [la / n, lo / n]; }
    return [y / (3 * a), x / (3 * a)];
  };
  G.bbox = function (ring, padM) {
    var s = 90, n = -90, wv = 180, e = -180; ring.forEach(function (p) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); wv = Math.min(wv, p[1]); e = Math.max(e, p[1]); });
    var lat = (s + n) / 2, dLa = (padM || 0) / 110574, dLo = (padM || 0) / (111320 * Math.cos(lat * rad));
    return { s: s - dLa, n: n + dLa, w: wv - dLo, e: e + dLo };
  };
  G.boxAround = function (c, halfM) { var dLa = halfM / 110574, dLo = halfM / (111320 * Math.cos(c[0] * rad)); return { s: c[0] - dLa, n: c[0] + dLa, w: c[1] - dLo, e: c[1] + dLo }; };
  G.inPoly = function (lat, lon, ring) {
    var c = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var yi = ring[i][0], xi = ring[i][1], yj = ring[j][0], xj = ring[j][1];
      if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) c = !c;
    } return c;
  };
  G.offset = function (c, bearingDeg, m) { /* point at a distance and bearing */
    var b = bearingDeg * rad, d = m / R, la = c[0] * rad, lo = c[1] * rad;
    var la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    var lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    return [la2 / rad, lo2 / rad];
  };
  G.segDist = function (p, a, b) { /* metres from p to segment ab (local plane) */
    var k = 111320 * Math.cos(p[0] * rad), ax = (a[1] - p[1]) * k, ay = (a[0] - p[0]) * 110574, bx = (b[1] - p[1]) * k, by = (b[0] - p[0]) * 110574;
    var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
    return Math.hypot(ax + t * dx, ay + t * dy);
  };
  /* parse "lat, lon" lines (decimal degrees, Arabic or Latin digits) */
  G.parseCoords = function (txt) {
    var ar = '٠١٢٣٤٥٦٧٨٩', out = [];
    String(txt || '').replace(/[٠-٩]/g, function (c) { return ar.indexOf(c); }).replace(/٫/g, '.').replace(/،/g, ',').split(/\n+/).forEach(function (l) {
      var m = l.match(/(-?\d+(?:\.\d+)?)\s*[, ;\t]\s*(-?\d+(?:\.\d+)?)/); if (!m) return;
      var a = +m[1], b = +m[2]; if (Math.abs(a) > 90 && Math.abs(b) <= 90) { var t = a; a = b; b = t; }
      if (Math.abs(a) <= 90 && Math.abs(b) <= 180) out.push([a, b]);
    });
    return out;
  };

  /* ------------------------------------------------------------ open Earth-observation archive (STAC catalogue + image service) */
  var PC = G.PC = 'https://planetarycomputer.microsoft.com/api/';
  function ff(url, opt, n) {
    n = n || 0;
    return fetch(url, opt).then(function (r) {
      if (r.ok) return r;
      if ((r.status === 429 || r.status >= 500) && n < 3) return new Promise(function (res) { setTimeout(res, 1500 * (n + 1) + Math.random() * 600); }).then(function () { return ff(url, opt, n + 1); });
      throw new Error('HTTP ' + r.status);
    });
  }
  G.ff = ff;
  G.search = function (col, b, dt, limit, query) {
    var body = { collections: [col], intersects: { type: 'Polygon', coordinates: [[[b.w, b.s], [b.e, b.s], [b.e, b.n], [b.w, b.n], [b.w, b.s]]] }, limit: limit || 50 };
    if (dt) body.datetime = dt[0] + '/' + dt[1];
    if (query) body.query = query;
    return ff(PC + 'stac/v1/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); }).then(function (j) { return j.features || []; });
  };
  G.bboxUrl = function (b, col, id, q, ms) {
    return PC + 'data/v1/item/bbox/' + [b.w, b.s, b.e, b.n].map(function (v) { return v.toFixed(6); }).join(',') + '.png?collection=' + col + '&item=' + encodeURIComponent(id) + '&max_size=' + (ms || 512) + q;
  };
  G.pixels = function (url) {
    return ff(url).then(function (r) { return r.blob(); }).then(function (bl) { return createImageBitmap(bl); }).then(function (bm) {
      var c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; var g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(bm, 0, 0);
      return g.getImageData(0, 0, c.width, c.height);
    });
  };
  /* a single-band layer over box b: value per pixel (0..255) and validity, mosaicking up to 4 scenes */
  G.layer = function (col, b, dt, q, ms) {
    return G.search(col, b, dt, 20).then(function (items) {
      if (!items.length) return null;
      var use = items.slice(0, 4), out = null, ok = null;
      return use.reduce(function (p, it, k) {
        return p.then(function () {
          if (ok && ok.every(Boolean)) return;
          return G.pixels(G.bboxUrl(b, col, it.id, q, ms)).then(function (im) {
            if (!out) { out = { w: im.width, h: im.height, v: new Uint8Array(im.width * im.height), ok: new Uint8Array(im.width * im.height), b: b, date: it.properties && (it.properties.datetime || it.properties.start_datetime) }; ok = out.ok; }
            var n = out.w * out.h, D = im.data; if (im.width !== out.w) return;
            for (var i = 0; i < n; i++) { if (ok[i] || D[4 * i + 3] <= 127) continue; out.v[i] = D[4 * i]; ok[i] = 1; }
          }).catch(function (e) { if (!k) throw e; });
        });
      }, Promise.resolve()).then(function () { return out; });
    });
  };
  /* a true-colour Landsat image of box b for a given year (dry season, least cloudy scene, Landsat 5 preferred before 2012) */
  G.landsatYear = function (b, y) {
    var mss = y < 1984, col = mss ? 'landsat-c2-l1' : 'landsat-c2-l2', span = mss ? 2 : 1;
    /* the early archive over Iraq is sparse, so the search widens to neighbouring years and keeps the closest clear scene */
    return G.search(col, b, [(y - span) + '-01-01T00:00:00Z', (y + span) + '-12-31T23:59:59Z'], 200).then(function (items) {
      items = items.filter(function (it) { var c = it.properties['eo:cloud_cover']; return c == null || c <= 25; });
      var full = items.filter(function (it) { var g = it.geometry, c = (b.w + b.e) / 2, la = (b.s + b.n) / 2; if (!g || g.type !== 'Polygon') return true; return G.inPoly(la, c, g.coordinates[0].map(function (p) { return [p[1], p[0]]; })); });
      var pref = function (it) { var p = it.properties.platform || ''; return mss ? 0 : y < 2012 ? (p === 'landsat-5' || p === 'landsat-4' ? 0 : 1) : (p === 'landsat-7' ? 1 : 0); };
      var dy = function (it) { var d = new Date(it.properties.datetime), m = d.getUTCMonth(); return Math.abs(d.getUTCFullYear() - y) * 2 + (m < 3 || m > 10 ? 1 : 0); };
      full.sort(function (a, c) { return dy(a) - dy(c) || pref(a) - pref(c) || (a.properties['eo:cloud_cover'] || 0) - (c.properties['eo:cloud_cover'] || 0); });
      var it = full[0]; if (!it) return null;
      var qs = mss ? '&expression=' + encodeURIComponent('red;green;0.45*green+0.4*red') + '&asset_as_band=true&nodata=0&rescale=0,170' : '&assets=red&assets=green&assets=blue&nodata=0&rescale=7300,19500&color_formula=' + encodeURIComponent('Gamma RGB 1.25 Saturation 1.2');
      var url = G.bboxUrl(b, col, it.id, qs, 900);
      return { url: url, date: String(it.properties.datetime).slice(0, 10), sat: it.properties.platform, cloud: it.properties['eo:cloud_cover'], mss: mss };
    });
  };
  /* lat/lon of pixel i in a layer */
  G.pxLatLon = function (L, i) { var x = i % L.w, y = Math.floor(i / L.w); return [L.b.n - (y + 0.5) * (L.b.n - L.b.s) / L.h, L.b.w + (x + 0.5) * (L.b.e - L.b.w) / L.w]; };
})(window);
