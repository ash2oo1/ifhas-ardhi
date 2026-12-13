/* افحص أرضي — elevation and relief: Copernicus DEM (or your own DEM), contour lines, cross-section profiles,
   a 3D model you can turn, slope, and the difference between two elevation models (rise or subsidence). */
(function () {
  'use strict';
  var IA = window.IA, G = window.GEO, L = window.L, T = window.TIFF, FD = window.FIELD, C = window.CHECKS;
  var t = IA.t, F = IA.fmt, esc = IA.esc, $ = IA.$, $$ = IA.$$;
  var RL = window.RELIEF = {};
  var map, getRing, hint, D = null, D2 = null, cLayer = null, pLayer = null, dLayer = null, prof = null;

  RL.init = function (m, gr, h) { map = m; getRing = gr; hint = h; render(); };
  RL.reset = function () { D = D2 = null; clear(); render(); };
  function clear() { [cLayer, pLayer, dLayer].forEach(function (l) { if (l) map.removeLayer(l); }); cLayer = pLayer = dLayer = null; prof = null; }
  function render() {
    var box = $('#reliefBox'); if (!box) return;
    box.innerHTML = '<div class="row-btns"><button class="btn sm primary" id="rlLoad">' + t('حمّل الارتفاعات حول القطعة', 'Load the elevations around the plot') + '</button><label class="btn sm" style="cursor:pointer">' + t('أو ارفع نموذج ارتفاع (GeoTIFF)', 'Or upload an elevation model (GeoTIFF)') + '<input type="file" id="rlFile" accept=".tif,.tiff" hidden></label></div><div id="rlOut"></div>';
    $('#rlLoad').onclick = function () { load(null); };
    $('#rlFile').onchange = function () { if (this.files[0]) load(this.files[0]); };
    if (D) out();
  }
  function bboxFor(ring) { var a = FD.area(ring); return G.bbox(ring, Math.max(150, Math.sqrt(a) * 1.5)); }

  /* ------------------------------------------------------------ elevation grids */
  function copdem(b, n) {
    return G.search('cop-dem-glo-30', b, null, 8).then(function (items) {
      if (!items.length) throw new Error(t('نموذج الارتفاع لا يغطي الموقع.', 'The elevation model does not cover this place.'));
      var Z = null;
      return items.reduce(function (p, it) { return p.then(function () {
        if (Z && !Z.some(isNaN)) return;
        var url = G.bboxUrl(b, 'cop-dem-glo-30', it.id, '&assets=data&resampling=bilinear', n).replace('.png?', '.tif?');
        return G.ff(url).then(function (r) { return r.arrayBuffer(); }).then(function (buf) { return T.open(T.bufferSource(buf)); }).then(function (img) { return img.readWindow(0, 0, 0, img.width, img.height, 1).then(function (r) {
          if (!Z) Z = { w: r.w, h: r.h, z: new Float32Array(r.w * r.h).fill(NaN) };
          if (r.w !== Z.w || r.h !== Z.h) return; for (var i = 0; i < r.data.length; i++) { var v = r.data[i]; if (isNaN(Z.z[i]) && !isNaN(v) && v > -500 && v < 9000) Z.z[i] = v; }
        }); });
      }); }, Promise.resolve()).then(function () {
        if (!Z) throw new Error('DEM');
        /* the 30 m cells are few over a small area: interpolate bilinearly onto a finer grid so contours and the 3D model are smooth (no new detail is created) */
        var k = Math.max(1, Math.floor(120 / Math.max(Z.w, Z.h))), w = Z.w * k, h = Z.h * k, z = new Float32Array(w * h);
        for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var v = bil(Z.z, Z.w, Z.h, (x + 0.5) / k - 0.5, (y + 0.5) / k - 0.5); z[y * w + x] = isNaN(v) ? Z.z[Math.min(Z.h - 1, Math.floor(y / k)) * Z.w + Math.min(Z.w - 1, Math.floor(x / k))] : v; }
        return { w: w, h: h, z: z, b: b, src: 'Copernicus DEM GLO-30', q: 0, cells: Z.w * Z.h };
      });
    }).catch(function () { /* fallback: 8-bit PNG rescaled to the local range */
      return C._dem(b, n).then(function (L0) { return { w: L0.w, h: L0.h, z: L0.z, b: b, src: 'Copernicus DEM GLO-30', q: (L0.hi - L0.lo) / 255 }; });
    });
  }
  function fromFile(file, b, n) {
    return T.open(T.fileSource(file)).then(function (img) {
      if (!img.geo.ok || !T.supported(img.geo.epsg)) throw new Error(t('الملف بلا نظام إحداثيات مدعوم (WGS84 أو UTM).', 'The file has no supported coordinate system (WGS84 or UTM).'));
      var lat = (b.s + b.n) / 2, Wm = (b.e - b.w) * 111320 * Math.cos(lat * Math.PI / 180), Hm = (b.n - b.s) * 110574, pm = T.pixelMetres(img), res = Math.max(pm[0], Math.max(Wm, Hm) / n), w = Math.max(2, Math.round(Wm / res)), h = Math.max(2, Math.round(Hm / res));
      var xs = [], ys = []; for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var m = T.fromLatLon(img.geo.epsg, b.n - (y + 0.5) / h * (b.n - b.s), b.w + (x + 0.5) / w * (b.e - b.w)), p = img.toPixel(m[0], m[1]); xs.push(p[0] - 0.5); ys.push(p[1] - 0.5); }
      var x0 = Math.floor(Math.min.apply(0, xs)), y0 = Math.floor(Math.min.apply(0, ys)), x1 = Math.ceil(Math.max.apply(0, xs)) + 2, y1 = Math.ceil(Math.max.apply(0, ys)) + 2;
      return img.readWindow(0, x0, y0, x1, y1, 1).then(function (r) {
        if (!r.w || !r.h) throw new Error(t('النموذج المرفوع لا يغطي القطعة.', 'The uploaded model does not cover the plot.'));
        var z = new Float32Array(w * h); for (var k = 0; k < w * h; k++) z[k] = bil(r.data, r.w, r.h, xs[k] - r.x0, ys[k] - r.y0);
        return { w: w, h: h, z: z, b: b, src: file.name, q: 0 };
      });
    });
  }
  function bil(A, w, h, x, y) { if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return NaN; var x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = x - x0, fy = y - y0; return A[y0 * w + x0] * (1 - fx) * (1 - fy) + A[y0 * w + x1] * fx * (1 - fy) + A[y1 * w + x0] * (1 - fx) * fy + A[y1 * w + x1] * fx * fy; }
  function load(file) {
    var ring = getRing(); if (ring.length < 3) return IA.toast(t('حدّد القطعة أولًا.', 'Mark the plot first.'), 'bad');
    var b = bboxFor(ring), o = $('#rlOut'); o.innerHTML = '<span class="spin"></span> ' + t('أحمّل الارتفاعات…', 'Loading elevations…');
    (file ? fromFile(file, b, 220) : copdem(b, 200)).then(function (d) { D = d; D.ring = ring.slice(); D2 = null; derive(D); clear(); out(); contours(true); })
      .catch(function (e) { o.innerHTML = '<p class="small">' + esc(e.message) + '</p>'; });
  }
  /* slope (Horn 1981), statistics inside the plot */
  function derive(d) {
    var w = d.w, h = d.h, lat = (d.b.s + d.b.n) / 2, dx = (d.b.e - d.b.w) / w * 111320 * Math.cos(lat * Math.PI / 180), dy = (d.b.n - d.b.s) / h * 110574, z = d.z;
    d.dx = dx; d.dy = dy; d.slope = new Float32Array(w * h).fill(NaN); d.asp = new Float32Array(w * h).fill(NaN);
    var Z = function (x, y) { x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(h - 1, y)); return z[y * w + x]; };
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var gx = ((Z(x + 1, y - 1) + 2 * Z(x + 1, y) + Z(x + 1, y + 1)) - (Z(x - 1, y - 1) + 2 * Z(x - 1, y) + Z(x - 1, y + 1))) / (8 * dx);
      var gy = ((Z(x - 1, y + 1) + 2 * Z(x, y + 1) + Z(x + 1, y + 1)) - (Z(x - 1, y - 1) + 2 * Z(x, y - 1) + Z(x + 1, y - 1))) / (8 * dy);
      d.slope[y * w + x] = Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI; d.asp[y * w + x] = (Math.atan2(-gx, gy) * 180 / Math.PI + 360) % 360; /* downslope direction, from north */
    }
    var inP = [], sl = [], as = [0, 0]; for (var k = 0; k < w * h; k++) { var la = d.b.n - ((k / w | 0) + 0.5) / h * (d.b.n - d.b.s), lo = d.b.w + (k % w + 0.5) / w * (d.b.e - d.b.w); if (!isNaN(z[k]) && G.inPoly(la, lo, d.ring)) { inP.push(z[k]); sl.push(d.slope[k]); as[0] += Math.sin(d.asp[k] * Math.PI / 180); as[1] += Math.cos(d.asp[k] * Math.PI / 180); } }
    if (!inP.length) { var c = G.centroid(d.ring), ci = cellOf(d, c[0], c[1]); inP = [z[ci]]; sl = [d.slope[ci]]; }
    var all = []; for (var j = 0; j < z.length; j++) if (!isNaN(z[j])) all.push(z[j]);
    d.st = { min: Math.min.apply(0, inP), max: Math.max.apply(0, inP), mean: inP.reduce(function (s, v) { return s + v; }, 0) / inP.length, slope: sl.reduce(function (s, v) { return s + v; }, 0) / sl.length, slopeMax: Math.max.apply(0, sl), asp: (Math.atan2(as[0], as[1]) * 180 / Math.PI + 360) % 360, n: inP.length, amin: Math.min.apply(0, all), amax: Math.max.apply(0, all) };
  }
  function cellOf(d, la, lo) { var x = Math.floor((lo - d.b.w) / (d.b.e - d.b.w) * d.w), y = Math.floor((d.b.n - la) / (d.b.n - d.b.s) * d.h); return Math.max(0, Math.min(d.h - 1, y)) * d.w + Math.max(0, Math.min(d.w - 1, x)); }
  function zAt(d, la, lo) { return bil(d.z, d.w, d.h, (lo - d.b.w) / (d.b.e - d.b.w) * d.w - 0.5, (d.b.n - la) / (d.b.n - d.b.s) * d.h - 0.5); }
  var DIR = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'], DIRE = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  function out() {
    var s = D.st, o = $('#rlOut'), di = Math.round(s.asp / 45) % 8;
    o.innerHTML = '<div class="kv"><div><span>' + t('الارتفاع داخل القطعة', 'Elevation inside the plot') + '</span><span class="num">' + F(s.min, 1) + ' – ' + F(s.max, 1) + t(' م (المعدل ', ' m (mean ') + F(s.mean, 1) + ')</span></div><div><span>' + t('فرق المنسوب داخل القطعة', 'Height difference inside the plot') + '</span><span class="num">' + F(s.max - s.min, 1) + t(' م', ' m') + '</span></div><div><span>' + t('الميل', 'Slope') + '</span><span class="num">' + t('معدل ', 'mean ') + F(s.slope, 1) + '° · ' + t('أقصى ', 'max ') + F(s.slopeMax, 1) + '°</span></div><div><span>' + t('اتجاه انحدار السطح', 'Surface slopes toward') + '</span><span>' + t(DIR[di], DIRE[di]) + '</span></div><div><span>' + t('المصدر', 'Source') + '</span><span class="ltr small">' + esc(D.src) + (D.q ? ' · ' + t('دقة القراءة ', 'reading step ') + F(D.q, 2) + ' m' : '') + '</span></div></div>' +
      (D.src.indexOf('Copernicus') === 0 ? '<p class="small mute" style="margin:0">' + t('خلية النموذج 30 م تقريبًا، فهو يصف تضاريس المنطقة حول القطعة لا تفاصيلها الصغيرة. لقياس منسوب القطعة نفسها بالسنتيمتر يلزم مسح ميداني أو نموذج من طائرة مسيّرة (ارفعه بالزر أعلاه).', 'The model cell is about 30 m, so it describes the terrain around the plot, not its small details. Centimetre levels of the plot itself need a field survey or a drone model (upload it with the button above).') + '</p>' : '') +
      '<div class="row-btns"><button class="btn sm" id="rlCon">' + t('خطوط الكنتور', 'Contour lines') + '</button><button class="btn sm" id="rlPro">' + t('مقطع عرضي', 'Cross-section') + '</button><button class="btn sm" id="rl3d">' + t('مجسم ثلاثي الأبعاد', '3D model') + '</button><label class="btn sm" style="cursor:pointer">' + t('قارن بنموذج آخر', 'Compare with another model') + '<input type="file" id="rlCmp" accept=".tif,.tiff" hidden></label></div><div id="rlView"></div>';
    $('#rlCon').onclick = function () { contours(!cLayer); };
    $('#rlPro').onclick = startProfile;
    $('#rl3d').onclick = view3d;
    $('#rlCmp').onchange = function () { if (this.files[0]) compare(this.files[0]); };
  }

  /* ------------------------------------------------------------ contours by marching squares */
  function niceStep(r) { var raw = r / 10, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
  function contours(on) {
    if (cLayer) { map.removeLayer(cLayer); cLayer = null; } if (!on || !D) return;
    var d = D, step = Math.max(niceStep(d.st.amax - d.st.amin), d.q ? d.q * 2 : 0.25), w = d.w, h = d.h, z = d.z;
    var ll = function (x, y) { return [d.b.n - (y + 0.5) / h * (d.b.n - d.b.s), d.b.w + (x + 0.5) / w * (d.b.e - d.b.w)]; };
    cLayer = L.layerGroup();
    for (var lv = Math.ceil(d.st.amin / step) * step; lv <= d.st.amax; lv += step) {
      var segs = [];
      for (var y = 0; y < h - 1; y++) for (var x = 0; x < w - 1; x++) {
        var a = z[y * w + x], b = z[y * w + x + 1], c = z[(y + 1) * w + x + 1], e = z[(y + 1) * w + x]; if (isNaN(a + b + c + e)) continue;
        var idx = (a >= lv ? 8 : 0) | (b >= lv ? 4 : 0) | (c >= lv ? 2 : 0) | (e >= lv ? 1 : 0); if (idx === 0 || idx === 15) continue;
        var P = { t: [x + (lv - a) / (b - a), y], r: [x + 1, y + (lv - b) / (c - b)], b: [x + (lv - e) / (c - e), y + 1], l: [x, y + (lv - a) / (e - a)] };
        var tab = { 1: ['l', 'b'], 2: ['b', 'r'], 3: ['l', 'r'], 4: ['t', 'r'], 5: ['l', 't', 'b', 'r'], 6: ['t', 'b'], 7: ['l', 't'], 8: ['l', 't'], 9: ['t', 'b'], 10: ['l', 'b', 't', 'r'], 11: ['t', 'r'], 12: ['l', 'r'], 13: ['b', 'r'], 14: ['l', 'b'] }[idx];
        for (var k = 0; k < tab.length; k += 2) segs.push([ll(P[tab[k]][0], P[tab[k]][1]), ll(P[tab[k + 1]][0], P[tab[k + 1]][1])]);
      }
      var major = Math.abs(lv / (step * 5) - Math.round(lv / (step * 5))) < 1e-6;
      if (segs.length) { L.polyline(segs, { color: major ? '#FFE08A' : '#FFF6D5', weight: major ? 2 : 1, opacity: 0.9, interactive: false }).addTo(cLayer);
        if (major) { var mid = segs[Math.floor(segs.length / 2)][0]; L.marker(mid, { interactive: false, icon: L.divIcon({ className: 'adm-lb c', html: '<span>' + F(lv, step < 1 ? 1 : 0) + '</span>', iconSize: [0, 0] }) }).addTo(cLayer); } }
    }
    cLayer.addTo(map); map.fitBounds([[d.b.s, d.b.w], [d.b.n, d.b.e]]);
    IA.toast(t('الفاصل الكنتوري ', 'Contour interval ') + F(step, step < 1 ? 2 : 0) + t(' م · الخطوط الأعرض كل ', ' m · thicker lines every ') + F(step * 5, step < 1 ? 1 : 0) + t(' م', ' m'), 'ok');
  }

  /* ------------------------------------------------------------ profile between two points */
  function startProfile() { prof = { pts: [] }; hint(t('انقر نقطة البداية ثم نقطة النهاية على الخريطة. (أو اضغط «مقطع عرضي» مرة ثانية لمقطع عبر القطعة)', 'Click the start and then the end on the map. (Or press «Cross-section» again for a section across the plot)')); if ($('#rlPro').dataset.again === '1') { var r = D.ring, dm = FD.dims(r), c = G.centroid(r), L2 = dm.len / 2 + 60, az = dm.rect ? dm.rect.az : 0; prof.pts = [G.offset(c, az + 180, L2), G.offset(c, az, L2)]; $('#rlPro').dataset.again = ''; hint(''); return drawProfile(); } $('#rlPro').dataset.again = '1'; }
  RL.onClick = function (e) {
    if (!prof || !D) return false; prof.pts.push([e.latlng.lat, e.latlng.lng]); $('#rlPro').dataset.again = '';
    if (prof.pts.length === 2) { hint(''); drawProfile(); } return true;
  };
  function drawProfile() {
    var a = prof.pts[0], b = prof.pts[1], N = 160, Ld = G.dist(a, b), pts = [];
    for (var i = 0; i <= N; i++) { var f = i / N, la = a[0] + (b[0] - a[0]) * f, lo = a[1] + (b[1] - a[1]) * f; pts.push([f * Ld, zAt(D, la, lo), G.inPoly(la, lo, D.ring)]); }
    prof = null;
    if (pLayer) map.removeLayer(pLayer); pLayer = L.layerGroup([L.polyline([a, b], { color: '#E07A3F', weight: 3, dashArray: '6 5' }), L.circleMarker(a, { radius: 5, color: '#fff', fillColor: '#E07A3F', fillOpacity: 1 }).bindTooltip('A', { permanent: true }), L.circleMarker(b, { radius: 5, color: '#fff', fillColor: '#E07A3F', fillOpacity: 1 }).bindTooltip('B', { permanent: true })]).addTo(map);
    var ok = pts.filter(function (p) { return !isNaN(p[1]); }); if (!ok.length) return;
    var zmin = Math.min.apply(0, ok.map(function (p) { return p[1]; })), zmax = Math.max.apply(0, ok.map(function (p) { return p[1]; })), pad = Math.max(1, (zmax - zmin) * 0.15); zmin -= pad; zmax += pad;
    var W = 560, H = 220, l = 46, r = 12, tp = 12, bt = 30, X = function (d) { return l + d / Ld * (W - l - r); }, Y = function (z) { return tp + (1 - (z - zmin) / (zmax - zmin)) * (H - tp - bt); };
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" font-size="11" font-family="Manrope,sans-serif">';
    var plotSpan = pts.filter(function (p) { return p[2]; }); if (plotSpan.length) svg += '<rect x="' + X(plotSpan[0][0]) + '" y="' + tp + '" width="' + (X(plotSpan[plotSpan.length - 1][0]) - X(plotSpan[0][0])) + '" height="' + (H - tp - bt) + '" fill="#E07A3F" opacity="0.15"/>';
    for (var g = 0; g <= 4; g++) { var zz = zmin + (zmax - zmin) * g / 4; svg += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(zz) + '" y2="' + Y(zz) + '" stroke="#999" stroke-opacity="0.3"/><text x="' + (l - 4) + '" y="' + (Y(zz) + 4) + '" text-anchor="end">' + zz.toFixed(zmax - zmin < 10 ? 1 : 0) + '</text>'; }
    for (var g2 = 0; g2 <= 4; g2++) { var dd = Ld * g2 / 4; svg += '<text x="' + X(dd) + '" y="' + (H - 12) + '" text-anchor="middle">' + Math.round(dd) + ' m</text>'; }
    svg += '<path d="M' + ok.map(function (p) { return X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); }).join('L') + 'L' + X(ok[ok.length - 1][0]) + ',' + (H - bt) + 'L' + X(ok[0][0]) + ',' + (H - bt) + 'Z" fill="#2E7D5B" fill-opacity="0.25" stroke="#2E7D5B" stroke-width="2"/>';
    svg += '<text x="' + l + '" y="' + (H - 1) + '">A</text><text x="' + (W - r) + '" y="' + (H - 1) + '" text-anchor="end">B</text></svg>';
    var maxS = 0; for (var k = 1; k < ok.length; k++) maxS = Math.max(maxS, Math.abs(ok[k][1] - ok[k - 1][1]) / (ok[k][0] - ok[k - 1][0] || 1));
    $('#rlView').innerHTML = '<b style="font-size:14px">' + t('المقطع العرضي', 'Cross-section') + '</b><div class="svgbox" dir="ltr">' + svg + '</div><p class="small mute" style="margin:0">' + t('الطول ', 'Length ') + F(Ld, 0) + t(' م · فرق المنسوب ', ' m · height difference ') + F(zmax - zmin - 2 * pad, 1) + t(' م · أشد انحدار ', ' m · steepest ') + F(maxS * 100, 1) + ' % · ' + t('المنطقة البرتقالية = القطعة', 'orange band = the plot') + '</p><div class="row-btns"><button class="btn sm" id="pfCsv">' + t('نزّل نقاط المقطع (CSV)', 'Download the section points (CSV)') + '</button></div>';
    $('#pfCsv').onclick = function () { FD.download('profile.csv', 'distance_m,elevation_m\n' + ok.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(2); }).join('\n') + '\n', 'text/csv'); };
  }

  /* ------------------------------------------------------------ 3D model (canvas, painter's algorithm, Lambert shading) */
  function view3d() {
    var v = $('#rlView'); v.innerHTML = '<b style="font-size:14px">' + t('المجسم ثلاثي الأبعاد', '3D model') + '</b><canvas id="c3d" style="width:100%;height:340px;border-radius:12px;background:#0f1a15;touch-action:none;cursor:grab"></canvas><div class="row-btns"><label class="small" style="display:flex;gap:6px;align-items:center">' + t('المبالغة الرأسية', 'Vertical exaggeration') + ' <input type="range" id="vx3" min="1" max="30" value="' + Math.min(30, Math.max(2, Math.round(D.w * D.dx / 8 / Math.max(1, D.st.amax - D.st.amin)))) + '"> <b class="num" id="vx3v"></b>×</label><span class="small mute">' + t('اسحب لتدوير المجسم', 'Drag to turn the model') + '</span></div>';
    var cv = $('#c3d'), dpr = Math.min(2, window.devicePixelRatio || 1), st = { az: 225, el: 35 }, n = Math.min(90, D.w), m = Math.min(90, D.h);
    var sx = D.w / n, sy = D.h / m, Zg = [], cx = n / 2, cy = m / 2, unit = D.dx * sx;
    for (var j = 0; j < m; j++) for (var i = 0; i < n; i++) Zg.push(bil(D.z, D.w, D.h, i * sx + sx / 2 - 0.5, j * sy + sy / 2 - 0.5));
    var ringG = D.ring.concat([D.ring[0]]).map(function (p) { return [(p[1] - D.b.w) / (D.b.e - D.b.w) * n, (D.b.n - p[0]) / (D.b.n - D.b.s) * m, zAt(D, p[0], p[1])]; });
    var zc = (D.st.amin + D.st.amax) / 2;
    function draw() {
      var W = cv.clientWidth * dpr, H = cv.clientHeight * dpr; cv.width = W; cv.height = H; var g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
      var ex = +$('#vx3').value; $('#vx3v').textContent = ex; var a = st.az * Math.PI / 180, e = st.el * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e), sc = Math.min(W, H) / Math.max(n, m) * 0.95;
      var P = function (x, y, z) { var X = x - cx, Y = y - cy, Zz = (z - zc) / unit * ex; var rx = X * ca - Y * sa, ry = X * sa + Y * ca; return [W / 2 + rx * sc, H / 2 + (ry * se - Zz * ce) * sc, ry * ce + Zz * se]; };
      var quads = [];
      for (var j2 = 0; j2 < m - 1; j2++) for (var i2 = 0; i2 < n - 1; i2++) {
        var z00 = Zg[j2 * n + i2], z10 = Zg[j2 * n + i2 + 1], z11 = Zg[(j2 + 1) * n + i2 + 1], z01 = Zg[(j2 + 1) * n + i2]; if (isNaN(z00 + z10 + z11 + z01)) continue;
        var p = [P(i2, j2, z00), P(i2 + 1, j2, z10), P(i2 + 1, j2 + 1, z11), P(i2, j2 + 1, z01)];
        var nx = -((z10 - z00) + (z11 - z01)) / 2 / unit * ex, ny = -((z01 - z00) + (z11 - z10)) / 2 / unit * ex, nl = Math.hypot(nx, ny, 1), sh = Math.max(0.25, (nx * -0.5 + ny * -0.5 + 0.7) / nl / 1.05);
        quads.push({ p: p, d: (p[0][2] + p[2][2]) / 2, c: hyp(((z00 + z11) / 2 - D.st.amin) / Math.max(0.01, D.st.amax - D.st.amin)), s: sh });
      }
      quads.sort(function (q1, q2) { return q1.d - q2.d; });
      quads.forEach(function (q) { g.beginPath(); g.moveTo(q.p[0][0], q.p[0][1]); for (var k = 1; k < 4; k++) g.lineTo(q.p[k][0], q.p[k][1]); g.closePath(); g.fillStyle = 'rgb(' + q.c.map(function (v) { return Math.round(v * q.s); }).join(',') + ')'; g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 0.6; g.stroke(); });
      g.beginPath(); ringG.forEach(function (r, k) { var q = P(r[0], r[1], r[2] + 0.5 * unit / ex); if (k) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.strokeStyle = '#fff'; g.lineWidth = 2.5 * dpr; g.stroke();
      var nArrow = P(cx, 0, D.st.amax); g.fillStyle = '#fff'; g.font = (12 * dpr) + 'px sans-serif'; g.fillText(t('ش', 'N'), nArrow[0], nArrow[1] - 6 * dpr);
    }
    function hyp(f) { var s = [[0, [46, 125, 91]], [0.35, [168, 190, 110]], [0.65, [217, 178, 124]], [1, [176, 112, 70]]]; f = Math.max(0, Math.min(1, f)); for (var k = 1; k < s.length; k++) if (f <= s[k][0]) { var u = (f - s[k - 1][0]) / (s[k][0] - s[k - 1][0]); return [0, 1, 2].map(function (c) { return s[k - 1][1][c] + (s[k][1][c] - s[k - 1][1][c]) * u; }); } return s[3][1]; }
    var drag = null; cv.onpointerdown = function (e) { drag = [e.clientX, e.clientY, st.az, st.el]; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = function (e) { if (!drag) return; st.az = drag[2] + (e.clientX - drag[0]) * 0.5; st.el = Math.max(10, Math.min(85, drag[3] + (e.clientY - drag[1]) * 0.3)); draw(); };
    cv.onpointerup = function () { drag = null; };
    $('#vx3').oninput = draw; draw();
  }

  /* ------------------------------------------------------------ difference between two elevation models */
  function compare(file) {
    var v = $('#rlView'); v.innerHTML = '<span class="spin"></span>';
    fromFile(file, D.b, Math.max(D.w, D.h)).then(function (B) {
      /* resample B onto D's grid */
      var dz = new Float32Array(D.w * D.h).fill(NaN), inP = [];
      for (var y = 0; y < D.h; y++) for (var x = 0; x < D.w; x++) { var la = D.b.n - (y + 0.5) / D.h * (D.b.n - D.b.s), lo = D.b.w + (x + 0.5) / D.w * (D.b.e - D.b.w), zb = zAt(B, la, lo), za = D.z[y * D.w + x]; if (isNaN(za) || isNaN(zb)) continue; dz[y * D.w + x] = zb - za; if (G.inPoly(la, lo, D.ring)) inP.push(zb - za); }
      var all = Array.prototype.filter.call(dz, function (q) { return !isNaN(q); }); if (!all.length) throw new Error(t('النموذجان لا يتداخلان.', 'The two models do not overlap.'));
      var med = function (a) { var s = a.slice().sort(function (p, q) { return p - q; }); return s[s.length >> 1]; }, nmad = function (a) { var m = med(a); return 1.4826 * med(a.map(function (q) { return Math.abs(q - m); })); };
      var sAll = { med: med(all), nmad: nmad(all), mean: all.reduce(function (s, q) { return s + q; }, 0) / all.length }, sIn = inP.length ? { med: med(inP), mean: inP.reduce(function (s, q) { return s + q; }, 0) / inP.length } : null;
      var lim = Math.max(0.5, Math.abs(sAll.med) + 3 * sAll.nmad), c = document.createElement('canvas'); c.width = D.w; c.height = D.h; var g = c.getContext('2d'), im = g.createImageData(D.w, D.h);
      for (var k = 0; k < dz.length; k++) { if (isNaN(dz[k])) continue; var f = Math.max(-1, Math.min(1, dz[k] / lim)); im.data[4 * k] = f < 0 ? 200 : 255 - f * 80; im.data[4 * k + 1] = 255 - Math.abs(f) * 200; im.data[4 * k + 2] = f > 0 ? 200 : 255 + f * 80; if (f < 0) { im.data[4 * k] = 255 + f * 220; im.data[4 * k + 2] = 230; } else { im.data[4 * k] = 230; im.data[4 * k + 2] = 255 - f * 220; } im.data[4 * k + 3] = 200; }
      g.putImageData(im, 0, 0); if (dLayer) map.removeLayer(dLayer); dLayer = L.imageOverlay(c.toDataURL(), [[D.b.s, D.b.w], [D.b.n, D.b.e]], { opacity: 0.8 }).addTo(map);
      v.innerHTML = '<b style="font-size:14px">' + t('الفرق بين النموذجين (المرفوع − الحالي)', 'Difference (uploaded − current)') + '</b><div class="kv">' + (sIn ? '<div><span>' + t('داخل القطعة', 'Inside the plot') + '</span><span class="num">' + t('معدل ', 'mean ') + F(sIn.mean, 2) + t(' م · وسيط ', ' m · median ') + F(sIn.med, 2) + t(' م', ' m') + '</span></div>' : '') + '<div><span>' + t('كل المنطقة', 'The whole area') + '</span><span class="num">' + t('وسيط ', 'median ') + F(sAll.med, 2) + ' · NMAD ' + F(sAll.nmad, 2) + t(' م', ' m') + '</span></div></div>' +
        '<p class="small mute" style="margin:0">' + t('الأحمر = ارتفع في النموذج المرفوع، الأزرق = انخفض. وسيط الفرق في كل المنطقة يكشف إزاحة رأسية بين النموذجين (تُطرح قبل تفسير أي تغير)، وNMAD مقياس متين لتشتت الخطأ (Höhle وHöhle 2009). أي تغير داخل القطعة أصغر من نحو 2×NMAD لا يمكن تمييزه عن خطأ النموذجين.', 'Red = higher in the uploaded model, blue = lower. The median difference over the whole area shows a vertical offset between the models (remove it before reading any change), and NMAD is a robust measure of error spread (Höhle & Höhle 2009). A change inside the plot smaller than about 2×NMAD cannot be told apart from the models\' error.') + '</p>';
    }).catch(function (e) { v.innerHTML = '<p class="small">' + esc(e.message) + '</p>'; });
  }
})();
