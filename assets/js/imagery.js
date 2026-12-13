/* افحص أرضي — image analysis: upload a satellite or aerial image (GeoTIFF, or JPG/PNG with control points),
   read its metadata, clip it to the plot, classify it (water, vegetation, soil, buildings), give the percentages,
   check the accuracy with samples, and keep a dated history of the plot. Everything runs on the device. */
(function () {
  'use strict';
  var IA = window.IA, G = window.GEO, L = window.L, T = window.TIFF, FD = window.FIELD;
  var t = IA.t, F = IA.fmt, esc = IA.esc, $ = IA.$, $$ = IA.$$;
  var IM = window.IMGLAB = {};

  /* ------------------------------------------------------------ classes, sensors */
  var CL = [null, ['ماء', 'Water', '#2F80ED'], ['نبات', 'Vegetation', '#2E9B4E'], ['تربة / أرض جرداء', 'Soil / bare land', '#D9B27C'], ['مبانٍ وطرق', 'Buildings and roads', '#B23A2E'], ['ظل أو غيم أو غير ذلك', 'Shadow, cloud or other', '#8A8A8A']];
  var NC = 5;
  var ROLES = [['B', 'أزرق', 'Blue'], ['G', 'أخضر', 'Green'], ['R', 'أحمر', 'Red'], ['N', 'تحت الحمراء القريبة', 'Near infrared'], ['S1', 'تحت الحمراء القصيرة 1', 'Short-wave infrared 1'], ['S2', 'تحت الحمراء القصيرة 2', 'Short-wave infrared 2'], ['P', 'رمادي / بانكروماتي', 'Grey / panchromatic'], ['', 'لا تستخدم', 'Do not use']];
  /* years and resolutions as published by USGS (declassified programmes) and the earlier rows of the system */
  var SATS = [
    ['corona4', 'CORONA KH-1 – KH-4', '1960–1963', '7.6–12 m'], ['corona4a', 'CORONA KH-4A', '1963–1969', '≈ 2.7 m'], ['corona4b', 'CORONA KH-4B', '1967–1972', '≈ 1.8 m'],
    ['kh7', 'GAMBIT KH-7', '1963–1967', '0.6–1.2 m'], ['kh9p', 'HEXAGON KH-9 panoramic', '1971–1984', '0.6–1.2 m'], ['kh9m', 'HEXAGON KH-9 mapping camera', '1973–1980', '6–9 m'],
    ['mss', 'Landsat 1–5 MSS', '1972–1983', '79 m'], ['tm', 'Landsat 4–5 TM', '', '30 m'], ['etm', 'Landsat 7 ETM+', '', '30 m'], ['oli', 'Landsat 8–9 OLI', '', '30 m'],
    ['s2', 'Sentinel-2 MSI', '', '10–20 m'], ['aerial', t('صورة جوية', 'Aerial photograph'), '', ''], ['drone', t('طائرة مسيّرة', 'Drone'), '', ''], ['other', t('مصدر آخر', 'Other source'), '', '']
  ];
  var BANDMAP = { /* file band number → role, by sensor */
    oli: { 1: '', 2: 'B', 3: 'G', 4: 'R', 5: 'N', 6: 'S1', 7: 'S2', 8: 'P' }, tm: { 1: 'B', 2: 'G', 3: 'R', 4: 'N', 5: 'S1', 7: 'S2' }, etm: { 1: 'B', 2: 'G', 3: 'R', 4: 'N', 5: 'S1', 7: 'S2', 8: 'P' },
    mss13: { 4: 'G', 5: 'R', 6: '', 7: 'N' }, mss45: { 1: 'G', 2: 'R', 3: '', 4: 'N' },
    s2: { '02': 'B', '03': 'G', '04': 'R', '08': 'N', '11': 'S1', '12': 'S2' }
  };

  var S = IM.S = { files: [], meta: {}, sat: '', date: '', ring: [], stack: null, cls: null, samples: [], valid: [], method: 'rules', th: { veg: 0.2, tex: 0.1 }, km: null, kmNames: [], view: 'rgb' };
  var map, ovImg, ovCls, plotL, gcpMk;

  /* ------------------------------------------------------------ page */
  IM.render = function () {
    var pg = $('#imgPage'); if (!pg) return;
    var A = window.APP || {}; if (!S.ring.length && A.ring) S.ring = A.ring().slice();
    pg.innerHTML = '<h1>' + t('تحليل الصور', 'Image analysis') + '</h1><p class="lead">' + t('ارفع صورة قمر صناعي أو صورة جوية. يقرأ التطبيق بياناتها، ويقصّها على القطعة، ويصنّفها إلى ماء ونبات وتربة ومبانٍ، ويعطي النسب، ويحفظها في سجل القطعة. كل المعالجة تجري على جهازك.', 'Upload a satellite or aerial image. The app reads its data, clips it to the plot, classifies it into water, vegetation, soil and buildings, gives the percentages, and keeps them in the plot history. All processing runs on your device.') + '</p>' +
      '<div class="img-grid"><div class="card img-left" style="display:grid;gap:14px">' +
      '<div class="stepbox"><h2><i>1</i><span>' + t('القطعة', 'The plot') + '</span></h2><div class="row-btns"><select class="in" id="imPlot" style="max-width:100%"><option value="cur">' + t('القطعة الحالية في «فحص جديد»', 'The current plot in «New check»') + '</option><option value="img">' + t('كامل الصورة (بلا قص)', 'The whole image (no clip)') + '</option></select></div><p class="small mute" id="imPlotMsg" style="margin:0"></p></div>' +
      '<div class="stepbox"><h2><i>2</i><span>' + t('الصورة وبياناتها', 'The image and its data') + '</span></h2>' +
      '<label class="f"><span>' + t('ملفات الصورة: GeoTIFF (حزمة واحدة أو عدة حزم)، أو JPG / PNG', 'Image files: GeoTIFF (one band or several), or JPG / PNG') + '</span><input class="in" id="imFiles" type="file" multiple accept=".tif,.tiff,.TIF,.jpg,.jpeg,.png,image/tiff,image/jpeg,image/png" style="padding-top:9px"></label>' +
      '<label class="f"><span>' + t('ملف البيانات الوصفية (اختياري): MTL.txt أو MTD_*.xml أو ملف التصدير من EarthExplorer، أو ملف العالم .tfw/.jgw/.pgw', 'Metadata file (optional): MTL.txt, MTD_*.xml, an EarthExplorer export, or a world file .tfw/.jgw/.pgw') + '</span><input class="in" id="imMeta" type="file" multiple accept=".txt,.xml,.json,.csv,.tfw,.jgw,.pgw,.wld" style="padding-top:9px"></label>' +
      '<div class="grid2"><label class="f"><span>' + t('القمر أو المصدر', 'Satellite or source') + '</span><select class="in" id="imSat"><option value="">' + t('— يُكتشف تلقائيًا إن أمكن —', '— detected automatically if possible —') + '</option>' + SATS.map(function (s) { return '<option value="' + s[0] + '">' + esc(s[1]) + (s[2] ? ' · ' + s[2] : '') + '</option>'; }).join('') + '</select></label><label class="f"><span>' + t('تاريخ الالتقاط', 'Acquisition date') + '</span><input class="in ltr" id="imDate" type="date"></label></div>' +
      '<div id="imInfo"></div></div>' +
      '<div class="stepbox" id="imBandsBox" hidden><h2><i>3</i><span>' + t('الحزم', 'Bands') + '</span></h2><div id="imBands"></div><div class="row-btns"><button class="btn primary sm" id="imLoad">' + t('اقرأ الصورة وقصّها', 'Read and clip the image') + '</button></div></div>' +
      '<div class="stepbox" id="imGcpBox" hidden><h2><i>3</i><span>' + t('التثبيت الجغرافي بنقاط التحكم', 'Georeferencing with control points') + '</span></h2><div id="imGcp"></div></div>' +
      '<div class="stepbox" id="imClsBox" hidden><h2><i>4</i><span>' + t('التصنيف', 'Classification') + '</span></h2><div id="imCls"></div></div>' +
      '<div class="stepbox" id="imResBox" hidden><h2><i>5</i><span>' + t('النتيجة', 'Result') + '</span></h2><div id="imRes"></div></div>' +
      '</div><div class="img-right"><div class="card" style="padding:8px"><div id="imMap"></div><div class="row-btns" style="margin-top:8px"><button class="btn sm" data-v="rgb">' + t('الصورة', 'Image') + '</button><button class="btn sm" data-v="cls">' + t('التصنيف', 'Classes') + '</button><button class="btn sm" data-v="none">' + t('الخريطة فقط', 'Map only') + '</button><label class="small" style="display:flex;gap:6px;align-items:center">' + t('الشفافية', 'Opacity') + ' <input type="range" id="imOp" min="0" max="100" value="85"></label></div></div>' +
      '<div class="card" style="display:grid;gap:10px"><h3 style="margin:0">' + t('سجل القطعة عبر السنين', 'The plot through the years') + '</h3><div id="imHist"></div></div></div></div>';
    initMap(); bind(); plotInfo(); hist();
  };
  function initMap() {
    if (map) { map.remove(); map = null; }
    map = L.map('imMap', { attributionControl: true }).setView([33.31, 44.37], 11); map.attributionControl.setPrefix(false);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 19, attribution: 'Esri' }).addTo(map);
    FD.admLayer(map).addTo(map);
    drawPlot(); map.on('click', function (e) { if (S.gcpPick) gcpMap(e.latlng); });
    $$('.img-right [data-v]').forEach(function (b) { b.onclick = function () { S.view = b.dataset.v; showOv(); }; });
    $('#imOp').oninput = showOv;
  }
  function drawPlot() { if (plotL) map.removeLayer(plotL); plotL = null; if (S.ring.length >= 3) { plotL = L.polygon(S.ring, { color: '#fff', weight: 2.5, fill: false }).addTo(map); map.fitBounds(L.latLngBounds(S.ring).pad(1.2)); } }
  function plotInfo() {
    var A = window.APP || {}, sel = $('#imPlot');
    if (A.ring) S.ring = A.ring().slice();
    $('#imPlotMsg').textContent = S.ring.length >= 3 ? t('القطعة: ', 'Plot: ') + (A.name ? A.name() : '') + ' · ' + F(FD.area(S.ring), 0) + t(' م²', ' m²') : t('لا توجد قطعة محددة في «فحص جديد»؛ ستُحلل الصورة كاملة، أو ارسم القطعة أولًا.', 'No plot is marked in «New check»; the whole image will be analysed, or draw the plot first.');
    if (S.ring.length < 3) sel.value = 'img';
    IA.api('plots.list').then(function (list) { sel.innerHTML += list.map(function (p) { return '<option value="p:' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join(''); S.plots = list; }).catch(function () {});
    sel.onchange = function () { if (sel.value.indexOf('p:') === 0) { var p = (S.plots || []).filter(function (x) { return 'p:' + x.id === sel.value; })[0]; if (p) { S.ring = JSON.parse(p.ring); S.plotName = p.name; S.plotId = p.id; } } else if (sel.value === 'cur') { S.ring = A.ring ? A.ring().slice() : []; S.plotName = A.name ? A.name() : ''; S.plotId = A.id ? A.id() : ''; } drawPlot(); hist(); };
    S.plotName = A.name ? A.name() : ''; S.plotId = A.id ? A.id() : '';
  }

  /* ------------------------------------------------------------ files and metadata */
  function bind() {
    $('#imFiles').onchange = function () { loadFiles(Array.prototype.slice.call(this.files)); };
    $('#imMeta').onchange = function () { Array.prototype.slice.call(this.files).forEach(function (f) { f.text().then(function (s) { readMeta(f.name, s); }); }); };
    $('#imSat').onchange = function () { S.sat = this.value; guessBands(); renderInfo(); };
    $('#imDate').onchange = function () { S.date = this.value; };
  }
  function loadFiles(list) {
    S.files = []; S.stack = null; S.cls = null; S.meta = {}; S.sat = S.date = ''; $('#imSat').value = ''; $('#imDate').value = ''; $('#imClsBox').hidden = $('#imResBox').hidden = $('#imGcpBox').hidden = true; S.gcpPick = false;
    $('#imInfo').innerHTML = '<span class="spin"></span>';
    Promise.all(list.map(function (f) {
      var o = { file: f, name: f.name, size: f.size };
      if (/\.tiff?$/i.test(f.name)) return T.open(T.fileSource(f)).then(function (img) { o.kind = 'tiff'; o.img = img; return sample(o).then(function () { return o; }); }).catch(function (e) { if (/compression 7/.test(e.message)) o.err = t('ضغط JPEG داخل TIFF غير مدعوم؛ احفظها بلا ضغط أو بضغط LZW/Deflate.', 'JPEG compression inside TIFF is not supported; save it uncompressed or with LZW/Deflate.'); else if (/BigTIFF/.test(e.message)) o.err = t('صيغة BigTIFF (أكبر من 4 غيغابايت) غير مدعومة؛ اقطع الجزء المطلوب أولًا.', 'BigTIFF (over 4 GB) is not supported; cut out the part you need first.'); else return rasterFile(o); return o; });
      return rasterFile(o);
    })).then(function (files) {
      S.files = files; autoMeta(); guessBands(); renderInfo();
    });
  }
  function rasterFile(o) { /* JPG / PNG / TIFF the browser can open */
    return createImageBitmap(o.file).then(function (bm) {
      var k = Math.min(1, 4096 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      var g = c.getContext('2d'); g.drawImage(bm, 0, 0, c.width, c.height); var D = g.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, R = new Float32Array(n), Gg = new Float32Array(n), B = new Float32Array(n), grey = true;
      for (var i = 0; i < n; i++) { R[i] = D[4 * i]; Gg[i] = D[4 * i + 1]; B[i] = D[4 * i + 2]; if (grey && (R[i] !== Gg[i] || Gg[i] !== B[i])) grey = false; if (D[4 * i + 3] < 128) R[i] = Gg[i] = B[i] = NaN; }
      o.kind = 'raster'; o.scale = k; o.w = c.width; o.h = c.height; o.fullW = bm.width; o.fullH = bm.height; o.grey = grey; o.px = grey ? [R] : [R, Gg, B]; o.canvas = c;
      o.img = { width: c.width, height: c.height, bands: grey ? 1 : 3, typeName: 'UInt8', format: 'uint', bits: 8, geo: { ok: false }, name: o.name,
        readWindow: function (band, x0, y0, x1, y1, step) { step = step || 1; x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(o.w, Math.ceil(x1)); y1 = Math.min(o.h, Math.ceil(y1)); var w = Math.ceil((x1 - x0) / step), h = Math.ceil((y1 - y0) / step), out = new Float32Array(w * h), A = o.px[band]; for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) out[y * w + x] = A[(y0 + y * step) * o.w + x0 + x * step]; return Promise.resolve({ data: out, w: w, h: h, x0: x0, y0: y0, step: step }); } };
      o.img.toMap = function (px, py) { var g2 = o.img.geo; return [g2.c + g2.a * px + g2.b * py, g2.f + g2.d * px + g2.e * py]; };
      o.img.toPixel = function (X, Y) { var g2 = o.img.geo, det = g2.a * g2.e - g2.b * g2.d; return [(g2.e * (X - g2.c) - g2.b * (Y - g2.f)) / det, (-g2.d * (X - g2.c) + g2.a * (Y - g2.f)) / det]; };
      o.stats = []; for (var b = 0; b < o.px.length; b++) o.stats.push(stat(o.px[b]));
      return o;
    }).catch(function () { o.err = t('تعذّر فتح هذا الملف في المتصفح.', 'The browser could not open this file.'); return o; });
  }
  function sample(o) { /* value range from a coarse read of every band */
    var img = o.img, step = Math.max(1, Math.ceil(Math.max(img.width, img.height) / 256)); o.stats = [];
    return [].concat.apply([], Array.from({ length: Math.min(img.bands, 12) }, function (_, b) { return b; })).reduce(function (p, b) { return p.then(function () { return img.readWindow(b, 0, 0, img.width, img.height, step).then(function (r) { o.stats[b] = stat(r.data); }); }); }, Promise.resolve()).catch(function (e) { o.err = e.message; });
  }
  function stat(A) { var v = []; for (var i = 0; i < A.length; i += Math.max(1, (A.length / 20000) | 0)) if (!isNaN(A[i])) v.push(A[i]); v.sort(function (a, b) { return a - b; }); var q = function (p) { return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : NaN; }; return { min: v[0], max: v[v.length - 1], p2: q(0.02), p98: q(0.98), n: v.length }; }

  function readMeta(name, s) {
    var M = S.meta;
    if (/\.(tfw|jgw|pgw|wld)$/i.test(name)) { var w = s.trim().split(/\s+/).map(Number); if (w.length >= 6) { M.world = w; M.worldName = name; } renderInfo(); return; }
    var kv = {};
    if (/^\s*[{[]/.test(s)) { try { (function walk(o) { Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') walk(o[k]); else kv[k.toUpperCase()] = String(o[k]); }); })(JSON.parse(s)); } catch (e) {} }
    else if (/<\?xml|<[A-Za-z_]+[ >]/.test(s)) { s.replace(/<([A-Za-z_:][\w:.-]*)(?:\s[^>]*)?>([^<]{1,200})<\/\1>/g, function (_, k, v) { k = k.replace(/^.*:/, '').toUpperCase(); if (!(k in kv)) kv[k] = v.trim(); return ''; }); }
    else { s.split(/\r?\n/).forEach(function (l) { var m = l.match(/^\s*([A-Za-z][\w .()/-]*?)\s*[=:]\s*"?([^"]*)"?\s*$/); if (m) kv[m[1].trim().toUpperCase()] = m[2].trim(); });
      var lines = s.split(/\r?\n/).filter(Boolean); if (!Object.keys(kv).length && lines.length >= 2 && /,/.test(lines[0])) { var h = csv(lines[0]), v = csv(lines[1]); h.forEach(function (k, i) { kv[k.toUpperCase()] = v[i] || ''; }); } }
    M.kv = Object.assign(M.kv || {}, kv); M.files = (M.files || []).concat([name]);
    var g = function () { for (var i = 0; i < arguments.length; i++) if (kv[arguments[i]]) return kv[arguments[i]]; return ''; };
    var sp = g('SPACECRAFT_ID', 'SPACECRAFT_NAME', 'MISSION', 'SATELLITE', 'CAMERA TYPE', 'CAMERA_TYPE', 'DATASET'), dt = g('DATE_ACQUIRED', 'PRODUCT_START_TIME', 'DATATAKE_SENSING_START', 'ACQUISITION DATE', 'ACQUISITION_DATE', 'SENSING_TIME');
    if (sp) M.spacecraft = sp; if (dt) M.date = normDate(dt);
    M.level = g('PROCESSING_LEVEL', 'DATA_TYPE', 'PRODUCT_TYPE') || M.level; M.cloud = g('CLOUD_COVER', 'CLOUD_COVERAGE_ASSESSMENT', 'CLOUDY_PIXEL_PERCENTAGE') || M.cloud;
    M.sunEl = +g('SUN_ELEVATION') || M.sunEl; M.baseline = g('PROCESSING_BASELINE') || M.baseline; M.boaOff = g('BOA_ADD_OFFSET') || M.boaOff; M.quant = g('BOA_QUANTIFICATION_VALUE', 'QUANTIFICATION_VALUE') || M.quant;
    M.entity = g('ENTITY ID', 'ENTITY_ID', 'LANDSAT_PRODUCT_ID', 'PRODUCT_ID', 'PRODUCT_URI') || M.entity;
    M.refl = M.refl || {}; Object.keys(kv).forEach(function (k) { var m = k.match(/^REFLECTANCE_(MULT|ADD)_BAND_(\d+)$/); if (m) { M.refl[m[2]] = M.refl[m[2]] || {}; M.refl[m[2]][m[1]] = +kv[k]; } });
    autoMeta(); guessBands(); renderInfo();
  }
  function csv(l) { var out = [], cur = '', q = false; for (var i = 0; i < l.length; i++) { var c = l[i]; if (c === '"') q = !q; else if (c === ',' && !q) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(function (x) { return x.trim(); }); }
  function normDate(s) { var m = String(s).match(/(\d{4})[-/:](\d{2})[-/:](\d{2})/); if (m) return m[1] + '-' + m[2] + '-' + m[3]; m = String(s).match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[1] + '-' + m[2] : ''; }
  function autoMeta() { /* satellite and date from names and metadata */
    var M = S.meta, names = S.files.map(function (f) { return f.name; }).join(' ') + ' ' + (M.spacecraft || '') + ' ' + (M.entity || '');
    var sat = '';
    if (/LC0?[89]|LANDSAT_[89]|OLI/i.test(names)) sat = 'oli'; else if (/LE0?7|LANDSAT_7|ETM/i.test(names)) sat = 'etm'; else if (/LT0?[45]|LANDSAT_[45]|\bTM\b/i.test(names)) sat = 'tm'; else if (/LM0?[1-5]|MSS/i.test(names)) sat = 'mss';
    else if (/S2[ABC]|Sentinel-?2|MSIL[12]/i.test(names)) sat = 's2'; else if (/DS1[01]\d\d-|KH-?4B|CORONA.*4B/i.test(names)) sat = /DS10[0-5]\d/i.test(names) ? 'corona4a' : 'corona4b'; else if (/DZB|KH-?9|HEXAGON/i.test(names)) sat = 'kh9m'; else if (/KH-?7|GAMBIT/i.test(names)) sat = 'kh7';
    if (sat && !$('#imSat').value) { $('#imSat').value = sat; S.sat = sat; }
    var dm = names.match(/_(19[6-9]\d|20[0-4]\d)(\d{2})(\d{2})_/); var d = M.date || (dm ? dm[1] + '-' + dm[2] + '-' + dm[3] : '') || (S.files[0] && S.files[0].img && S.files[0].img.datetime ? normDate(S.files[0].img.datetime) : '');
    if (d && !$('#imDate').value) { $('#imDate').value = d; S.date = d; }
    S.sat = $('#imSat').value; S.date = $('#imDate').value;
  }
  /* ------------------------------------------------------------ bands: role and conversion to reflectance */
  function guessBands() {
    S.bands = [];
    var sat = S.sat, lsN = S.files.map(function (f) { return f.name; }).join(' '), mssEarly = /LM0?[123]/i.test(lsN);
    S.files.forEach(function (f, fi) {
      if (!f.img) return;
      for (var b = 0; b < f.img.bands; b++) {
        var role = '', num = null, m;
        if ((m = f.name.match(/_(?:SR_|TOA_)?B(\d{1,2}|8A)\.TIF$/i) || f.name.match(/(?:^|_)B(\d{2}|8A)(?:_\d+m)?\.(?:tif|tiff|jp2)$/i))) num = m[1];
        if (num && f.img.bands === 1) {
          if (sat === 's2') role = BANDMAP.s2[num] || ''; else if (sat === 'mss') role = (mssEarly ? BANDMAP.mss13 : BANDMAP.mss45)[+num] || ''; else if (BANDMAP[sat]) role = BANDMAP[sat][+num] || '';
        } else if (f.img.bands === 1) role = 'P';
        else if (f.img.bands >= 3 && (f.img.photometric === 2 || f.kind === 'raster')) role = ['R', 'G', 'B'][b] || '';
        else if (f.img.bands === 4) role = ['B', 'G', 'R', 'N'][b];
        else if (sat === 's2' && f.img.bands >= 6) role = ['B', 'G', 'R', 'N', 'S1', 'S2'][b] || '';
        S.bands.push({ f: fi, b: b, role: role, num: num, scale: convFor(f, num) });
      }
    });
  }
  function convFor(f, num) { /* returns { m, a, kind } so that reflectance = v*m + a */
    var M = S.meta, st = f.stats && f.stats[0], name = f.name;
    if (f.img.format === 'float' && st && st.max <= 2) return { m: 1, a: 0, kind: 'refl' };
    if (/_SR_B\d/i.test(name)) return { m: 0.0000275, a: -0.2, kind: 'refl' }; /* Landsat Collection 2 Level-2 surface reflectance */
    if (S.sat === 's2' && f.img.bits === 16) { var off = M.boaOff ? +M.boaOff : (+(M.baseline || 0) >= 4 || /_N0[4-9]\d\d_/.test(name) ? -1000 : 0), q = +(M.quant || 10000); return { m: 1 / q, a: off / q, kind: 'refl' }; }
    if (num && M.refl && M.refl[+num] && M.refl[+num].MULT) { var se = M.sunEl ? Math.sin(M.sunEl * Math.PI / 180) : 1; return { m: M.refl[+num].MULT / se, a: M.refl[+num].ADD / se, kind: 'toa' }; }
    return { m: 1, a: 0, kind: f.img.bits === 8 ? 'dn8' : 'dn' };
  }
  function levelOf() {
    var used = (S.bands || []).filter(function (b) { return b.role; }); if (!used.length) return ['—', '—', 'idle'];
    var k = used.map(function (b) { return b.scale.kind; });
    if (k.every(function (x) { return x === 'refl'; })) return [t('معالجة: انعكاسية سطحية', 'Processed: surface reflectance'), 'refl', 'ok'];
    if (k.every(function (x) { return x === 'toa' || x === 'refl'; })) return [t('معالجة جزئيًا: انعكاسية أعلى الغلاف الجوي (بلا تصحيح جوي)', 'Partly processed: top-of-atmosphere reflectance (no atmospheric correction)'), 'toa', 'warn'];
    if (k.some(function (x) { return x === 'dn8'; })) return [t('صورة عرض أو مسح فلم (قيم 0–255، ليست قياسًا طيفيًا)', 'Display image or film scan (values 0–255, not a spectral measurement)'), 'dn8', 'warn'];
    return [t('غير معالجة: قيم رقمية خام (DN)', 'Unprocessed: raw digital numbers (DN)'), 'dn', 'bad'];
  }
  function renderInfo() {
    var box = $('#imInfo'); if (!box) return;
    if (!S.files.length) { box.innerHTML = ''; return; }
    var M = S.meta, lv = levelOf(), sat = SATS.filter(function (s) { return s[0] === S.sat; })[0];
    var h = '<div class="kv">' + S.files.map(function (f) {
      if (f.err) return '<div><span class="ltr">' + esc(f.name) + '</span><span class="pill bad">' + esc(f.err) + '</span></div>';
      var im = f.img, g = im.geo, pm = g.ok ? T.pixelMetres(im) : null;
      return '<div><span><b class="ltr">' + esc(f.name) + '</b><br><span class="small mute ltr">' + im.width + '×' + im.height + ' px · ' + im.bands + ' ' + t('حزمة', 'band(s)') + ' · ' + im.typeName + ' · ' + F(f.size / 1048576, 1) + ' MB' + (f.kind === 'raster' && f.scale < 1 ? ' · ' + t('صُغّرت للعرض إلى ', 'reduced to ') + f.w + '×' + f.h : '') + '</span></span><span>' +
        (g.ok && g.epsg ? '<span class="pill ' + (T.supported(g.epsg) ? 'ok' : 'warn') + '">' + t('مثبتة جغرافيًا', 'Georeferenced') + '</span><br><span class="small ltr">' + esc(T.crsName(g.epsg)) + (pm ? ' · ' + F(pm[0], pm[0] < 10 ? 2 : 1) + ' m' : '') + '</span>' : '<span class="pill warn">' + t('بلا إحداثيات', 'No coordinates') + '</span>') + '</span></div>';
    }).join('') + '</div>';
    h += '<div class="kv">' +
      '<div><span>' + t('حالة المعالجة', 'Processing state') + '</span><span><span class="pill ' + lv[2] + '">' + esc(lv[0]) + '</span></span></div>' +
      (sat ? '<div><span>' + t('المصدر', 'Source') + '</span><span class="ltr">' + esc(sat[1]) + (sat[3] ? ' · ' + sat[3] : '') + (sat[2] ? ' · ' + sat[2] : '') + '</span></div>' : '') +
      (M.spacecraft ? '<div><span>' + t('القمر في البيانات', 'Spacecraft in metadata') + '</span><span class="ltr">' + esc(M.spacecraft) + '</span></div>' : '') +
      (M.entity ? '<div><span>' + t('رقم المشهد', 'Scene ID') + '</span><span class="ltr small">' + esc(M.entity) + '</span></div>' : '') +
      (M.level ? '<div><span>' + t('مستوى المعالجة في البيانات', 'Processing level in metadata') + '</span><span class="ltr">' + esc(M.level) + '</span></div>' : '') +
      (M.cloud ? '<div><span>' + t('الغيوم في المشهد', 'Cloud in the scene') + '</span><span class="ltr">' + esc(M.cloud) + ' %</span></div>' : '') +
      (M.sunEl ? '<div><span>' + t('ارتفاع الشمس', 'Sun elevation') + '</span><span class="ltr">' + F(M.sunEl, 1) + '°</span></div>' : '') +
      (M.world ? '<div><span>' + t('ملف العالم', 'World file') + '</span><span class="ltr">' + esc(M.worldName) + '</span></div>' : '') +
      '</div>';
    var noGeo = S.files.some(function (f) { return f.img && !f.img.geo.ok; });
    if (noGeo) h += '<div class="row-btns">' + (M.world ? '<select class="in" id="imWCrs" style="max-width:260px"><option value="4326">WGS 84 (EPSG:4326)</option><option value="32638">UTM 38N (EPSG:32638)</option><option value="32637">UTM 37N (EPSG:32637)</option><option value="32639">UTM 39N (EPSG:32639)</option></select><button class="btn sm" id="imWUse">' + t('ثبّت بملف العالم', 'Georeference with the world file') + '</button>' : '') + '<button class="btn sm accent" id="imGcpGo">' + t('ثبّتها بنقاط تحكم على الخريطة', 'Georeference with control points on the map') + '</button></div>';
    box.innerHTML = h;
    var wu = $('#imWUse'); if (wu) wu.onclick = function () { var w = M.world, ep = +$('#imWCrs').value; S.files.forEach(function (f) { if (!f.img || f.img.geo.ok) return; var k = f.kind === 'raster' ? 1 / f.scale : 1; f.img.geo = { ok: true, epsg: ep, a: w[0] * k, d: w[1] * k, b: w[2] * k, e: w[3] * k, c: w[4] - w[0] / 2 - w[2] / 2, f: w[5] - w[1] / 2 - w[3] / 2 }; }); renderInfo(); };
    var gg = $('#imGcpGo'); if (gg) gg.onclick = gcpStart;
    renderBands();
  }
  function renderBands() {
    var ready = S.files.length && S.files.every(function (f) { return f.err || (f.img && f.img.geo.ok && T.supported(f.img.geo.epsg)); }) && S.files.some(function (f) { return !f.err; });
    $('#imBandsBox').hidden = !ready; if (!ready) return;
    $('#imBands').innerHTML = '<div class="kv">' + S.bands.map(function (b, i) { var f = S.files[b.f]; return '<div><span class="ltr small">' + esc(f.name) + (f.img.bands > 1 ? ' · band ' + (b.b + 1) : '') + '<br><span class="mute">' + (b.scale.kind === 'refl' ? t('انعكاسية', 'reflectance') : b.scale.kind === 'toa' ? t('انعكاسية TOA', 'TOA reflectance') : 'DN') + '</span></span><span><select class="in" style="height:34px" data-role="' + i + '">' + ROLES.map(function (r) { return '<option value="' + r[0] + '"' + (b.role === r[0] ? ' selected' : '') + '>' + esc(t(r[1], r[2])) + '</option>'; }).join('') + '</select></span></div>'; }).join('') + '</div>' +
      '<p class="small mute" style="margin:0">' + t('للتصنيف الطيفي يلزم الأحمر وتحت الحمراء القريبة على الأقل؛ والماء أدق مع تحت الحمراء القصيرة. الصور الرمادية (CORONA وأمثالها) تُصنّف بالسطوع والملمس.', 'Spectral classification needs at least red and near infrared; water is better with short-wave infrared. Grey images (CORONA and similar) are classified by brightness and texture.') + '</p>';
    $$('[data-role]').forEach(function (s) { s.onchange = function () { S.bands[+s.dataset.role].role = s.value; renderInfo(); }; });
    $('#imLoad').onclick = loadStack;
  }

  /* ------------------------------------------------------------ read and clip onto a latitude/longitude grid */
  function loadStack() {
    var btn = $('#imLoad'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> ' + t('أقرأ…', 'Reading…');
    var use = S.bands.filter(function (b) { return b.role; }), clipPlot = $('#imPlot').value !== 'img' && S.ring.length >= 3;
    /* footprint in lat/lon */
    var bb;
    if (clipPlot) bb = G.bbox(S.ring, Math.max(30, Math.sqrt(FD.area(S.ring)) * 0.6));
    else { var f0 = S.files[use[0].f].img, cs = [[0, 0], [f0.width, 0], [0, f0.height], [f0.width, f0.height]].map(function (p) { var m = f0.toMap(p[0], p[1]); return T.toLatLon(f0.geo.epsg, m[0], m[1]); }); bb = { s: Math.min.apply(0, cs.map(function (c) { return c[0]; })), n: Math.max.apply(0, cs.map(function (c) { return c[0]; })), w: Math.min.apply(0, cs.map(function (c) { return c[1]; })), e: Math.max.apply(0, cs.map(function (c) { return c[1]; })) }; }
    var finest = Math.min.apply(0, use.map(function (b) { var pm = T.pixelMetres(S.files[b.f].img); return pm ? Math.min(pm[0], pm[1]) : 30; }));
    var lat = (bb.s + bb.n) / 2, Wm = (bb.e - bb.w) * 111320 * Math.cos(lat * Math.PI / 180), Hm = (bb.n - bb.s) * 110574;
    var res = Math.max(finest, Math.max(Wm, Hm) / 1200), w = Math.max(2, Math.round(Wm / res)), h = Math.max(2, Math.round(Hm / res));
    var st = { w: w, h: h, bb: bb, res: res, pxArea: (Wm / w) * (Hm / h), bands: {}, mask: new Uint8Array(w * h), inPlot: new Uint8Array(w * h), clip: clipPlot };
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var la = bb.n - (y + 0.5) / h * (bb.n - bb.s), lo = bb.w + (x + 0.5) / w * (bb.e - bb.w); st.inPlot[y * w + x] = !clipPlot || G.inPoly(la, lo, S.ring) ? 1 : 0; }
    Promise.all(use.map(function (b) {
      var img = S.files[b.f].img, ep = img.geo.epsg;
      var idx = new Int32Array(w * h), xs = [], ys = [];
      for (var y2 = 0; y2 < h; y2++) for (var x2 = 0; x2 < w; x2++) { var la2 = bb.n - (y2 + 0.5) / h * (bb.n - bb.s), lo2 = bb.w + (x2 + 0.5) / w * (bb.e - bb.w), m = T.fromLatLon(ep, la2, lo2), p = img.toPixel(m[0], m[1]); xs.push(p[0]); ys.push(p[1]); }
      var x0 = Math.floor(Math.min.apply(0, xs)), x1 = Math.ceil(Math.max.apply(0, xs)) + 1, y0 = Math.floor(Math.min.apply(0, ys)), y1 = Math.ceil(Math.max.apply(0, ys)) + 1;
      var step = Math.max(1, Math.floor(res / (T.pixelMetres(img) || [res])[0] * 0.999));
      return img.readWindow(b.b, x0, y0, x1, y1, step).then(function (r) {
        var A = new Float32Array(w * h).fill(NaN);
        for (var k = 0; k < w * h; k++) { var px = Math.floor((xs[k] - r.x0) / r.step), py = Math.floor((ys[k] - r.y0) / r.step); if (px >= 0 && py >= 0 && px < r.w && py < r.h) { var v = r.data[py * r.w + px]; if (!isNaN(v) && !(v === 0 && img.format !== 'float')) A[k] = v * b.scale.m + b.scale.a; } }
        if (st.bands[b.role]) { var P = st.bands[b.role]; for (var q = 0; q < A.length; q++) if (isNaN(P[q])) P[q] = A[q]; } else st.bands[b.role] = A;
      });
    })).then(function () {
      var keys = Object.keys(st.bands); for (var i = 0; i < w * h; i++) st.mask[i] = keys.every(function (k) { return !isNaN(st.bands[k][i]); }) ? 1 : 0;
      var cov = 0, inP = 0; for (var j = 0; j < w * h; j++) if (st.inPlot[j]) { inP++; if (st.mask[j]) cov++; }
      if (!cov) throw new Error(t('الصورة لا تغطي القطعة. تأكد من اختيار القطعة الصحيحة أو من تثبيت الصورة.', 'The image does not cover the plot. Check the plot choice or the georeferencing.'));
      st.cover = cov / inP; features(st); S.stack = st; S.cls = null; S.samples = []; S.valid = []; S.km = null; S.kmNames = []; S.method = st.spectral ? 'rules' : 'km'; $('#imResBox').hidden = true;
      showImage(); renderCls(); $('#imClsBox').hidden = false;
      if (st.clip && cov / inP < 0.98) IA.toast(t('الصورة تغطي ', 'The image covers ') + F(cov / inP * 100, 0) + t(' % فقط من القطعة.', ' % of the plot only.'), 'bad');
    }).catch(function (e) { IA.toast(e.message, 'bad'); }).then(function () { btn.disabled = false; btn.textContent = t('اقرأ الصورة وقصّها', 'Read and clip the image'); });
  }
  /* spectral indices and texture */
  function features(st) {
    var B = st.bands, n = st.w * st.h, nd = function (a, b) { var o = new Float32Array(n); for (var i = 0; i < n; i++) o[i] = (a[i] - b[i]) / (a[i] + b[i] || NaN); return o; };
    st.ix = {};
    if (B.N && B.R) st.ix.NDVI = nd(B.N, B.R);      /* Rouse et al. 1974 */
    if (B.G && B.N) st.ix.NDWI = nd(B.G, B.N);      /* McFeeters 1996 */
    if (B.G && B.S1) st.ix.MNDWI = nd(B.G, B.S1);   /* Xu 2006 */
    if (B.S1 && B.N) st.ix.NDBI = nd(B.S1, B.N);    /* Zha, Gao & Ni 2003 */
    var bright = new Float32Array(n), keys = ['R', 'G', 'B', 'N', 'P'].filter(function (k) { return B[k]; });
    for (var i = 0; i < n; i++) { var s = 0; keys.forEach(function (k) { s += B[k][i]; }); bright[i] = s / keys.length; }
    st.bright = bright;
    var tex = new Float32Array(n), w = st.w, h = st.h; /* coefficient of variation of brightness in a 3×3 window */
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var sm = 0, s2 = 0, c = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; var v = bright[yy * w + xx]; if (isNaN(v)) continue; sm += v; s2 += v * v; c++; } var m = sm / c, sd = Math.sqrt(Math.max(0, s2 / c - m * m)); tex[y * w + x] = c > 1 && m ? sd / Math.abs(m) : 0; }
    st.tex = tex;
    st.spectral = !!(B.R && B.N);
    st.feat = []; ['B', 'G', 'R', 'N', 'S1', 'S2', 'P'].forEach(function (k) { if (B[k]) st.feat.push(B[k]); }); Object.keys(st.ix).forEach(function (k) { st.feat.push(st.ix[k]); }); st.feat.push(st.tex);
  }

  /* ------------------------------------------------------------ display */
  function rgbCanvas(st) {
    var c = document.createElement('canvas'); c.width = st.w; c.height = st.h; var g = c.getContext('2d'), im = g.createImageData(st.w, st.h), B = st.bands;
    var ch = B.R && B.G && B.B ? [B.R, B.G, B.B] : B.N && B.R && B.G ? [B.N, B.R, B.G] : [B.P || st.bright, B.P || st.bright, B.P || st.bright];
    var lim = ch.map(function (A) { var v = []; for (var i = 0; i < A.length; i++) if (!isNaN(A[i])) v.push(A[i]); v.sort(function (a, b) { return a - b; }); return [v[Math.floor(v.length * 0.02)], v[Math.floor(v.length * 0.98)]]; });
    for (var i = 0; i < st.w * st.h; i++) { for (var k = 0; k < 3; k++) { var A = ch[k], l = lim[k]; im.data[4 * i + k] = Math.max(0, Math.min(255, (A[i] - l[0]) / (l[1] - l[0] || 1) * 255)); } im.data[4 * i + 3] = st.mask[i] ? 255 : 0; }
    g.putImageData(im, 0, 0); return c;
  }
  function clsCanvas(st, cls) {
    var c = document.createElement('canvas'); c.width = st.w; c.height = st.h; var g = c.getContext('2d'), im = g.createImageData(st.w, st.h);
    for (var i = 0; i < st.w * st.h; i++) { var k = cls[i]; if (!k) continue; var col = CL[k][2]; im.data[4 * i] = parseInt(col.substr(1, 2), 16); im.data[4 * i + 1] = parseInt(col.substr(3, 2), 16); im.data[4 * i + 2] = parseInt(col.substr(5, 2), 16); im.data[4 * i + 3] = st.inPlot[i] ? 255 : 90; }
    g.putImageData(im, 0, 0); return c;
  }
  function showImage() { var st = S.stack; st.rgbUrl = rgbCanvas(st).toDataURL(); S.view = 'rgb'; showOv(); map.fitBounds([[st.bb.s, st.bb.w], [st.bb.n, st.bb.e]]); }
  function showOv() {
    var st = S.stack; if (ovImg) { map.removeLayer(ovImg); ovImg = null; } if (!st) return;
    var url = S.view === 'rgb' ? st.rgbUrl : S.view === 'cls' && S.cls ? S.clsUrl : null, op = +$('#imOp').value / 100;
    if (url) { ovImg = L.imageOverlay(url, [[st.bb.s, st.bb.w], [st.bb.n, st.bb.e]], { opacity: op, interactive: true, className: 'pix' }).addTo(map); ovImg.on('click', onImgClick); }
    if (plotL) plotL.bringToFront(); drawSamples();
  }
  function cellOf(ll) { var st = S.stack, x = Math.floor((ll.lng - st.bb.w) / (st.bb.e - st.bb.w) * st.w), y = Math.floor((st.bb.n - ll.lat) / (st.bb.n - st.bb.s) * st.h); return x >= 0 && y >= 0 && x < st.w && y < st.h ? y * st.w + x : -1; }
  function llOf(i) { var st = S.stack, x = i % st.w, y = (i / st.w) | 0; return [st.bb.n - (y + 0.5) / st.h * (st.bb.n - st.bb.s), st.bb.w + (x + 0.5) / st.w * (st.bb.e - st.bb.w)]; }

  /* ------------------------------------------------------------ classification */
  function renderCls() {
    var st = S.stack, box = $('#imCls');
    var h = '<div class="chips" id="imMeth">' + (st.spectral ? '<button class="chip" data-m="rules">' + t('آلي بالمؤشرات الطيفية', 'Automatic, spectral indices') + '</button>' : '') + '<button class="chip" data-m="km">' + t('آلي بالتجميع (للصور الرمادية)', 'Automatic clustering (grey images)') + '</button><button class="chip" data-m="train">' + t('بعينات تدريب تختارها', 'With training samples you pick') + '</button></div>';
    if (!st.spectral && S.method === 'rules') S.method = 'km';
    if (S.method === 'rules') h += '<div class="grid2"><label class="f"><span>' + t('حد النبات (NDVI)', 'Vegetation threshold (NDVI)') + ' <b class="num" id="vVeg">' + S.th.veg.toFixed(2) + '</b></span><input type="range" min="0.05" max="0.6" step="0.01" value="' + S.th.veg + '" id="thVeg"></label><label class="f"><span>' + t('حد ملمس المباني', 'Building texture threshold') + ' <b class="num" id="vTex">' + S.th.tex.toFixed(2) + '</b></span><input type="range" min="0.02" max="0.4" step="0.01" value="' + S.th.tex + '" id="thTex"></label></div><p class="small mute" style="margin:0">' + t('الماء: MNDWI أو NDWI أكبر من صفر. النبات: NDVI فوق الحد. ما تبقى يُفصل إلى مبانٍ أو تربة بتباين السطوع بين البكسل وجيرانه. الحدّان قيمتان ابتدائيتان؛ اضبطهما وأنت ترى النتيجة، أو أضف عينات تحقق لتعرف الدقة.', 'Water: MNDWI or NDWI above zero. Vegetation: NDVI above the threshold. The rest is split into buildings or soil by how much brightness varies between a pixel and its neighbours. Both thresholds are starting values: adjust them while watching the result, or add check samples to measure the accuracy.') + '</p>';
    if (S.method === 'km') h += '<label class="f" style="max-width:240px"><span>' + t('عدد المجموعات', 'Number of groups') + '</span><select class="in" id="kmK">' + [3, 4, 5, 6].map(function (k) { return '<option' + ((S.kmK || 4) === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label><div id="kmNames"></div>';
    if (S.method === 'train') h += '<p class="small" style="margin:0">' + t('اختر صنفًا ثم انقر على الصورة في الخريطة فوق أمثلة واضحة منه (5 نقرات على الأقل لكل صنف موجود).', 'Choose a class, then click clear examples of it on the image in the map (at least 5 clicks for each class present).') + '</p>' + palette('tr');
    h += '<div class="row-btns"><button class="btn primary sm" id="imRun">' + t('صنّف', 'Classify') + '</button></div>';
    box.innerHTML = h;
    $$('#imMeth [data-m]').forEach(function (b) { b.classList.toggle('on', b.dataset.m === S.method); b.onclick = function () { S.method = b.dataset.m; S.pick = S.method === 'train' ? 'tr' : null; renderCls(); }; });
    var tv = $('#thVeg'); if (tv) { tv.oninput = function () { S.th.veg = +tv.value; $('#vVeg').textContent = S.th.veg.toFixed(2); if (S.cls) classify(); }; $('#thTex').oninput = function () { S.th.tex = +this.value; $('#vTex').textContent = S.th.tex.toFixed(2); if (S.cls) classify(); }; }
    var kk = $('#kmK'); if (kk) kk.onchange = function () { S.kmK = +kk.value; S.km = null; S.kmNames = []; if (S.cls) classify(); };
    bindPalette('tr');
    $('#imRun').onclick = classify;
    if (S.km) renderKmNames();
  }
  function palette(set) { return '<div class="chips" data-pal="' + set + '">' + CL.slice(1).map(function (c, i) { return '<button class="chip" data-pc="' + (i + 1) + '"><span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + c[2] + '"></span> ' + esc(t(c[0], c[1])) + ' <span class="num mute" data-cnt="' + set + (i + 1) + '"></span></button>'; }).join('') + '<button class="chip" data-pundo="' + set + '">' + t('تراجع', 'Undo') + '</button></div>'; }
  function bindPalette(set) {
    var pal = $('[data-pal="' + set + '"]'); if (!pal) return;
    $$('[data-pc]', pal).forEach(function (b) { b.onclick = function () { S.pick = set; S.pickC = +b.dataset.pc; $$('[data-pc]', pal).forEach(function (x) { x.classList.toggle('on', x === b); }); if (S.view === 'none') { S.view = 'rgb'; showOv(); } }; });
    $('[data-pundo="' + set + '"]', pal).onclick = function () { (set === 'tr' ? S.samples : S.valid).pop(); counts(); drawSamples(); };
    counts();
  }
  function counts() { [['tr', S.samples], ['va', S.valid]].forEach(function (p) { for (var k = 1; k <= NC; k++) { var el = $('[data-cnt="' + p[0] + k + '"]'); if (el) { var n = p[1].filter(function (s) { return s.c === k; }).length; el.textContent = n ? n : ''; } } }); }
  function onImgClick(e) {
    if (S.gcpPick) return;
    var i = cellOf(e.latlng); if (i < 0) return;
    if (S.pick === 'tr' && S.pickC) { S.samples.push({ i: i, c: S.pickC }); counts(); drawSamples(); }
    else if (S.pick === 'va' && S.pickC) { S.valid.push({ i: i, c: S.pickC }); counts(); drawSamples(); if (S.cls) results(); }
  }
  var sampL = null;
  function drawSamples() { if (sampL) map.removeLayer(sampL); sampL = L.layerGroup().addTo(map); if (!S.stack) return; S.samples.concat(S.valid.map(function (v) { return { i: v.i, c: v.c, v: 1 }; })).forEach(function (s) { L.circleMarker(llOf(s.i), { radius: s.v ? 6 : 4, color: s.v ? '#000' : '#fff', weight: s.v ? 2 : 1.5, fillColor: CL[s.c][2], fillOpacity: 1, interactive: false }).addTo(sampL); }); }

  function classify() {
    var st = S.stack, n = st.w * st.h, cls = new Uint8Array(n);
    if (S.method === 'rules') {
      var wi = st.ix.MNDWI || st.ix.NDWI, nv = st.ix.NDVI, nir = st.bands.N, refl = levelOf()[1] === 'refl' || levelOf()[1] === 'toa';
      /* water absorbs near infrared strongly; a bright roof can push MNDWI just above zero, so reflectance images also need low NIR */
      for (var i = 0; i < n; i++) { if (!st.mask[i]) continue; if (wi && wi[i] > 0 && (!refl || nir[i] < 0.15)) cls[i] = 1; else if (nv[i] >= S.th.veg) cls[i] = 2; else cls[i] = st.tex[i] >= S.th.tex ? 4 : 3; }
    } else if (S.method === 'km') {
      if (!S.km) S.km = kmeans(st, S.kmK || 4);
      if (!S.kmNames.length) S.kmNames = S.km.order.map(function (c, r) { var k = S.km.order.length; return r === 0 ? 1 : r === k - 1 ? 3 : r === 1 && k > 3 ? 2 : 4; });
      for (var j = 0; j < n; j++) if (st.mask[j]) cls[j] = S.kmNames[S.km.rank[S.km.lab[j]]] || 5;
      renderKmNames();
    } else {
      var used = {}; S.samples.forEach(function (s) { used[s.c] = (used[s.c] || 0) + 1; });
      var ks = Object.keys(used).map(Number); if (ks.length < 2) return IA.toast(t('أضف عينات لصنفين على الأقل.', 'Add samples for at least two classes.'), 'bad');
      var model = train(st, S.samples); for (var q = 0; q < n; q++) if (st.mask[q]) cls[q] = predict(model, st, q);
    }
    S.cls = cls; S.clsUrl = clsCanvas(st, cls).toDataURL(); S.view = 'cls'; showOv(); results();
  }
  /* k-means on brightness and texture, k-means++ start (Arthur & Vassilvitskii 2007) */
  function kmeans(st, k) {
    var n = st.w * st.h, X = [], idx = []; for (var i = 0; i < n; i++) if (st.mask[i]) { X.push([st.bright[i], st.tex[i]]); idx.push(i); }
    var sd = [0, 1].map(function (d) { var m = X.reduce(function (s, x) { return s + x[d]; }, 0) / X.length; return Math.sqrt(X.reduce(function (s, x) { return s + (x[d] - m) * (x[d] - m); }, 0) / X.length) || 1; });
    var Z = X.map(function (x) { return [x[0] / sd[0], x[1] / sd[1]]; }), rnd = mulberry(7), C = [Z[Math.floor(rnd() * Z.length)]];
    while (C.length < k) { var D = Z.map(function (z) { return Math.min.apply(0, C.map(function (c) { return (z[0] - c[0]) * (z[0] - c[0]) + (z[1] - c[1]) * (z[1] - c[1]); })); }), sum = D.reduce(function (s, x) { return s + x; }, 0), r = rnd() * sum, acc = 0, pick = 0; for (var p = 0; p < D.length; p++) { acc += D[p]; if (acc >= r) { pick = p; break; } } C.push(Z[pick]); }
    var lab = new Int32Array(Z.length);
    for (var it = 0; it < 40; it++) { var moved = 0; for (var a = 0; a < Z.length; a++) { var best = 0, bd = 1e18; for (var c = 0; c < k; c++) { var dd = (Z[a][0] - C[c][0]) * (Z[a][0] - C[c][0]) + (Z[a][1] - C[c][1]) * (Z[a][1] - C[c][1]); if (dd < bd) { bd = dd; best = c; } } if (lab[a] !== best) { lab[a] = best; moved++; } }
      var S2 = C.map(function () { return [0, 0, 0]; }); for (var b = 0; b < Z.length; b++) { S2[lab[b]][0] += Z[b][0]; S2[lab[b]][1] += Z[b][1]; S2[lab[b]][2]++; } C = S2.map(function (s, ci) { return s[2] ? [s[0] / s[2], s[1] / s[2]] : C[ci]; }); if (!moved) break; }
    var full = new Int32Array(n).fill(-1); idx.forEach(function (ii, a2) { full[ii] = lab[a2]; });
    var order = C.map(function (c, ci) { return ci; }).sort(function (x, y) { return C[x][0] - C[y][0]; }), rank = []; order.forEach(function (ci, r) { rank[ci] = r; });
    return { lab: full, C: C.map(function (c) { return [c[0] * sd[0], c[1] * sd[1]]; }), order: order, rank: rank };
  }
  function renderKmNames() {
    var box = $('#kmNames'); if (!box || !S.km) return;
    box.innerHTML = '<p class="small mute" style="margin:4px 0">' + t('المجموعات مرتبة من الأغمق إلى الأفتح. اختر ما يمثله كل منها في هذه الصورة:', 'Groups are ordered from darkest to brightest. Choose what each one is in this image:') + '</p>' + S.km.order.map(function (ci, r) { var c = S.km.C[ci]; return '<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span class="num small" style="width:120px">' + t('مجموعة ', 'Group ') + (r + 1) + ' <span class="mute">(' + F(c[0], 2) + ')</span></span><select class="in" style="height:34px" data-km="' + r + '">' + CL.slice(1).map(function (cl, i) { return '<option value="' + (i + 1) + '"' + (S.kmNames[r] === i + 1 ? ' selected' : '') + '>' + esc(t(cl[0], cl[1])) + '</option>'; }).join('') + '</select></div>'; }).join('');
    $$('[data-km]', box).forEach(function (s) { s.onchange = function () { S.kmNames[+s.dataset.km] = +s.value; classify(); }; });
  }
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var q = Math.imul(a ^ a >>> 15, 1 | a); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; }; }
  /* minimum distance to class means on standardised features (a Gaussian classifier with independent features) */
  function train(st, samples) {
    var nf = st.feat.length, cls = {}, all = [];
    samples.forEach(function (s) { var x = st.feat.map(function (A) { return A[s.i]; }); if (x.some(isNaN)) return; (cls[s.c] = cls[s.c] || []).push(x); all.push(x); });
    var sd = []; for (var f = 0; f < nf; f++) { var m = all.reduce(function (s, x) { return s + x[f]; }, 0) / all.length; sd[f] = Math.sqrt(all.reduce(function (s, x) { return s + (x[f] - m) * (x[f] - m); }, 0) / all.length) || 1; }
    var M = {}; Object.keys(cls).forEach(function (c) { var X = cls[c], mu = [], v = []; for (var f2 = 0; f2 < nf; f2++) { mu[f2] = X.reduce(function (s, x) { return s + x[f2]; }, 0) / X.length; v[f2] = Math.max(0.05, X.reduce(function (s, x) { return s + Math.pow((x[f2] - mu[f2]) / sd[f2], 2); }, 0) / X.length); } M[c] = { mu: mu, v: v }; });
    return { M: M, sd: sd };
  }
  function predict(model, st, i) { var best = 5, bd = 1e18; Object.keys(model.M).forEach(function (c) { var m = model.M[c], d = 0; for (var f = 0; f < st.feat.length; f++) { var z = (st.feat[f][i] - m.mu[f]) / model.sd[f]; d += z * z / m.v[f] + Math.log(m.v[f]); } if (d < bd) { bd = d; best = +c; } }); return best; }

  /* ------------------------------------------------------------ results, accuracy (Olofsson et al. 2014), history */
  function results() {
    var st = S.stack, cls = S.cls, cnt = new Array(NC + 1).fill(0), tot = 0;
    for (var i = 0; i < cls.length; i++) if (cls[i] && st.inPlot[i]) { cnt[cls[i]]++; tot++; }
    var area = tot * st.pxArea, A = (st.clip ? FD.area(S.ring) : area);
    S.pct = {}; for (var k = 1; k <= NC; k++) S.pct[k] = tot ? cnt[k] / tot * 100 : 0;
    var h = '<div class="pct">' + CL.slice(1).map(function (c, j) { var p = S.pct[j + 1]; return p > 0 ? '<span style="flex:' + p + ';background:' + c[2] + '" title="' + esc(t(c[0], c[1])) + '"></span>' : ''; }).join('') + '</div>';
    h += '<div class="kv">' + CL.slice(1).map(function (c, j) { var p = S.pct[j + 1]; return '<div><span><span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + c[2] + '"></span> ' + esc(t(c[0], c[1])) + '</span><span class="num">' + F(p, 1) + ' % · ' + F(p / 100 * A, 0) + t(' م²', ' m²') + '</span></div>'; }).join('') + '</div>';
    h += '<p class="small mute" style="margin:0">' + t('حجم البكسل في الشبكة ', 'Grid pixel ') + F(Math.sqrt(st.pxArea), 1) + t(' م · بكسلات القطعة ', ' m · plot pixels ') + F(tot, 0) + (st.clip && tot < 30 ? ' · <b>' + t('القطعة صغيرة جدًا نسبة إلى دقة الصورة؛ النسب تقريبية جدًا.', 'The plot is very small for the image resolution; the percentages are very rough.') + '</b>' : '') + '</p>';
    /* accuracy */
    h += '<details class="more"' + (S.valid.length ? ' open' : '') + '><summary>' + t('تحقق من الدقة', 'Check the accuracy') + '</summary><p class="small" style="margin:0 0 8px">' + t('الطريقة الصارمة: يختار التطبيق بكسلات عشوائية من كل صنف في الخريطة، وتحدد أنت صنفها الحقيقي بالنظر. ثم تُحسب مصفوفة الخطأ والدقة الكلية ودقة كل صنف، وتُصحَّح المساحات مع فاصل ثقة 95 % وفق Olofsson وآخرين (2014).', 'The rigorous way: the app picks random pixels from each mapped class and you set their true class by looking. Then the error matrix, overall and per-class accuracy are computed, and the areas are corrected with a 95 % confidence interval following Olofsson et al. (2014).') + '</p><div class="row-btns"><button class="btn sm" id="vaRand">' + t('اختر 10 بكسلات عشوائية لكل صنف', 'Pick 10 random pixels per class') + '</button></div><div id="vaQ"></div>' + palette('va') + '<div id="vaOut"></div></details>';
    h += '<div class="row-btns"><button class="btn primary sm" id="imSave">' + t('احفظ في سجل القطعة', 'Save to the plot history') + '</button><button class="btn sm" id="imPng">' + t('نزّل خريطة التصنيف (PNG)', 'Download the class map (PNG)') + '</button><button class="btn sm" id="imCsv">' + t('نزّل الأرقام (CSV)', 'Download the numbers (CSV)') + '</button></div>';
    $('#imRes').innerHTML = h; $('#imResBox').hidden = false;
    bindPalette('va'); accuracy();
    $('#vaRand').onclick = randomValid;
    $('#imSave').onclick = saveHist;
    $('#imPng').onclick = function () { var a = document.createElement('a'); a.href = S.clsUrl; a.download = 'classes_' + (S.date || 'image') + '.png'; a.click(); };
    $('#imCsv').onclick = function () { FD.download('classes_' + (S.date || 'image') + '.csv', '﻿class,percent,area_m2\n' + CL.slice(1).map(function (c, j) { return c[1] + ',' + S.pct[j + 1].toFixed(2) + ',' + (S.pct[j + 1] / 100 * A).toFixed(1); }).join('\n') + '\n', 'text/csv'); };
  }
  function randomValid() {
    var st = S.stack, by = {}; for (var i = 0; i < S.cls.length; i++) if (S.cls[i] && st.inPlot[i]) (by[S.cls[i]] = by[S.cls[i]] || []).push(i);
    var rnd = mulberry(Date.now() & 0xffff), q = []; Object.keys(by).forEach(function (c) { var a = by[c].slice(); for (var k = 0; k < Math.min(10, a.length); k++) { var j = k + Math.floor(rnd() * (a.length - k)), tmp = a[k]; a[k] = a[j]; a[j] = tmp; q.push(a[k]); } });
    S.vq = q; S.vqi = 0; askValid();
  }
  function askValid() {
    var box = $('#vaQ'); if (!S.vq || S.vqi >= S.vq.length) { box.innerHTML = S.vq ? '<p class="small">' + t('انتهت العينات.', 'Samples done.') + '</p>' : ''; S.vq = null; return; }
    var i = S.vq[S.vqi], ll = llOf(i); map.setView(ll, Math.max(map.getZoom(), 18)); S.view = 'rgb'; showOv();
    if (S.vqMk) map.removeLayer(S.vqMk); S.vqMk = L.circleMarker(ll, { radius: 10, color: '#FFD166', weight: 3, fill: false }).addTo(map);
    box.innerHTML = '<p class="small" style="margin:0">' + t('العينة ', 'Sample ') + (S.vqi + 1) + ' / ' + S.vq.length + ': ' + t('ما الصنف الحقيقي داخل الدائرة الصفراء؟', 'What is really inside the yellow circle?') + '</p><div class="chips">' + CL.slice(1).map(function (c, j) { return '<button class="chip" data-vq="' + (j + 1) + '">' + esc(t(c[0], c[1])) + '</button>'; }).join('') + '<button class="chip" data-vq="0">' + t('تخطَّ', 'Skip') + '</button></div>';
    $$('[data-vq]', box).forEach(function (b) { b.onclick = function () { var c = +b.dataset.vq; if (c) S.valid.push({ i: i, c: c }); S.vqi++; counts(); accuracy(); if (S.vqi >= S.vq.length && S.vqMk) { map.removeLayer(S.vqMk); S.vqMk = null; } askValid(); }; });
  }
  function accuracy() {
    var out = $('#vaOut'); if (!out) return; S.acc = null;
    var st = S.stack, V = S.valid.filter(function (v) { return S.cls[v.i] && st.inPlot[v.i]; }); if (V.length < 5) { out.innerHTML = V.length ? '<p class="small mute">' + t('أضف عينات أكثر (5 على الأقل) لحساب الدقة.', 'Add more samples (at least 5) to compute the accuracy.') + '</p>' : ''; return; }
    var K = []; for (var k = 1; k <= NC; k++) if (V.some(function (v) { return v.c === k || S.cls[v.i] === k; })) K.push(k);
    var n = {}, ni = {}; K.forEach(function (a) { n[a] = {}; ni[a] = 0; K.forEach(function (b) { n[a][b] = 0; }); }); V.forEach(function (v) { n[S.cls[v.i]][v.c]++; ni[S.cls[v.i]]++; });
    var Wt = {}, tot = 0; K.forEach(function (a) { Wt[a] = 0; }); for (var i = 0; i < S.cls.length; i++) if (S.cls[i] && st.inPlot[i] && Wt[S.cls[i]] != null) { Wt[S.cls[i]]++; tot++; } K.forEach(function (a) { Wt[a] /= tot || 1; });
    /* p̂_ij = W_i n_ij / n_i·  (map class i, reference class j) */
    var p = {}; K.forEach(function (a) { p[a] = {}; K.forEach(function (b) { p[a][b] = ni[a] ? Wt[a] * n[a][b] / ni[a] : 0; }); });
    var OA = K.reduce(function (s, a) { return s + p[a][a]; }, 0), Atot = st.clip ? FD.area(S.ring) : tot * st.pxArea;
    var rows = K.map(function (j) {
      var pj = K.reduce(function (s, a) { return s + p[a][j]; }, 0), se = Math.sqrt(K.reduce(function (s, a) { return s + (ni[a] > 1 ? Wt[a] * Wt[a] * (n[a][j] / ni[a]) * (1 - n[a][j] / ni[a]) / (ni[a] - 1) : 0); }, 0));
      return { k: j, UA: ni[j] ? n[j][j] / ni[j] : NaN, PA: pj ? p[j][j] / pj : NaN, area: pj * Atot, ci: 1.96 * se * Atot, mapped: Wt[j] * Atot };
    });
    /* Cohen's kappa on the sample counts */
    var N = V.length, po = K.reduce(function (s, a) { return s + n[a][a]; }, 0) / N, pe = K.reduce(function (s, a) { var r = ni[a] / N, c = V.filter(function (v) { return v.c === a; }).length / N; return s + r * c; }, 0), kappa = (po - pe) / (1 - pe || 1);
    S.acc = { oa: OA, kappa: kappa, n: N, rows: rows };
    out.innerHTML = '<div class="kv"><div><span>' + t('الدقة الكلية (موزونة بالمساحة)', 'Overall accuracy (area-weighted)') + '</span><span class="num">' + F(OA * 100, 1) + ' %</span></div><div><span>' + t('معامل كابا', 'Kappa') + '</span><span class="num">' + F(kappa, 2) + '</span></div><div><span>' + t('عدد عينات التحقق', 'Check samples') + '</span><span class="num">' + N + '</span></div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + t('الصنف', 'Class') + '</th><th>' + t('دقة المستخدم', "User's acc.") + '</th><th>' + t('دقة المنتج', "Producer's acc.") + '</th><th>' + t('المساحة في الخريطة', 'Mapped area') + '</th><th>' + t('المساحة المصححة ± 95 %', 'Adjusted area ± 95 %') + '</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td>' + esc(t(CL[r.k][0], CL[r.k][1])) + '</td><td class="num">' + (isNaN(r.UA) ? '—' : F(r.UA * 100, 0) + ' %') + '</td><td class="num">' + (isNaN(r.PA) ? '—' : F(r.PA * 100, 0) + ' %') + '</td><td class="num">' + F(r.mapped, 0) + '</td><td class="num">' + F(r.area, 0) + ' ± ' + F(r.ci, 0) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="small mute" style="margin:0">' + t('المساحات بالمتر المربع. التصحيح والفاصل صحيحان إحصائيًا حين تُختار العينات عشوائيًا (الزر أعلاه)، لا بالنقر الحر.', 'Areas in square metres. The correction and interval are statistically valid when samples are picked at random (the button above), not by free clicking.') + '</p>';
  }
  /* history kept on this device; one entry per image */
  var HK = 'ia_imghist';
  function plotKey() { return S.plotId || (S.ring.length >= 3 ? 'r' + G.centroid(S.ring).map(function (v) { return v.toFixed(5); }).join(',') : 'none'); }
  function allHist() { return IA.store.get(HK, []); }
  function saveHist() {
    if (!S.date) return IA.toast(t('أدخل تاريخ الالتقاط أولًا.', 'Enter the acquisition date first.'), 'bad');
    var st = S.stack, gw = Math.min(st.w, 160), gh = Math.min(st.h, 160), grid = [];
    for (var y = 0; y < gh; y++) for (var x = 0; x < gw; x++) grid.push(S.cls[Math.floor((y + 0.5) / gh * st.h) * st.w + Math.floor((x + 0.5) / gw * st.w)]);
    var e = { id: IA.uid('H'), plot: plotKey(), plotName: S.plotName || '', date: S.date, sat: S.sat, satName: (SATS.filter(function (s) { return s[0] === S.sat; })[0] || [0, ''])[1], level: levelOf()[1], method: S.method, pct: S.pct, acc: S.acc ? { oa: S.acc.oa, kappa: S.acc.kappa, n: S.acc.n } : null, res: Math.sqrt(st.pxArea), bb: st.bb, gw: gw, gh: gh, rle: rle(grid), files: S.files.map(function (f) { return f.name; }).slice(0, 8), at: new Date().toISOString() };
    var H = allHist().filter(function (x) { return !(x.plot === e.plot && x.date === e.date && x.sat === e.sat); }); H.push(e);
    try { localStorage.setItem(HK, JSON.stringify(H)); IA.toast(t('حُفظت في سجل القطعة على هذا الجهاز.', 'Saved to the plot history on this device.'), 'ok'); } catch (err) { IA.toast(t('ذاكرة المتصفح ممتلئة؛ احذف سجلات قديمة.', 'Browser storage is full; delete old entries.'), 'bad'); }
    hist();
  }
  function rle(a) { var o = [], i = 0; while (i < a.length) { var v = a[i], n = 1; while (i + n < a.length && a[i + n] === v) n++; o.push(v, n); i += n; } return o; }
  function unrle(r) { var o = []; for (var i = 0; i < r.length; i += 2) for (var k = 0; k < r[i + 1]; k++) o.push(r[i]); return o; }
  function hist() {
    var box = $('#imHist'); if (!box) return;
    var key = plotKey(), H = allHist().filter(function (x) { return x.plot === key; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (!H.length) { box.innerHTML = '<p class="small mute" style="margin:0">' + t('لا توجد صور محللة لهذه القطعة بعد. حلّل صورًا من سنوات مختلفة واحفظها لتظهر هنا كخط زمني.', 'No analysed images for this plot yet. Analyse images from different years and save them to see a timeline here.') + '</p>'; return; }
    var W = 560, rowH = 26, Hh = H.length * rowH + 24, svg = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" width="100%" style="max-width:' + W + 'px" font-size="11" font-family="Manrope,sans-serif">';
    H.forEach(function (e, r) { var x = 110, y = 6 + r * rowH; svg += '<text x="4" y="' + (y + 15) + '">' + esc(e.date) + '</text>'; CL.slice(1).forEach(function (c, j) { var w = (e.pct[j + 1] || 0) / 100 * (W - 120); if (w > 0) svg += '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + w.toFixed(1) + '" height="' + (rowH - 6) + '" fill="' + c[2] + '"><title>' + esc(c[1]) + ' ' + (e.pct[j + 1] || 0).toFixed(1) + ' %</title></rect>'; x += w; }); });
    svg += '</svg>';
    box.innerHTML = '<div class="svgbox" dir="ltr">' + svg + '</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + t('التاريخ', 'Date') + '</th><th>' + t('المصدر', 'Source') + '</th>' + CL.slice(1).map(function (c) { return '<th><span class="dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + c[2] + '"></span> ' + esc(t(c[0], c[1]).split(' ')[0]) + '</th>'; }).join('') + '<th>' + t('الدقة', 'Accuracy') + '</th><th></th></tr></thead><tbody>' +
      H.map(function (e) { return '<tr><td class="num">' + esc(e.date) + '</td><td class="ltr small">' + esc(e.satName || e.sat || '—') + '<br><span class="mute">' + F(e.res, 1) + ' m</span></td>' + CL.slice(1).map(function (c, j) { return '<td class="num">' + F(e.pct[j + 1] || 0, 0) + '</td>'; }).join('') + '<td class="num">' + (e.acc ? F(e.acc.oa * 100, 0) + ' %' : '—') + '</td><td><button class="btn sm" data-hdel="' + esc(e.id) + '">' + t('احذف', 'Delete') + '</button></td></tr>'; }).join('') + '</tbody></table></div>' +
      (H.length >= 2 ? '<div class="row-btns"><select class="in" id="chA" style="max-width:180px">' + H.map(function (e, i) { return '<option value="' + i + '"' + (i === 0 ? ' selected' : '') + '>' + esc(e.date) + '</option>'; }).join('') + '</select><span>→</span><select class="in" id="chB" style="max-width:180px">' + H.map(function (e, i) { return '<option value="' + i + '"' + (i === H.length - 1 ? ' selected' : '') + '>' + esc(e.date) + '</option>'; }).join('') + '</select><button class="btn sm" id="chGo">' + t('مصفوفة التغير', 'Change matrix') + '</button></div><div id="chOut"></div>' : '') +
      '<div class="row-btns"><button class="btn sm" id="hCsv">' + t('نزّل السجل (CSV)', 'Download the history (CSV)') + '</button></div>';
    $$('[data-hdel]', box).forEach(function (b) { b.onclick = function () { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = t('تأكيد', 'Confirm'); return; } IA.store.set(HK, allHist().filter(function (x) { return x.id !== b.dataset.hdel; })); hist(); }; });
    var cg = $('#chGo'); if (cg) cg.onclick = function () { change(H[+$('#chA').value], H[+$('#chB').value]); };
    $('#hCsv').onclick = function () { FD.download('plot_history.csv', '﻿date,source,resolution_m,' + CL.slice(1).map(function (c) { return c[1].replace(/,/g, ''); }).join(',') + ',overall_accuracy\n' + H.map(function (e) { return [e.date, '"' + (e.satName || e.sat) + '"', e.res.toFixed(1)].concat(CL.slice(1).map(function (c, j) { return (e.pct[j + 1] || 0).toFixed(2); })).concat([e.acc ? (e.acc.oa * 100).toFixed(1) : '']).join(','); }).join('\n') + '\n', 'text/csv'); };
  }
  function change(a, b) {
    var ring = S.ring.length >= 3 ? S.ring : null, bb = ring ? G.bbox(ring, 0) : { s: Math.max(a.bb.s, b.bb.s), n: Math.min(a.bb.n, b.bb.n), w: Math.max(a.bb.w, b.bb.w), e: Math.min(a.bb.e, b.bb.e) }, N = 80;
    var ga = unrle(a.rle), gb = unrle(b.rle), M = []; for (var i = 0; i <= NC; i++) { M.push(new Array(NC + 1).fill(0)); }
    var at = function (e, g, la, lo) { var x = Math.floor((lo - e.bb.w) / (e.bb.e - e.bb.w) * e.gw), y = Math.floor((e.bb.n - la) / (e.bb.n - e.bb.s) * e.gh); return x >= 0 && y >= 0 && x < e.gw && y < e.gh ? g[y * e.gw + x] : 0; };
    var cnt = 0; for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) { var la = bb.n - (y + 0.5) / N * (bb.n - bb.s), lo = bb.w + (x + 0.5) / N * (bb.e - bb.w); if (ring && !G.inPoly(la, lo, ring)) continue; var p = at(a, ga, la, lo), q = at(b, gb, la, lo); if (!p || !q) continue; M[p][q]++; cnt++; }
    if (!cnt) { $('#chOut').innerHTML = '<p class="small mute">' + t('الصورتان لا تتداخلان فوق القطعة.', 'The two images do not overlap over the plot.') + '</p>'; return; }
    var Ar = ring ? FD.area(ring) : 0, unit = Ar ? function (v) { return F(v / cnt * Ar, 0); } : function (v) { return F(v / cnt * 100, 1) + ' %'; };
    $('#chOut').innerHTML = '<p class="small" style="margin:0">' + t('الصفوف: ', 'Rows: ') + esc(a.date) + t(' · الأعمدة: ', ' · columns: ') + esc(b.date) + (Ar ? t(' · بالمتر المربع', ' · in m²') : '') + '</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th>' + CL.slice(1).map(function (c) { return '<th>' + esc(t(c[0], c[1]).split(' ')[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' + CL.slice(1).map(function (c, i) { return '<tr><th>' + esc(t(c[0], c[1]).split(' ')[0]) + '</th>' + CL.slice(1).map(function (_, j) { var v = M[i + 1][j + 1]; return '<td class="num"' + (i === j ? ' style="background:var(--surface-2)"' : '') + '>' + (v ? unit(v) : '·') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div><p class="small mute" style="margin:0">' + t('القطر = بقي كما هو. الخلايا الأخرى = تحوّل من صنف إلى آخر. الفرق في دقة الصورتين يضيف خطأً عند الحدود.', 'Diagonal = unchanged. Other cells = changed from one class to another. Different image resolutions add error at the edges.') + '</p>';
  }

  /* ------------------------------------------------------------ georeferencing with control points (affine, least squares) */
  function gcpStart() {
    var f = S.files.filter(function (x) { return x.img && !x.img.geo.ok; })[0]; if (!f) return;
    S.gcp = { f: f, pts: [], cur: null, zoom: null }; $('#imGcpBox').hidden = false; S.gcpPick = true;
    var im = f.img, step = Math.max(1, Math.ceil(Math.max(im.width, im.height) / 900));
    im.readWindow(0, 0, 0, im.width, im.height, step).then(function (r) { S.gcp.over = r; gcpUI(); });
  }
  function gcpUI() {
    var g = S.gcp, box = $('#imGcp');
    box.innerHTML = '<p class="small" style="margin:0">' + t('انقر نقطة واضحة على الصورة (تقاطع طرق، زاوية بناء قديم، منعطف نهر)، ثم انقر النقطة نفسها على الخريطة. كرر لـ 4 نقاط أو أكثر موزعة على أطراف الصورة. انقر مرتين على الصورة لتكبير المنطقة.', 'Click a clear point on the image (road junction, old building corner, river bend), then click the same point on the map. Repeat for 4 or more points spread to the edges of the image. Double-click the image to zoom in.') + '</p><canvas id="gcpC" style="width:100%;border-radius:10px;background:#111;cursor:crosshair;touch-action:none"></canvas><div class="row-btns"><button class="btn sm" id="gcpOut" hidden>' + t('عرض الصورة كاملة', 'Whole image') + '</button><button class="btn sm" id="gcpUndo">' + t('احذف آخر نقطة', 'Remove the last point') + '</button><button class="btn primary sm" id="gcpOk">' + t('طبّق التثبيت', 'Apply') + '</button><button class="btn sm" id="gcpWld">' + t('نزّل ملف العالم', 'Download the world file') + '</button></div><div id="gcpList" class="small"></div>';
    drawGcp();
    var c = $('#gcpC');
    c.onclick = function (e) { var r = c.getBoundingClientRect(), v = g.zoom || g.over, sx = (e.clientX - r.left) / r.width * v.w, sy = (e.clientY - r.top) / r.height * v.h; g.cur = { px: v.x0 + sx * v.step, py: v.y0 + sy * v.step }; drawGcp(); };
    c.ondblclick = function (e) { if (g.zoom) return; var r = c.getBoundingClientRect(), v = g.over, px = v.x0 + (e.clientX - r.left) / r.width * v.w * v.step, py = v.y0 + (e.clientY - r.top) / r.height * v.h * v.step, im = g.f.img, half = 300; im.readWindow(0, px - half, py - half, px + half, py + half, 1).then(function (z) { g.zoom = z; $('#gcpOut').hidden = false; drawGcp(); }); };
    $('#gcpOut').onclick = function () { g.zoom = null; $('#gcpOut').hidden = true; drawGcp(); };
    $('#gcpUndo').onclick = function () { g.pts.pop(); gcpFit(); drawGcp(); };
    $('#gcpOk').onclick = function () { var fit = gcpFit(); if (!fit) return IA.toast(t('يلزم 3 نقاط على الأقل.', 'At least 3 points are needed.'), 'bad'); S.files.forEach(function (f) { if (f.img && !f.img.geo.ok) { var k = f.kind === 'raster' && f === g.f ? 1 : 1; f.img.geo = { ok: true, epsg: fit.epsg, a: fit.a * k, b: fit.b * k, c: fit.c, d: fit.d * k, e: fit.e * k, f: fit.f }; } }); S.gcpPick = false; $('#imGcpBox').hidden = true; if (gcpMk) { map.removeLayer(gcpMk); gcpMk = null; } renderInfo(); IA.toast(t('ثُبّتت الصورة. خطأ التثبيت (RMSE) ', 'Georeferenced. Fit error (RMSE) ') + F(fit.rmse, 1) + t(' م', ' m'), 'ok'); };
    $('#gcpWld').onclick = function () { var fit = gcpFit(); if (!fit) return; var sc = g.f.kind === 'raster' ? g.f.scale : 1; FD.download(g.f.name.replace(/\.[^.]+$/, '') + '.wld', [fit.a * sc, fit.d * sc, fit.b * sc, fit.e * sc, fit.c + fit.a * sc / 2 + fit.b * sc / 2, fit.f + fit.d * sc / 2 + fit.e * sc / 2].map(function (v) { return v.toFixed(8); }).join('\n') + '\n'); };
  }
  function drawGcp() {
    var g = S.gcp, v = g.zoom || g.over, c = $('#gcpC'); if (!c) return; c.width = v.w; c.height = v.h; var ctx = c.getContext('2d'), im = ctx.createImageData(v.w, v.h), s = stat(v.data);
    for (var i = 0; i < v.w * v.h; i++) { var q = Math.max(0, Math.min(255, (v.data[i] - s.p2) / (s.p98 - s.p2 || 1) * 255)); im.data[4 * i] = im.data[4 * i + 1] = im.data[4 * i + 2] = q; im.data[4 * i + 3] = 255; }
    ctx.putImageData(im, 0, 0);
    var mark = function (p, col, lab) { var x = (p.px - v.x0) / v.step, y = (p.py - v.y0) / v.step; ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, v.w / 300); ctx.beginPath(); ctx.arc(x, y, Math.max(6, v.w / 90), 0, 7); ctx.stroke(); ctx.fillStyle = col; ctx.font = 'bold ' + Math.max(12, v.w / 50) + 'px sans-serif'; ctx.fillText(lab, x + 8, y - 8); };
    g.pts.forEach(function (p, i) { mark(p, '#FFD166', String(i + 1)); }); if (g.cur) mark(g.cur, '#E07A3F', '+');
    var fit = gcpFit();
    $('#gcpList').innerHTML = g.pts.map(function (p, i) { return '<div class="ltr">' + (i + 1) + ': px ' + p.px.toFixed(1) + ', ' + p.py.toFixed(1) + ' → ' + p.ll[0].toFixed(6) + ', ' + p.ll[1].toFixed(6) + (fit && fit.res ? ' · ' + t('خطأ ', 'residual ') + F(fit.res[i], 1) + ' m' : '') + '</div>'; }).join('') + (fit ? '<b>' + t('خطأ التثبيت الكلي RMSE: ', 'Overall fit RMSE: ') + F(fit.rmse, 1) + t(' م', ' m') + '</b>' + (g.pts.length < 4 ? ' · ' + t('3 نقاط تعطي حلًا بلا تحقق؛ أضف نقطة رابعة على الأقل.', '3 points give a solution with no check; add at least a fourth.') : '') : '');
  }
  function gcpMap(ll) {
    var g = S.gcp; if (!g || !g.cur) return IA.toast(t('انقر النقطة على الصورة أولًا.', 'Click the point on the image first.'), 'bad');
    g.pts.push({ px: g.cur.px, py: g.cur.py, ll: [ll.lat, ll.lng] }); g.cur = null;
    if (gcpMk) map.removeLayer(gcpMk); gcpMk = L.layerGroup(g.pts.map(function (p, i) { return L.marker(p.ll, { icon: L.divIcon({ className: '', html: '<div class="pin" style="background:#C27A12">' + (i + 1) + '</div>', iconSize: [22, 22], iconAnchor: [11, 11] }) }); })).addTo(map);
    drawGcp();
  }
  function gcpFit() {
    var g = S.gcp; if (!g || g.pts.length < 3) return null;
    var zone = FD.zoneOf(g.pts[0].ll[1]), P = g.pts.map(function (p) { var u = FD.toUTM(p.ll[0], p.ll[1], zone); return [p.px, p.py, u.e, u.n]; });
    var solve = function (col) { /* normal equations for v = c + a·x + b·y */
      var A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0]; P.forEach(function (p) { var row = [1, p[0], p[1]]; for (var i = 0; i < 3; i++) { r[i] += row[i] * p[col]; for (var j = 0; j < 3; j++) A[i][j] += row[i] * row[j]; } });
      return gauss(A, r);
    };
    var X = solve(2), Y = solve(3); if (!X || !Y) return null;
    var res = P.map(function (p) { var ex = X[0] + X[1] * p[0] + X[2] * p[1] - p[2], ey = Y[0] + Y[1] * p[0] + Y[2] * p[1] - p[3]; return Math.hypot(ex, ey); });
    var rmse = P.length > 3 ? Math.sqrt(res.reduce(function (s, x) { return s + x * x; }, 0) / (P.length - 3)) : 0; /* radial residuals, 3 parameters per axis */
    return { epsg: 32600 + zone, c: X[0], a: X[1], b: X[2], f: Y[0], d: Y[1], e: Y[2], res: res, rmse: rmse };
  }
  function gauss(A, b) { var n = b.length, M = A.map(function (r, i) { return r.concat([b[i]]); }); for (var i = 0; i < n; i++) { var p = i; for (var k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; var tmp = M[i]; M[i] = M[p]; M[p] = tmp; if (Math.abs(M[i][i]) < 1e-12) return null; for (var k2 = i + 1; k2 < n; k2++) { var f = M[k2][i] / M[i][i]; for (var j = i; j <= n; j++) M[k2][j] -= f * M[i][j]; } } var x = new Array(n); for (var r = n - 1; r >= 0; r--) { var s = M[r][n]; for (var c = r + 1; c < n; c++) s -= M[r][c] * x[c]; x[r] = s / M[r][r]; } return x; }
  IM._test = { gcpFit: gcpFit, kmeans: kmeans, S: S };
})();
