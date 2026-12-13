/* افحص أرضي — field tools: my location, coordinates in any format (decimal, DMS, UTM), length and width,
   measuring by walking with the phone, area uncertainty, and the official Iraqi administrative units. */
(function () {
  'use strict';
  var IA = window.IA, G = window.GEO, L = window.L;
  var t = IA.t, F = IA.fmt, esc = IA.esc;
  var FD = window.FIELD = {};
  var rad = Math.PI / 180;

  /* ------------------------------------------------------------ UTM on WGS84 (Snyder, Map Projections — A Working Manual, USGS PP 1395) */
  var a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996;
  FD.zoneOf = function (lon) { return Math.floor((lon + 180) / 6) + 1; };
  FD.toUTM = function (lat, lon, zone) {
    zone = zone || FD.zoneOf(lon);
    var l0 = ((zone - 1) * 6 - 180 + 3) * rad, ph = lat * rad, la = lon * rad;
    var N = a / Math.sqrt(1 - e2 * Math.sin(ph) * Math.sin(ph)), T = Math.tan(ph) * Math.tan(ph), Cc = ep2 * Math.cos(ph) * Math.cos(ph), A = Math.cos(ph) * (la - l0);
    var M = a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256) * ph - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 * e2 * e2 / 1024) * Math.sin(2 * ph) + (15 * e2 * e2 / 256 + 45 * e2 * e2 * e2 / 1024) * Math.sin(4 * ph) - (35 * e2 * e2 * e2 / 3072) * Math.sin(6 * ph));
    var x = k0 * N * (A + (1 - T + Cc) * A * A * A / 6 + (5 - 18 * T + T * T + 72 * Cc - 58 * ep2) * Math.pow(A, 5) / 120) + 500000;
    var y = k0 * (M + N * Math.tan(ph) * (A * A / 2 + (5 - T + 9 * Cc + 4 * Cc * Cc) * Math.pow(A, 4) / 24 + (61 - 58 * T + T * T + 600 * Cc - 330 * ep2) * Math.pow(A, 6) / 720));
    if (lat < 0) y += 10000000;
    return { e: x, n: y, zone: zone, south: lat < 0 };
  };
  FD.fromUTM = function (E, Nn, zone, south) {
    var x = E - 500000, y = south ? Nn - 10000000 : Nn, l0 = ((zone - 1) * 6 - 180 + 3) * rad;
    var M = y / k0, mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256)), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    var p1 = mu + (3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu) + (151 * Math.pow(e1, 3) / 96) * Math.sin(6 * mu) + (1097 * Math.pow(e1, 4) / 512) * Math.sin(8 * mu);
    var N1 = a / Math.sqrt(1 - e2 * Math.sin(p1) * Math.sin(p1)), T1 = Math.tan(p1) * Math.tan(p1), C1 = ep2 * Math.cos(p1) * Math.cos(p1), R1 = a * (1 - e2) / Math.pow(1 - e2 * Math.sin(p1) * Math.sin(p1), 1.5), D = x / (N1 * k0);
    var lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Math.pow(D, 4) / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Math.pow(D, 6) / 720);
    var lon = l0 + (D - (1 + 2 * T1 + C1) * Math.pow(D, 3) / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Math.pow(D, 5) / 120) / Math.cos(p1);
    return [lat / rad, lon / rad];
  };

  /* ------------------------------------------------------------ coordinates in any common format */
  function norm(s) {
    var ar = '٠١٢٣٤٥٦٧٨٩', fa = '۰۱۲۳۴۵۶۷۸۹';
    return String(s || '').replace(/[٠-٩]/g, function (c) { return ar.indexOf(c); }).replace(/[۰-۹]/g, function (c) { return fa.indexOf(c); }).replace(/٫/g, '.').replace(/،/g, ',').replace(/[′’]/g, "'").replace(/[″”]/g, '"');
  }
  function dms(str) { /* 33°18'54.2"N  or 33 18 54.2 N */
    var m = str.match(/(-?\d+(?:\.\d+)?)\s*[°d:\s]\s*(\d+(?:\.\d+)?)?\s*['m:\s]?\s*(\d+(?:\.\d+)?)?\s*["s]?\s*([NSEWشجقغ])?/i); if (!m) return null;
    var v = Math.abs(+m[1]) + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600, h = (m[4] || '').toUpperCase();
    if (+m[1] < 0 || h === 'S' || h === 'W' || h === 'ج' || h === 'غ') v = -v;
    return { v: v, h: h };
  }
  /* returns { pts: [[lat,lon]...], kind: 'dd'|'dms'|'utm', zone } */
  FD.parse = function (txt, defZone) {
    var lines = norm(txt).split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean), out = [], kind = '', zone = defZone || 38;
    lines.forEach(function (l) {
      var zm = l.match(/^\s*(\d{1,2})\s*([C-HJ-NP-X])?\s+/i); /* "38S 445123 3685432" or "38 445123 3685432" */
      var nums = (l.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      var big = nums.filter(function (n) { return Math.abs(n) > 1000; });
      if (/[°'"]/.test(l)) big = [];
      if (big.length >= 2) { /* UTM: easting 100000–900000, northing 0–10000000 */
        var z = zm && +zm[1] <= 60 && nums[0] === +zm[1] ? +zm[1] : zone, E = big[0], N = big[1];
        if (E > 1000000 && N < 1000000) { var tmp = E; E = N; N = tmp; }
        var south = zm && zm[2] ? 'CDEFGHJKLM'.indexOf(zm[2].toUpperCase()) >= 0 : false; /* latitude bands C–M are south of the equator */
        out.push(FD.fromUTM(E, N, z, south)); kind = 'utm'; zone = z; return;
      }
      if (/[°'"]/.test(l) || /\d\s*[NSEW]\b/i.test(l)) {
        var parts = l.split(/[,;\t]|(?<=[NSEWnsew])\s+/).filter(function (p) { return /\d/.test(p); });
        if (parts.length >= 2) { var p = dms(parts[0]), q = dms(parts[1]); if (p && q) { var la = p.v, lo = q.v; if (/[EW]/i.test(p.h) || Math.abs(la) > 90) { la = q.v; lo = p.v; } out.push([la, lo]); kind = 'dms'; } }
        return;
      }
      if (nums.length >= 2) { var x = nums[0], y = nums[1]; if (Math.abs(x) > 90 && Math.abs(y) <= 90) { var s = x; x = y; y = s; } if (Math.abs(x) <= 90 && Math.abs(y) <= 180) { out.push([x, y]); kind = kind || 'dd'; } }
    });
    return { pts: out, kind: kind, zone: zone };
  };

  /* ------------------------------------------------------------ dimensions in a local metric plane */
  /* ground metres: UTM grid coordinates divided by the point scale factor k ≈ k0·(1 + x²/2R²) (Snyder) */
  function local(ring) {
    var c = G.centroid(ring), z = FD.zoneOf(c[1]), u0 = FD.toUTM(c[0], c[1], z), x = (u0.e - 500000) / 6371000, k = k0 * (1 + x * x / 2);
    return ring.map(function (p) { var u = FD.toUTM(p[0], p[1], z); return [(u.e - u0.e) / k, (u.n - u0.n) / k]; });
  }
  function shoelace(P) { var s = 0; for (var i = 0; i < P.length; i++) { var p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; }
  FD.area = function (ring) { return ring.length >= 3 ? shoelace(local(ring)) : 0; };
  FD.dims = function (ring) {
    var P = local(ring), n = P.length, sides = [];
    for (var i = 0; i < n; i++) sides.push(Math.hypot(P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1]));
    /* minimum-area enclosing rectangle: one side of it lies on a side of the convex hull */
    var H = hull(P), best = null;
    for (var j = 0; j < H.length; j++) {
      var p = H[j], q = H[(j + 1) % H.length], ux = q[0] - p[0], uy = q[1] - p[1], len = Math.hypot(ux, uy); if (!len) continue; ux /= len; uy /= len;
      var mn1 = 1e18, mx1 = -1e18, mn2 = 1e18, mx2 = -1e18;
      H.forEach(function (r) { var a1 = r[0] * ux + r[1] * uy, a2 = -r[0] * uy + r[1] * ux; mn1 = Math.min(mn1, a1); mx1 = Math.max(mx1, a1); mn2 = Math.min(mn2, a2); mx2 = Math.max(mx2, a2); });
      var w1 = mx1 - mn1, w2 = mx2 - mn2; if (!best || w1 * w2 < best.a) best = { a: w1 * w2, L: Math.max(w1, w2), W: Math.min(w1, w2), az: (Math.atan2(w1 >= w2 ? ux : -uy, w1 >= w2 ? uy : ux) / rad + 360) % 180 };
    }
    var res = { sides: sides, perimeter: sides.reduce(function (s, x) { return s + x; }, 0), area: shoelace(P), rect: best };
    if (n === 4) { res.len = (sides[0] + sides[2]) / 2; res.wid = (sides[1] + sides[3]) / 2; if (res.wid > res.len) { var s = res.len; res.len = res.wid; res.wid = s; } }
    else if (best) { res.len = best.L; res.wid = best.W; }
    res.angles = []; for (var k = 0; k < n; k++) { var A = P[(k - 1 + n) % n], B = P[k], Cq = P[(k + 1) % n], v1 = [A[0] - B[0], A[1] - B[1]], v2 = [Cq[0] - B[0], Cq[1] - B[1]]; res.angles.push(Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]) || 1)))) / rad); }
    return res;
  };
  function hull(P) {
    var pts = P.slice().sort(function (p, q) { return p[0] - q[0] || p[1] - q[1]; }), cr = function (o, a2, b) { return (a2[0] - o[0]) * (b[1] - o[1]) - (a2[1] - o[1]) * (b[0] - o[0]); }, lo = [], up = [];
    pts.forEach(function (p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
    pts.slice().reverse().forEach(function (p) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); });
    up.pop(); lo.pop(); return lo.concat(up);
  }
  /* area standard deviation when each corner has an independent horizontal error of sigma metres per axis:
     A = ½ Σ x_i (y_{i+1} − y_{i−1})  ⇒  σ_A = (σ/2)·√Σ |P_{i+1} − P_{i−1}|²  (first-order error propagation) */
  FD.areaSigma = function (ring, sig) {
    var P = local(ring), n = P.length, s = 0; for (var i = 0; i < n; i++) { var A = P[(i + 1) % n], B = P[(i - 1 + n) % n]; s += (A[0] - B[0]) * (A[0] - B[0]) + (A[1] - B[1]) * (A[1] - B[1]); }
    return sig / 2 * Math.sqrt(s);
  };
  FD.utmText = function (p) { var u = FD.toUTM(p[0], p[1]); return u.zone + (p[0] >= 0 ? 'N' : 'S') + ' ' + u.e.toFixed(1) + ' E  ' + u.n.toFixed(1) + ' N'; };
  FD.dmsText = function (v, pos, neg) { var s = v < 0 ? neg : pos; v = Math.abs(v); var d = Math.floor(v), m = Math.floor((v - d) * 60), sc = ((v - d) * 60 - m) * 60; if (sc >= 59.995) { sc = 0; m++; } if (m === 60) { m = 0; d++; } return d + '°' + String(m).padStart(2, '0') + "'" + sc.toFixed(2).padStart(5, '0') + '"' + s; };

  /* ------------------------------------------------------------ exports (CSV, KML, GeoJSON) */
  FD.download = function (name, text, type) { var b = new Blob([text], { type: type || 'text/plain' }), u = URL.createObjectURL(b), x = document.createElement('a'); x.href = u; x.download = name; document.body.appendChild(x); x.click(); setTimeout(function () { URL.revokeObjectURL(u); x.remove(); }, 500); };
  FD.exportCSV = function (ring, name) { return '\ufeffpoint,latitude,longitude,utm_zone,easting,northing\n' + ring.map(function (p, i) { var u = FD.toUTM(p[0], p[1]); return [i + 1, p[0].toFixed(7), p[1].toFixed(7), u.zone + 'N', u.e.toFixed(2), u.n.toFixed(2)].join(','); }).join('\n') + '\n'; };
  FD.exportKML = function (ring, name) { var c = ring.concat([ring[0]]).map(function (p) { return p[1].toFixed(7) + ',' + p[0].toFixed(7) + ',0'; }).join(' '); return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>' + esc(name) + '</name><Polygon><outerBoundaryIs><LinearRing><coordinates>' + c + '</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>\n'; };
  FD.exportGeoJSON = function (ring, name) { return JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: name, area_m2: Math.round(G.area(ring)) }, geometry: { type: 'Polygon', coordinates: [ring.concat([ring[0]]).map(function (p) { return [+p[1].toFixed(7), +p[0].toFixed(7)]; })] } }] }); };

  /* ------------------------------------------------------------ official administrative units (Iraq Central Statistics Office & OCHA, via geoBoundaries) */
  var ADM = null, admP = null;
  FD.adm = function () { if (!admP) admP = fetch('assets/data/iq-adm.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { ADM = j; j.adm2.forEach(function (d) { var s = 90, n = -90, w = 180, e = -180; d.g.forEach(function (poly) { poly[0].forEach(function (p) { w = Math.min(w, p[0]); e = Math.max(e, p[0]); s = Math.min(s, p[1]); n = Math.max(n, p[1]); }); }); d.bb = [s, n, w, e]; }); return j; }); return admP; };
  function inRing(x, y, ring) { var c = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) { var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c; } return c; }
  FD.whereIs = function (lat, lon) {
    return FD.adm().then(function (j) {
      for (var i = 0; i < j.adm2.length; i++) { var d = j.adm2[i]; if (lat < d.bb[0] || lat > d.bb[1] || lon < d.bb[2] || lon > d.bb[3]) continue;
        if (d.g.some(function (poly) { return inRing(lon, lat, poly[0]) && !poly.slice(1).some(function (h) { return inRing(lon, lat, h); }); })) return { district: d.ar, districtEn: d.en, gov: d.gov }; }
      return null;
    });
  };
  /* sub-district (nahiya) and neighbourhood from OpenStreetMap, when mapped there */
  FD.osmUnits = function (lat, lon) {
    var C = window.CHECKS; if (!C || !C._overpass) return Promise.resolve([]);
    var q = '[out:json][timeout:25];is_in(' + lat.toFixed(5) + ',' + lon.toFixed(5) + ')->.a;area.a["boundary"="administrative"]["admin_level"~"^(5|6|7|8|9|10)$"];out tags;';
    return C._overpass(q).then(function (j) { return (j.elements || []).map(function (e) { var g = e.tags || {}; return { lvl: +g.admin_level, name: g['name:ar'] || g.name || '' }; }).filter(function (x) { return x.name; }).sort(function (x, y) { return x.lvl - y.lvl; }); }).catch(function () { return []; });
  };
  FD.admLayer = function (map) {
    var grp = L.layerGroup(), dl = L.layerGroup(), gl = L.layerGroup(), dlab = L.layerGroup(), glab = L.layerGroup();
    FD.adm().then(function (j) {
      j.adm2.forEach(function (d) { L.polygon(d.g.map(function (poly) { return poly.map(function (r) { return r.map(function (p) { return [p[1], p[0]]; }); }); }), { color: '#fff', weight: 1, opacity: 0.75, dashArray: '4 4', fill: false, interactive: false }).addTo(dl);
        L.marker(d.lp, { interactive: false, icon: L.divIcon({ className: 'adm-lb d', html: '<span>' + esc(t(d.ar, d.en)) + '</span>', iconSize: [0, 0] }) }).addTo(dlab); });
      j.adm1.forEach(function (g) { g.lines.forEach(function (ln) { L.polyline(ln, { color: '#FFD166', weight: 2.4, opacity: 0.95, interactive: false }).addTo(gl); });
        L.marker(g.lp, { interactive: false, icon: L.divIcon({ className: 'adm-lb g', html: '<span>' + esc(t(g.ar, g.en)) + '</span>', iconSize: [0, 0] }) }).addTo(glab); });
      grp.addLayer(dl); grp.addLayer(gl); zoomed();
    }).catch(function () {});
    function zoomed() { if (!grp._map) return; var z = grp._map.getZoom(); if (z >= 8) { grp.addLayer(dlab); } else grp.removeLayer(dlab); if (z <= 9) grp.addLayer(glab); else grp.removeLayer(glab); }
    grp.on('add', function () { map.on('zoomend', zoomed); zoomed(); }); grp.on('remove', function () { map.off('zoomend', zoomed); });
    return grp;
  };

  /* ------------------------------------------------------------ my location */
  var me = { watch: null, dot: null, acc: null, last: null, follow: true };
  FD.locate = function (map, onFix) {
    if (!navigator.geolocation) { IA.toast(t('هذا الجهاز لا يدعم تحديد الموقع.', 'This device has no location service.'), 'bad'); return; }
    if (me.watch != null) { navigator.geolocation.clearWatch(me.watch); me.watch = null; if (me.dot) map.removeLayer(me.dot); if (me.acc) map.removeLayer(me.acc); me.dot = me.acc = null; return false; }
    me.follow = true;
    me.watch = navigator.geolocation.watchPosition(function (p) {
      var ll = [p.coords.latitude, p.coords.longitude], ac = p.coords.accuracy; me.last = { ll: ll, acc: ac, t: p.timestamp };
      if (!me.dot) { me.acc = L.circle(ll, { radius: ac, color: '#2F80ED', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(map); me.dot = L.circleMarker(ll, { radius: 7, color: '#fff', weight: 2.5, fillColor: '#2F80ED', fillOpacity: 1 }).addTo(map); map.setView(ll, Math.max(map.getZoom(), 18)); }
      else { me.dot.setLatLng(ll); me.acc.setLatLng(ll).setRadius(ac); }
      me.dot.bindTooltip(t('أنت هنا · دقة ±', 'You are here · accuracy ±') + F(ac, 0) + t(' م', ' m'), { direction: 'top' });
      if (onFix) onFix(me.last);
    }, function (e) { if (e.code === 3) return; IA.toast(e.code === 1 ? t('اسمح للتطبيق باستخدام موقعك من إعدادات المتصفح.', 'Allow the app to use your location in the browser settings.') : t('تعذّر تحديد الموقع: ', 'Location failed: ') + e.message, 'bad'); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    return true;
  };
  FD.lastFix = function () { return me.last; };

  /* ------------------------------------------------------------ measuring by walking */
  var W = null;
  FD.walk = {
    active: function () { return !!W; },
    start: function (map, mode, opt, ui) {
      if (!navigator.geolocation) return IA.toast(t('هذا الجهاز لا يدعم تحديد الموقع.', 'This device has no location service.'), 'bad');
      W = { mode: mode, maxAcc: opt.maxAcc || 10, hold: opt.hold || 30, corners: [], track: [], buf: null, ui: ui, map: map, line: L.polyline([], { color: '#2F80ED', weight: 3 }).addTo(map), pts: L.layerGroup().addTo(map), walked: 0, lock: null };
      try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { if (W) W.lock = l; }).catch(function () {}); } catch (e) {}
      W.watch = navigator.geolocation.watchPosition(onWalkFix, function (e) { if (e.code === 3) return; ui.msg(e.code === 1 ? t('اسمح للتطبيق باستخدام موقعك من إعدادات المتصفح.', 'Allow the app to use your location in the browser settings.') : t('تعذّر تحديد الموقع: ', 'Location failed: ') + (e.message || t('لا إشارة', 'no signal'))); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
      ui.msg(mode === 'corner' ? t('قف عند الزاوية الأولى ثم اضغط «ثبّت الزاوية».', 'Stand at the first corner, then press «Fix corner».') : t('امشِ على حدود القطعة. تُسجّل النقاط كلما تحركت مترين.', 'Walk the plot boundary. A point is recorded every 2 m you move.'));
    },
    fixCorner: function () { if (!W || W.buf) return; W.buf = { fixes: [], t0: Date.now() }; W.ui.msg(t('ابقَ ثابتًا… أجمع القراءات', 'Hold still… collecting readings')); },
    undo: function () { if (!W) return; if (W.mode === 'corner') W.corners.pop(); else W.track.splice(-5); redraw(); },
    finish: function () {
      if (!W) return null; navigator.geolocation.clearWatch(W.watch); try { if (W.lock) W.lock.release(); } catch (e) {}
      var ring, sig;
      if (W.mode === 'corner') { ring = W.corners.map(function (c) { return c.ll; }); sig = W.corners.length ? med(W.corners.map(function (c) { return c.sig; })) : 0; }
      else { ring = simplify(W.track.map(function (p) { return p.ll; }), 1.0); sig = W.track.length ? med(W.track.map(function (p) { return p.acc; })) / Math.SQRT2 : 0; }
      W.map.removeLayer(W.line); W.map.removeLayer(W.pts); var out = { ring: ring, sigma: sig, mode: W.mode, n: W.mode === 'corner' ? W.corners.length : W.track.length }; W = null; return out;
    },
    cancel: function () { if (!W) return; navigator.geolocation.clearWatch(W.watch); try { if (W.lock) W.lock.release(); } catch (e) {} W.map.removeLayer(W.line); W.map.removeLayer(W.pts); W = null; }
  };
  function med(a) { var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; }
  function onWalkFix(p) {
    if (!W) return; var ll = [p.coords.latitude, p.coords.longitude], ac = p.coords.accuracy, ui = W.ui;
    ui.acc(ac, ac <= W.maxAcc);
    if (W.mode === 'corner') {
      if (!W.buf) return;
      if (ac <= W.maxAcc) W.buf.fixes.push({ ll: ll, acc: ac });
      var el = (Date.now() - W.buf.t0) / 1000; ui.msg(t('ابقَ ثابتًا… ', 'Hold still… ') + Math.max(0, Math.ceil(W.hold - el)) + t(' ث · قراءات صالحة: ', ' s · good readings: ') + W.buf.fixes.length);
      if (el >= W.hold) {
        var fx = W.buf.fixes; W.buf = null;
        if (fx.length < 3) { ui.msg(t('القراءات الصالحة قليلة (الإشارة ضعيفة). ابتعد عن الجدران والأشجار وأعد التثبيت.', 'Too few good readings (weak signal). Move away from walls and trees and fix again.')); return; }
        var sw = 0, la = 0, lo = 0; fx.forEach(function (f) { var w = 1 / (f.acc * f.acc); sw += w; la += f.ll[0] * w; lo += f.ll[1] * w; }); la /= sw; lo /= sw;
        var spread = Math.sqrt(fx.reduce(function (s, f) { var d = G.dist(f.ll, [la, lo]); return s + d * d; }, 0) / fx.length);
        /* the reported accuracy is a 68 % radius; per-axis sigma ≈ radius/√2. Readings taken seconds apart share most of their error, so averaging is not credited with reducing it. */
        var sig = Math.max(med(fx.map(function (f) { return f.acc; })) / Math.SQRT2, spread / Math.SQRT2);
        W.corners.push({ ll: [la, lo], sig: sig, n: fx.length }); redraw();
        ui.msg(t('ثُبّتت الزاوية ', 'Corner ') + W.corners.length + t(' (±', ' fixed (±') + F(sig * Math.SQRT2, 1) + t(' م). اذهب إلى الزاوية التالية.', ' m). Go to the next corner.'));
      }
    } else {
      if (ac > W.maxAcc) return;
      var lastP = W.track[W.track.length - 1];
      if (!lastP || G.dist(lastP.ll, ll) >= 2) { if (lastP) W.walked += G.dist(lastP.ll, ll); W.track.push({ ll: ll, acc: ac }); redraw(); ui.msg(t('مشيت ', 'Walked ') + F(W.walked, 0) + t(' م · نقاط: ', ' m · points: ') + W.track.length); }
    }
  }
  function redraw() {
    var pts = W.mode === 'corner' ? W.corners.map(function (c) { return c.ll; }) : W.track.map(function (p) { return p.ll; });
    W.line.setLatLngs(pts.length > 2 ? pts.concat([pts[0]]) : pts); W.pts.clearLayers();
    if (W.mode === 'corner') W.corners.forEach(function (c, i) { L.circle(c.ll, { radius: c.sig * Math.SQRT2, color: '#2F80ED', weight: 1, fillOpacity: 0.15, interactive: false }).addTo(W.pts); L.marker(c.ll, { icon: L.divIcon({ className: '', html: '<div class="pin" style="background:#2F80ED">' + (i + 1) + '</div>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(W.pts); });
    W.ui.count(pts.length, pts.length >= 3 ? G.area(pts) : 0);
  }
  function simplify(pts, tol) { /* Douglas–Peucker in metres */
    if (pts.length < 4) return pts; var keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    (function dp(i, j) { var mx = 0, k = -1; for (var m = i + 1; m < j; m++) { var d = G.segDist(pts[m], pts[i], pts[j]); if (d > mx) { mx = d; k = m; } } if (mx > tol && k > 0) { keep[k] = 1; dp(i, k); dp(k, j); } })(0, pts.length - 1);
    var out = pts.filter(function (_, i) { return keep[i]; }); if (out.length > 3 && G.dist(out[0], out[out.length - 1]) < 3) out.pop(); return out;
  }
})();
