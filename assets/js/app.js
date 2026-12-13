/* افحص أرضي — the system: plot drawing, checks, results, saving, lab, field requests, wells and users. */
(function () {
  'use strict';
  var IA = window.IA, G = window.GEO, C = window.CHECKS, LAB = window.LAB, L = window.L, FD = window.FIELD, RL = window.RELIEF;
  var $ = IA.$, $$ = IA.$$, t = IA.t, F = IA.fmt, esc = IA.esc;
  var S = { ring: [], drawing: false, radius: 5, results: {}, status: {}, sel: {}, plotId: '', reportId: '', user: null, addPoi: false, sigma: 0 };
  window.APP = { ring: function () { return S.ring; }, name: function () { return $('#pName').value.trim(); }, id: function () { return S.plotId; } };
  C.LIST.forEach(function (c) { S.sel[c.id] = true; S.status[c.id] = 'idle'; });
  var staff = function () { return S.user && (S.user.role === 'admin' || S.user.role === 'staff'); };

  /* ================================================================ session gate */
  IA.gate().then(function (u) {
    S.user = u; $('#who').textContent = (u.name || u.username) + ' · ' + roleName(u.role);
    $('#tabUsers').hidden = u.role !== 'admin'; $('#mUsers').hidden = u.role !== 'admin';
    initMap(); renderChecks(); go(location.hash.slice(1) || 'check');
  }).catch(function (e) { if (e && e.message !== 'no session') { $('.boot span').textContent = e.message; setTimeout(function () { IA.store.del(IA.cfg.sessionKey); location.replace('login.html'); }, 2500); } });
  function roleName(r) { return r === 'admin' ? t('مدير', 'Admin') : r === 'staff' ? t('مختص', 'Specialist') : t('مكتب', 'Office'); }
  $('#out').addEventListener('click', function () { IA.logout(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});

  /* ================================================================ views */
  var VIEWS = ['check', 'plots', 'img', 'sats', 'lab', 'field', 'wells', 'users'];
  function go(v) {
    if (VIEWS.indexOf(v) < 0 || (v === 'users' && !(S.user && S.user.role === 'admin'))) v = 'check';
    VIEWS.forEach(function (k) { var el = $('#v-' + k); if (el) el.hidden = k !== v; });
    $$('#tabs button,#mtabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === v); });
    if (history.replaceState) history.replaceState(null, '', '#' + v);
    if (v === 'check' && map) setTimeout(function () { map.invalidateSize(); }, 60);
    if (v === 'plots') loadPlots(); if (v === 'img' && window.IMGLAB) window.IMGLAB.render(); if (v === 'sats') renderSats(); if (v === 'lab') renderLab(); if (v === 'field') renderField(); if (v === 'wells') renderWells(); if (v === 'users') renderUsers();
  }
  $$('#tabs button,#mtabs button').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.v); }); });
  document.addEventListener('ia:lang', function () { renderChecks(); renderResults(); var v = location.hash.slice(1); if (v && v !== 'check') go(v); if (S.user) $('#who').textContent = (S.user.name || S.user.username) + ' · ' + roleName(S.user.role); });

  /* ================================================================ map */
  var map, base = {}, baseKey = 'sat', poly, vtx = [], circle, svcLayer, wbLayer;
  var LBL = null, lblOn = false, ADM = null, admOn = true;
  function initMap() {
    map = L.map('map', { zoomControl: true, attributionControl: true }).setView([33.31, 44.37], 11); map.attributionControl.setPrefix(false);
    var A = 'Esri, Vantor, Earthstar Geographics', K = IA.cfg.esriKey, tk = K ? '?token=' + encodeURIComponent(K) : '', ST = 'https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/';
    /* with an ArcGIS Location Platform key the licensed endpoints are used; without one, the public endpoints (evaluation only) */
    base.sat = L.layerGroup([L.tileLayer(K ? 'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}' + tk : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 19, attribution: A }),
      K ? L.tileLayer(ST + 'imagery/labels/static/tile/{z}/{y}/{x}' + tk, { tileSize: 512, zoomOffset: -1, maxZoom: 20 }) : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 19 })]);
    base.street = K ? L.tileLayer(ST + 'streets/static/tile/{z}/{y}/{x}' + tk, { tileSize: 512, zoomOffset: -1, maxZoom: 20, attribution: 'Esri' }) : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 19, attribution: 'Esri' });
    map.attributionControl.addAttribution('© OpenStreetMap contributors (ODbL) · Copernicus · USGS · NASA');
    base.sat.addTo(map); LBL = base.sat.getLayers()[1]; base.sat.removeLayer(LBL);
    ADM = FD.admLayer(map).addTo(map);
    svcLayer = L.layerGroup().addTo(map);
    map.on('click', onMapClick);
    window.APP.map = map; RL.init(map, function () { return S.ring; }, hint);
  }
  $('#bBase').addEventListener('click', function () { if (arLayer) { map.removeLayer(arLayer); arLayer = null; } map.removeLayer(base[baseKey]); baseKey = baseKey === 'sat' ? 'street' : 'sat'; base[baseKey].addTo(map); if (wbLayer) wbLayer.bringToFront(); });
  function hint(s) { var h = $('#hint'); h.hidden = !s; h.textContent = s || ''; }

  /* ================================================================ plot drawing */
  function setDraw(on) { S.drawing = on; $('#bDraw').textContent = on ? t('إنهاء الرسم', 'Finish drawing') : t('ارسم على الخريطة', 'Draw on the map'); $('#bDraw').classList.toggle('accent', on); $('#bDraw').classList.toggle('primary', !on); map.getContainer().style.cursor = on ? 'crosshair' : ''; hint(on ? t('انقر على زوايا القطعة بالترتيب، ثم اضغط «إنهاء الرسم».', 'Click the plot corners in order, then press «Finish drawing».') : ''); }
  $('#bDraw').addEventListener('click', function () { if (S.drawing) { setDraw(false); if (S.ring.length && S.ring.length < 3) IA.toast(t('القطعة تحتاج ثلاث زوايا على الأقل.', 'A plot needs at least three corners.'), 'bad'); } else { S.addPoi = false; setDraw(true); } });
  $('#bUndo').addEventListener('click', function () { S.ring.pop(); S.sigma = 0; plotChanged(); });
  $('#bClear').addEventListener('click', function () { S.ring = []; S.sigma = 0; RL.reset(); S.plotId = ''; S.reportId = ''; S.results = {}; C.LIST.forEach(function (c) { S.status[c.id] = 'idle'; }); plotChanged(); renderChecks(); renderResults(); svcLayer.clearLayers(); });
  $('#bCoords').addEventListener('click', function () {
    var r = FD.parse($('#pCoords').value, +$('#pZone').value), pts = r.pts; if (pts.length < 3) return IA.toast(t('أدخل ثلاث زوايا على الأقل، كل زاوية في سطر.', 'Enter at least three corners, one per line.'), 'bad');
    if (pts.some(function (p) { return p[0] < 28 || p[0] > 38.5 || p[1] < 38 || p[1] > 49.5; })) IA.toast(t('بعض النقاط خارج العراق؛ تأكد من ترتيب الأرقام ومنطقة UTM.', 'Some points are outside Iraq; check the number order and the UTM zone.'), 'bad');
    S.ring = pts; S.sigma = 0; plotChanged(true);
    IA.toast(t('قُرئت ', 'Read ') + pts.length + t(' زوايا بصيغة ', ' corners as ') + ({ dd: t('درجات عشرية', 'decimal degrees'), dms: t('درجات ودقائق وثوانٍ', 'degrees-minutes-seconds'), utm: 'UTM ' + r.zone + 'N' }[r.kind] || '') + '.', 'ok');
  });
  $('#bPlace').addEventListener('click', findPlace); $('#qPlace').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); findPlace(); } });
  function findPlace() {
    var q = $('#qPlace').value.trim(); if (!q) return;
    IA.getJSON('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=' + IA.lang + '&q=' + encodeURIComponent(q), { timeout: 15000 })
      .then(function (r) { if (!r.length) throw new Error(t('لم يُعثر على المكان.', 'Place not found.')); map.setView([+r[0].lat, +r[0].lon], 16); })
      .catch(function (e) { IA.toast(e.message, 'bad'); });
  }
  function onMapClick(e) {
    if (RL.onClick(e)) return;
    if (S.addPoi) return addPoiAt(e.latlng);
    if (!S.drawing) return;
    S.ring.push([e.latlng.lat, e.latlng.lng]); S.sigma = 0; plotChanged();
  }
  function plotChanged(fit) {
    if (poly) map.removeLayer(poly); vtx.forEach(function (v) { map.removeLayer(v); }); vtx = [];
    if (S.ring.length >= 2) poly = L.polygon(S.ring, { color: '#fff', weight: 2.5, fillColor: '#E07A3F', fillOpacity: 0.28 }).addTo(map); else poly = null;
    S.ring.forEach(function (p, i) {
      var mk = L.marker(p, { draggable: true, icon: L.divIcon({ className: '', html: '<div class="vx"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) }).addTo(map);
      mk.on('drag', function (ev) { S.ring[i] = [ev.latlng.lat, ev.latlng.lng]; S.sigma = 0; if (poly) poly.setLatLngs(S.ring); stats(); });
      mk.on('dragend', function () { plotChanged(); });
      vtx.push(mk);
    });
    stats(); drawCircle();
    if (fit && S.ring.length >= 3) map.fitBounds(L.latLngBounds(S.ring).pad(0.6));
  }
  var admT = null;
  function stats() {
    var ok = S.ring.length >= 3, d = ok ? FD.dims(S.ring) : null, a = ok ? d.area : 0;
    $('#sArea').textContent = ok ? F(a, a < 1000 ? 1 : 0) : '—'; $('#sDunam').textContent = ok ? F(a / 2500, 3) : '—'; $('#sPer').textContent = ok ? F(d.perimeter, 1) : '—';
    $('#sLen').textContent = ok && d.len ? F(d.len, 2) : '—'; $('#sWid').textContent = ok && d.wid ? F(d.wid, 2) : '—';
    $('#sSig').textContent = ok && S.sigma ? '± ' + F(FD.areaSigma(S.ring, S.sigma) * 1.96, 0) : '—';
    $('#sSig').title = t('فاصل ثقة 95 % من دقة GPS عند كل زاوية', '95 % interval from the GPS accuracy at each corner');
    var c = ok ? G.centroid(S.ring) : null; $('#sCen').innerHTML = c ? esc(c[0].toFixed(6) + ', ' + c[1].toFixed(6)) + ' · ' + esc(FD.dmsText(c[0], 'N', 'S') + ' ' + FD.dmsText(c[1], 'E', 'W')) + ' · UTM ' + esc(FD.utmText(c)) : '';
    $('#sidesBox').hidden = !ok;
    if (ok) {
      $('#sides').innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + t('الزاوية', 'Corner') + '</th><th>' + t('الإحداثيات (درجات · UTM)', 'Coordinates (degrees · UTM)') + '</th><th>' + t('الضلع التالي (م)', 'Next side (m)') + '</th><th>' + t('الزاوية الداخلية', 'Interior angle') + '</th></tr></thead><tbody>' +
        S.ring.map(function (p, i) { return '<tr><td class="num">' + (i + 1) + '</td><td class="ltr num small" style="white-space:nowrap">' + p[0].toFixed(7) + ', ' + p[1].toFixed(7) + '<br><span class="mute">' + (function (u) { return 'E ' + u.e.toFixed(1) + ' · N ' + u.n.toFixed(1); })(FD.toUTM(p[0], p[1])) + '</span></td><td class="num" style="white-space:nowrap">' + (i + 1) + '→' + ((i + 1) % S.ring.length + 1) + ': ' + F(d.sides[i], 2) + '</td><td class="num">' + F(d.angles[i], 1) + '°</td></tr>'; }).join('') + '</tbody></table></div>' +
        (d.rect ? '<p class="small mute" style="margin:6px 0 0">' + t('أصغر مستطيل يحيط بالقطعة: ', 'Smallest rectangle around the plot: ') + F(d.rect.L, 2) + ' × ' + F(d.rect.W, 2) + t(' م، واتجاه ضلعه الطويل ', ' m, long side bearing ') + F(d.rect.az, 0) + t('° عن الشمال.', '° from north.') + (S.ring.length === 4 ? ' ' + t('الطول والعرض أعلاه = معدل كل ضلعين متقابلين.', 'Length and width above = the average of each pair of opposite sides.') : '') + '</p>' : '');
    }
    clearTimeout(admT); if (!c) { $('#sAdm').textContent = ''; return; }
    admT = setTimeout(function () {
      FD.whereIs(c[0], c[1]).then(function (w) {
        if (!w) { $('#sAdm').textContent = t('خارج حدود العراق الإدارية.', 'Outside the administrative borders of Iraq.'); return; }
        $('#sAdm').innerHTML = '<b>' + t('الموقع الإداري: ', 'Administrative location: ') + '</b>' + t('محافظة ', 'Governorate: ') + esc(w.gov) + ' · ' + t('قضاء ', 'District: ') + esc(t(w.district, w.districtEn)) + ' <span class="mute small">(' + t('حدود الجهاز المركزي للإحصاء وأوتشا', 'Central Statistics Office & OCHA boundaries') + ')</span><span id="sAdmOsm"></span>';
        FD.osmUnits(c[0], c[1]).then(function (u) { var el = $('#sAdmOsm'); if (el && u.length) el.innerHTML = '<br>' + t('في OpenStreetMap: ', 'In OpenStreetMap: ') + u.map(function (x) { return esc(x.name); }).join(' ← '); });
      });
    }, 600);
  }
  /* ---------------------------------------------------------------- exports */
  $$('[data-exp]').forEach(function (b) { b.addEventListener('click', function () { if (S.ring.length < 3) return; var nm = ($('#pName').value.trim() || 'plot').replace(/[^\w\u0600-\u06FF .-]/g, '_'), k = b.dataset.exp;
    if (k === 'csv') FD.download(nm + '.csv', FD.exportCSV(S.ring, nm), 'text/csv'); else if (k === 'kml') FD.download(nm + '.kml', FD.exportKML(S.ring, nm), 'application/vnd.google-earth.kml+xml'); else FD.download(nm + '.geojson', FD.exportGeoJSON(S.ring, nm), 'application/geo+json'); }); });
  /* ---------------------------------------------------------------- artistic plot map */
  (function () {
    var AM = window.ARTMAP, box = $('#artBox'); if (!AM || !box) return;
    var st = { theme: 'shandal', fmt: 'a4', r: 400, data: null, key: '' };
    function chips(name, list, cur) { return '<div class="chips" data-art="' + name + '">' + list.map(function (x) { return '<button class="chip' + (x[0] === cur ? ' on' : '') + '" data-v="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
    box.innerHTML = '<p class="small mute" style="margin:0">' + t('خريطة للقطعة وما حولها من مبانٍ وطرق ومياه وخضرة، بأسلوب لوحة جاهزة للطباعة أو النشر أو التقرير.', 'A map of the plot and the buildings, roads, water and green around it, styled as a print-ready poster for printing, posting or the report.') + '</p>' +
      chips('theme', Object.keys(AM.THEMES).map(function (k) { return [k, t(AM.THEMES[k].n[0], AM.THEMES[k].n[1])]; }), st.theme) +
      chips('r', [[200, t('200 م حولها', '200 m around')], [400, t('400 م', '400 m')], [800, t('800 م', '800 m')], [1500, t('1.5 كم', '1.5 km')]], st.r) +
      chips('fmt', Object.keys(AM.FORMATS).map(function (k) { return [k, t(AM.FORMATS[k].n[0], AM.FORMATS[k].n[1])]; }), st.fmt) +
      '<label class="f"><span>' + t('العنوان على الخريطة', 'Title on the map') + '</span><input class="in" id="artTitle" placeholder="' + esc(t('اسم القطعة', 'Plot name')) + '"></label>' +
      '<div class="row-btns"><button class="btn primary sm" id="artGo">' + t('ارسم الخريطة', 'Draw the map') + '</button><button class="btn sm" id="artPng" hidden>' + t('نزّل الصورة (PNG)', 'Download the image (PNG)') + '</button></div><div id="artOut"></div>';
    $$('[data-art]', box).forEach(function (grp) { $$('[data-v]', grp).forEach(function (b) { b.addEventListener('click', function () { var k = grp.dataset.art; st[k] = k === 'r' ? +b.dataset.v : b.dataset.v; $$('[data-v]', grp).forEach(function (x) { x.classList.toggle('on', x === b); }); if (st.cv && k === 'theme') paint(); else if (st.cv) go(); }); }); });
    function go() {
      if (S.ring.length < 3) return IA.toast(t('حدّد القطعة أولًا.', 'Mark the plot first.'), 'bad');
      var f = AM.FORMATS[st.fmt], mg = 40 * Math.min(f.w, f.h) / 1000, aspect = (f.w - 2 * mg) / (f.h * 0.8 - mg), b = AM.bbox(S.ring, st.r, aspect), key = JSON.stringify([b.s, b.w, b.n, b.e].map(function (v) { return v.toFixed(5); }));
      st.b = b; var out = $('#artOut'); $('#artGo').disabled = true;
      if (st.key !== key) out.innerHTML = '<p class="small"><span class="spin"></span> ' + t('أجلب المباني والطرق من OpenStreetMap… قد يستغرق دقيقة.', 'Fetching buildings and roads from OpenStreetMap… this can take a minute.') + '</p>';
      (st.key === key ? Promise.resolve(st.data) : AM.fetch(b)).then(function (j) { st.data = j; st.key = key; return AM.ready(); }).then(paint)
        .catch(function (e) { out.innerHTML = '<p class="small">' + esc(e.message) + '</p>'; }).then(function () { $('#artGo').disabled = false; });
    }
    function paint() {
      var f = AM.FORMATS[st.fmt], cv = st.cv || document.createElement('canvas'); st.cv = cv; cv.width = f.w; cv.height = f.h;
      var d = FD.dims(S.ring), c = G.centroid(S.ring), u = FD.toUTM(c[0], c[1]);
      var lines = [AM.dms(c[0], 'N', 'S') + '   ' + AM.dms(c[1], 'E', 'W'), 'UTM ' + u.zone + 'N  ' + u.e.toFixed(0) + ' E  ' + u.n.toFixed(0) + ' N', F(d.area, 0) + ' m\u00B2' + (d.len ? '  \u00B7  ' + d.len.toFixed(1) + ' \u00D7 ' + d.wid.toFixed(1) + ' m' : '')];
      FD.whereIs(c[0], c[1]).catch(function () { return null; }).then(function (w) {
        var info = AM.draw(cv, st.data, { theme: st.theme, format: st.fmt, bbox: st.b, ring: S.ring, area: d.area, title: $('#artTitle').value.trim() || $('#pName').value.trim() || t('موقع القطعة', 'Plot location'), subtitle: w ? t('محافظة ', 'Governorate: ') + w.gov + ' · ' + t('قضاء ', 'District: ') + t(w.district, w.districtEn) : '', lines: lines });
        cv.style.width = '100%'; cv.style.borderRadius = '10px'; cv.style.display = 'block';
        var out = $('#artOut'); out.innerHTML = ''; out.appendChild(cv);
        out.insertAdjacentHTML('beforeend', '<p class="small mute" style="margin:6px 0 0">' + F(info.buildings, 0) + t(' مبنى · ', ' buildings · ') + F(info.roads, 0) + t(' طريق · ', ' roads · ') + F(info.water, 0) + t(' عنصر مائي · ', ' water features · ') + f.w + '×' + f.h + ' px. ' + t('المباني الناقصة في OpenStreetMap لا تظهر.', 'Buildings missing from OpenStreetMap do not appear.') + '</p>');
        $('#artPng').hidden = false;
      });
    }
    $('#artGo').addEventListener('click', go);
    $('#artPng').addEventListener('click', function () { if (!st.cv) return; st.cv.toBlob(function (bl) { var a = document.createElement('a'), u2 = URL.createObjectURL(bl); a.href = u2; a.download = (($('#artTitle').value.trim() || $('#pName').value.trim() || 'plot').replace(/[^\w\u0600-\u06FF .-]/g, '_')) + '_' + st.theme + '_' + st.fmt + '.png'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u2); a.remove(); }, 800); }, 'image/png'); });
  })();
  /* ---------------------------------------------------------------- my location and measuring by walking */
  $('#bMe').addEventListener('click', function () { var on = FD.locate(map); this.classList.toggle('primary', !!on); });
  var wMode = 'corner';
  $('#bWalk').addEventListener('click', function () { var b = $('#walkBox'); b.hidden = !b.hidden; if (!b.hidden) b.scrollIntoView({ block: 'nearest' }); });
  $$('#walkMode [data-wm]').forEach(function (b) { b.addEventListener('click', function () { if (FD.walk.active()) return; wMode = b.dataset.wm; $$('#walkMode [data-wm]').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#walkHoldF').hidden = wMode !== 'corner'; }); });
  function walkBtns(on) { $('#walkStart').hidden = on; $('#walkFix').hidden = !on || wMode !== 'corner'; $('#walkUndo').hidden = $('#walkEnd').hidden = $('#walkCancel').hidden = !on; }
  $('#walkStart').addEventListener('click', function () {
    if (S.drawing) setDraw(false);
    FD.walk.start(map, wMode, { maxAcc: +$('#walkAcc').value || 10, hold: +$('#walkHold').value || 30 }, {
      msg: function (m) { $('#walkMsg').textContent = m; },
      acc: function (a, good) { var p = $('#walkAccP'); p.className = 'pill ' + (good ? (a <= 5 ? 'ok' : 'warn') : 'bad'); p.textContent = 'GPS ± ' + F(a, 1) + t(' م', ' m'); },
      count: function (n, ar) { $('#walkCnt').textContent = n + t(' نقاط', ' points') + (ar ? ' · ' + F(ar, 0) + t(' م²', ' m²') : ''); }
    });
    walkBtns(true);
  });
  $('#walkFix').addEventListener('click', function () { FD.walk.fixCorner(); });
  $('#walkUndo').addEventListener('click', function () { FD.walk.undo(); });
  $('#walkCancel').addEventListener('click', function () { FD.walk.cancel(); walkBtns(false); $('#walkMsg').textContent = ''; $('#walkCnt').textContent = ''; });
  $('#walkEnd').addEventListener('click', function () {
    var r = FD.walk.finish(); walkBtns(false); if (!r) return;
    if (r.ring.length < 3) { $('#walkMsg').textContent = t('سُجّلت أقل من 3 نقاط؛ أعد القياس.', 'Fewer than 3 points were recorded; measure again.'); return; }
    S.ring = r.ring; S.sigma = r.sigma; plotChanged(true);
    var d = FD.dims(S.ring), sa = FD.areaSigma(S.ring, r.sigma) * 1.96;
    $('#walkMsg').innerHTML = t('المساحة ', 'Area ') + '<b class="num">' + F(d.area, 0) + ' ± ' + F(sa, 0) + t(' م²</b> (95 %). ', ' m²</b> (95 %). ') + (sa / d.area > 0.1 ? '<b>' + t('هامش الخطأ أكبر من 10 % من المساحة: القياس بالهاتف لا يكفي لهذه القطعة؛ استعمل شريط القياس أو جهاز GNSS.', 'The margin is over 10 % of the area: phone measurement is not enough for this plot; use a tape or a GNSS receiver.') + '</b>' : t('يمكنك تحريك الزوايا على الخريطة لتصحيحها.', 'You can drag the corners on the map to correct them.'));
  });
  function drawCircle() { if (circle) map.removeLayer(circle); circle = null; if (S.ring.length < 3) return; circle = L.circle(G.centroid(S.ring), { radius: S.radius * 1000, color: '#E07A3F', weight: 1.5, dashArray: '6 7', fill: false, interactive: false }).addTo(map); }
  $$('#radius .chip').forEach(function (b) { b.addEventListener('click', function () { S.radius = +b.dataset.r; $('#rCustom').value = ''; $$('#radius .chip').forEach(function (x) { x.classList.toggle('on', x === b); }); drawCircle(); }); });
  $('#rCustom').addEventListener('change', function () { var v = +this.value; if (v >= 0.5 && v <= 20) { S.radius = v; $$('#radius .chip').forEach(function (x) { x.classList.remove('on'); }); drawCircle(); } });

  /* ================================================================ checks */
  var STAT = { idle: ['لم يُشغَّل', 'Not run', 'idle'], run: ['يعمل…', 'Running…', 'info'], ok: ['تم', 'Done', 'ok'], err: ['تعذّر', 'Failed', 'bad'] };
  function renderChecks() {
    $('#chkList').innerHTML = C.LIST.map(function (c) { var s = STAT[S.status[c.id]] || STAT.idle; return '<label class="chk"><input type="checkbox" data-c="' + c.id + '"' + (S.sel[c.id] ? ' checked' : '') + '><span><span class="nm">' + esc(t(c.ar, c.en)) + '</span><br><span class="wt">' + t('الوزن في الدرجة ', 'weight in score ') + c.w + ' %</span></span><span class="pill ' + s[2] + '">' + (S.status[c.id] === 'run' ? '<span class="spin"></span> ' : '') + t(s[0], s[1]) + '</span><button class="btn sm" type="button" data-run="' + c.id + '">' + t('شغّل', 'Run') + '</button></label>'; }).join('');
    $$('#chkList input').forEach(function (i) { i.addEventListener('change', function () { S.sel[i.dataset.c] = i.checked; }); });
    $$('#chkList [data-run]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); runChecks([b.dataset.run]); }); });
  }
  $('#bRun').addEventListener('click', function () { runChecks(C.LIST.filter(function (c) { return S.sel[c.id]; }).map(function (c) { return c.id; })); });
  function ctx() { var c = G.centroid(S.ring); return { ring: S.ring.slice(), c: c, area: G.area(S.ring), radiusKm: S.radius }; }
  function runChecks(ids) {
    if (S.ring.length < 3) return IA.toast(t('حدّد القطعة أولًا: ثلاث زوايا على الأقل.', 'Mark the plot first: at least three corners.'), 'bad');
    if (S.drawing) setDraw(false);
    if (!ids.length) return IA.toast(t('اختر فحصًا واحدًا على الأقل.', 'Choose at least one check.'), 'bad');
    var X = ctx(), queue = ids.slice(), active = 0;
    ids.forEach(function (id) { S.status[id] = 'run'; }); renderChecks();
    return new Promise(function (done) {
      function next() {
        if (!queue.length) { if (!active) done(); return; }
        var id = queue.shift(); active++;
        C[id](X).then(function (r) { r.at = new Date().toISOString(); S.results[id] = r; S.status[id] = 'ok'; })
          .catch(function (e) { S.status[id] = 'err'; S.results[id] = { id: id, error: e.message || String(e) }; })
          .then(function () { active--; renderChecks(); renderResults(); next(); });
      }
      for (var k = 0; k < 3; k++) next();
    });
  }

  /* ================================================================ results */
  var LV = { ok: ['جيد', 'Good'], warn: ['انتبه', 'Caution'], bad: ['خطر', 'Risk'], info: ['معلومة', 'Info'] };
  var CONF = { global: ['تقدير من بيانات عالمية', 'Estimate from global data', 'idle'], local: ['بيانات محلية قريبة', 'Nearby local data', 'info'], field: ['يتطلب قياسًا ميدانيًا', 'Needs a field measurement', 'warn'] };
  function renderResults() {
    var ids = C.LIST.map(function (c) { return c.id; }).filter(function (id) { return S.results[id]; });
    $('#finish').hidden = !ids.length;
    if (!ids.length) { $('#results').innerHTML = ''; return; }
    var sc = C.overall(S.results);
    var head = C.verdictHtml(C.verdict(S.results, S.ring.length >= 3 ? G.area(S.ring) : 0));
    $('#results').innerHTML = head + ids.map(card).join('');
    bindResults();
  }
  function card(id) {
    var r = S.results[id];
    if (r.error) return '<div class="res"><div class="res-h"><h3>' + esc(C.name(id)) + '</h3><span class="pill bad">' + t('تعذّر', 'Failed') + '</span></div><div class="res-b"><p>' + esc(r.error) + '</p><div><button class="btn sm" data-run="' + id + '">' + t('أعد المحاولة', 'Try again') + '</button></div></div></div>';
    var lv = LV[r.level] || LV.info, cf = CONF[r.conf] || CONF.global;
    var h = '<div class="res" data-res="' + id + '"><div class="res-h"><h3>' + esc(C.name(id)) + '</h3><span class="pill ' + r.level + '">' + t(lv[0], lv[1]) + (r.score != null ? ' · <span class="num">' + r.score + '</span>' : '') + '</span></div><div class="res-b"><p>' + esc(r.summary) + '</p>';
    if (r.rows && r.rows.length) h += '<div class="kv">' + r.rows.map(function (x) { var v = esc(x[1]); if (!/[\u0600-\u06FF]/.test(String(x[1]))) v = '<bdi dir="ltr">' + v + '</bdi>'; return '<div><span>' + esc(x[0]) + '</span><span>' + (x[2] ? '<span class="pill ' + x[2] + '">' + v + '</span>' : v) + '</span></div>'; }).join('') + '</div>';
    if (r.data && r.data.svg) h += '<div class="svgbox" dir="ltr">' + r.data.svg + '</div>';
    if (id === 'services') h += svcList(r);
    if (id === 'history' && r.data && r.data.wayback && r.data.wayback.length) h += '<b style="font-size:14px">' + t('صور عالية الدقة (من 2014)', 'High-resolution images (from 2014)') + '</b><div class="yr" dir="ltr"><span class="small">' + r.data.wayback[0].date.slice(0, 4) + '</span><input type="range" id="wbR" min="0" max="' + (r.data.wayback.length - 1) + '" value="' + (r.data.wayback.length - 1) + '"><span class="num small" id="wbD">' + r.data.wayback[r.data.wayback.length - 1].date + '</span></div><div class="row-btns"><button class="btn sm" id="wbOn">' + t('اعرض صورة هذا التاريخ على الخريطة', 'Show this date on the map') + '</button><button class="btn sm" id="wbOff">' + t('الصورة الحالية', 'Current image') + '</button></div>';
    if (id === 'history') h += '<b style="font-size:14px">' + t('صور لاندسات الأقدم (1973–2013)', 'Older Landsat images (1973–2013)') + '</b><p class="small mute">' + t('دقة 79 م حتى 1982 و30 م بعدها: تُظهر الحقول والأنهار والعمران حول القطعة، وليست تفاصيل القطعة نفسها.', '79 m up to 1982 and 30 m after: they show the fields, rivers and buildings around the plot, not the details of the plot itself.') + '</p><div class="chips" id="lsY">' + [1973, 1976, 1979, 1982, 1985, 1988, 1991, 1994, 1997, 2000, 2003, 2006, 2009, 2011, 2013].map(function (y) { return '<button class="chip" data-ly="' + y + '">' + y + '</button>'; }).join('') + '</div><div id="lsOut" class="small mute"></div><div id="archBox" style="display:grid;gap:10px"></div>';
    if (id === 'subsidence') h += '<div><button class="btn sm accent" data-field="insar">' + t('اطلب قياس هبوط الأرض بالرادار', 'Request a radar subsidence measurement') + '</button></div>';
    if (r.data && r.data.overlay) h += '<div class="row-btns"><button class="btn sm" data-ov="' + id + '">' + t('اعرض على الخريطة: ', 'Show on the map: ') + esc(t(r.data.overlay.name[0], r.data.overlay.name[1])) + '</button>' + (r.data.overlay2 ? '<button class="btn sm" data-ov2="' + id + '">' + t('قارن بـ ', 'Compare with ') + esc(t(r.data.overlay2.name[0], r.data.overlay2.name[1])) + '</button>' : '') + '</div>';
    if (id === 'latest') h += '<div class="row-btns"><button class="btn sm accent" id="bMon">' + t('راقب هذه القطعة يوميًا', 'Monitor this plot daily') + '</button></div><p class="small mute" id="monMsg" style="margin:0"></p>';
    if (id === 'flood') h += '<div><button class="btn sm" data-ovk="glofas">' + t('اعرض خريطة فيضان الـ 100 سنة', 'Show the 100-year flood map') + '</button></div>';
    if (id === 'water' && (!r.data || !r.data.wells.length)) h += '<div><button class="btn sm accent" data-field="resistivity">' + t('اطلب جسًّا كهربائيًا للمياه الجوفية', 'Request a resistivity sounding for groundwater') + '</button></div>';
    if (r.note) h += '<p class="small mute">' + esc(r.note) + '</p>';
    h += '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><span class="pill ' + cf[2] + ' conf">' + t(cf[0], cf[1]) + '</span><span class="src ltr">' + esc(r.src || '') + '</span></div></div></div>';
    return h;
  }
  var VS = { mapped: ['مسجّل، لم يُتحقق منه', 'On record, unverified'], sat: ['متحقق بالقمر الصناعي', 'Verified by satellite'], field: ['متحقق ميدانيًا', 'Verified on site'], satnew: ['رُصد بالقمر الصناعي، يحتاج تأكيدًا ميدانيًا', 'Spotted by satellite, needs site check'], absent: ['غير موجود', 'Not there'] };
  function svcList(r) {
    var it = r.data.items;
    var h = '<div class="row-btns"><button class="btn sm" id="svcShow">' + t('اعرض المنشآت على الخريطة', 'Show places on the map') + '</button>' + (staff() ? '<button class="btn sm" id="svcAdd">' + t('أضف منشأة رصدتها من الصورة', 'Add a place seen on the image') + '</button>' : '') + '</div>';
    if (!it.length) return h + '<p class="mute small">' + t('لا توجد منشآت مسجلة ضمن النطاق. افحص الصورة يدويًا وأضف ما تراه.', 'No places on record in the radius. Inspect the image and add what you see.') + '</p>';
    return h + '<div class="svc">' + it.slice(0, 150).map(function (x, i) { var c = C.CAT[x.cat] || ['', '', '#888']; return '<div class="svc-i"><span class="dot" style="background:' + c[2] + '"></span><span>' + esc(C.catName(x.cat)) + (x.name ? ' · ' + esc(x.name) : '') + (x.src === 'ov' ? ' <span class="pill idle" style="font-size:11px">Overture</span>' : '') + '<br><span class="mute">' + C.m(x.d) + '</span></span><select data-si="' + i + '"' + (staff() ? '' : ' disabled') + '>' + Object.keys(VS).map(function (k) { return '<option value="' + k + '"' + (x.status === k ? ' selected' : '') + '>' + t(VS[k][0], VS[k][1]) + '</option>'; }).join('') + '</select></div>'; }).join('') + '</div>';
  }
  function bindResults() {
    $$('#results [data-run]').forEach(function (b) { b.addEventListener('click', function () { runChecks([b.dataset.run]); }); });
    $$('#results [data-ov]').forEach(function (b) { b.addEventListener('click', function () { setOverlay('res:' + b.dataset.ov, true); }); });
    $$('#results [data-ov2]').forEach(function (b) { b.addEventListener('click', function () { setOverlay('res:' + b.dataset.ov2, false); setOverlay('res2:' + b.dataset.ov2, true); }); });
    var bm = $('#bMon'); if (bm) bm.addEventListener('click', function () { if (!S.plotId) return IA.toast(t('احفظ القطعة أولًا ثم فعّل المراقبة.', 'Save the plot first, then turn on monitoring.'), 'bad'); bm.disabled = true; var c = G.centroid(S.ring), bb = G.bbox(S.ring, 40); IA.api('monitor.set', { plotId: S.plotId, on: true, n: bb.n, s: bb.s, e: bb.e, w: bb.w, last: S.results.latest && S.results.latest.data ? S.results.latest.data.date : '' }).then(function () { $('#monMsg').textContent = t('المراقبة مفعّلة: يتحقق النظام كل يوم من صور Sentinel-2 الجديدة لهذه القطعة، وتظهر في «قطعي».', 'Monitoring is on: the system checks every day for new Sentinel-2 images of this plot; they show in «My plots».'); }).catch(function (e) { bm.disabled = false; IA.toast(e.message, 'bad'); }); });
    $$('#results [data-ovk]').forEach(function (b) { b.addEventListener('click', function () { setOverlay(b.dataset.ovk, true); }); });
    renderLayers();
    $$('#results [data-field]').forEach(function (b) { b.addEventListener('click', function () { openField(b.dataset.field); }); });
    $$('#results [data-si]').forEach(function (s) { s.addEventListener('change', function () { var r = S.results.services; r.data.items[+s.dataset.si].status = s.value; rescoreSvc(); }); });
    var sh = $('#svcShow'); if (sh) sh.addEventListener('click', showSvc);
    var ad = $('#svcAdd'); if (ad) ad.addEventListener('click', function () { if (S.drawing) setDraw(false); S.addPoi = true; map.getContainer().style.cursor = 'crosshair'; hint(t('انقر على موقع المنشأة التي تراها في الصورة.', 'Click the place you see on the image.')); });
    $$('#lsY [data-ly]').forEach(function (b) { b.addEventListener('click', function () { showLandsat(+b.dataset.ly, b); }); });
    if ($('#archBox')) archive();
    var wr = $('#wbR'); if (wr) { var W = S.results.history.data.wayback; wr.addEventListener('input', function () { $('#wbD').textContent = W[+wr.value].date; }); $('#wbOn').addEventListener('click', function () { var e = W[+wr.value]; if (wbLayer) map.removeLayer(wbLayer); wbLayer = L.tileLayer(e.url, { maxZoom: 20, maxNativeZoom: 19, attribution: 'Esri World Imagery Wayback ' + e.date }).addTo(map); if (S.ring.length >= 3) map.fitBounds(L.latLngBounds(S.ring).pad(1.5)); }); $('#wbOff').addEventListener('click', function () { if (wbLayer) map.removeLayer(wbLayer); wbLayer = null; }); }
  }
  /* ---------------------------------------------------------------- deep history: archives, and images the team georeferences */
  function archRows() { return [
    ['auto', 'Landsat MSS', '1972–1983', t('79 م', '79 m'), t('تلقائي في النظام', 'Automatic in the system')],
    ['auto', 'Landsat TM / ETM+ / OLI', '1984–2013', t('30 م', '30 m'), t('تلقائي في النظام', 'Automatic in the system')],
    ['auto', 'World Imagery Wayback', '2014–' + new Date().getFullYear(), t('أقل من متر في المدن غالبًا', 'often sub-metre in towns'), t('تلقائي في النظام', 'Automatic in the system')],
    ['auto', t('غطاء أرضي Sentinel-2', 'Sentinel-2 land cover'), '2017–2023', t('10 م', '10 m'), t('تلقائي في النظام', 'Automatic in the system')],
    ['team', 'CORONA KH-1 – KH-4', '1960–1963', t('7.6–12 م (25–40 قدمًا)', '7.6–12 m (25–40 ft)'), t('يتطلب الفريق', 'Needs the team')],
    ['team', 'CORONA KH-4A', '1963–1969', t('نحو 2.7 م (9 أقدام)', 'about 2.7 m (9 ft)'), t('يتطلب الفريق', 'Needs the team')],
    ['team', 'CORONA KH-4B', '1967–1972', t('نحو 1.8 م (6 أقدام)', 'about 1.8 m (6 ft)'), t('يتطلب الفريق', 'Needs the team')],
    ['team', 'GAMBIT KH-7', '1963–1967', t('0.6–1.2 م (2–4 أقدام)', '0.6–1.2 m (2–4 ft)'), t('يتطلب الفريق', 'Needs the team')],
    ['team', t('HEXAGON KH-9 بانورامية', 'HEXAGON KH-9 panoramic'), '1971–1984', t('0.6–1.2 م (2–4 أقدام)', '0.6–1.2 m (2–4 ft)'), t('يتطلب الفريق', 'Needs the team')],
    ['team', t('HEXAGON KH-9 خرائطية', 'HEXAGON KH-9 mapping camera'), '1973–1980', t('6–9 م (20–30 قدمًا)', '6–9 m (20–30 ft)'), t('يتطلب الفريق', 'Needs the team')],
    ['no', 'SPOT 1–5 (World Heritage)', '1986–2010', t('10–20 م', '10–20 m'), t('لا يُسمح باستخدامه تجاريًا', 'No commercial use allowed')]
  ]; }
  var arLayer = null, arPrev = null;
  function archive() {
    var box = $('#archBox'); if (!box) return;
    var cat = '<b style="font-size:14px;margin-top:6px">' + t('أرشيفات الأقمار الصناعية لهذه الأرض', 'Satellite archives for this land') + '</b><div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + t('الأرشيف', 'Archive') + '</th><th>' + t('السنوات', 'Years') + '</th><th>' + t('الدقة', 'Resolution') + '</th><th>' + t('الحالة', 'Status') + '</th></tr></thead><tbody>' +
      archRows().map(function (a) { return '<tr><td class="ltr">' + esc(a[1]) + '</td><td class="num ltr">' + esc(a[2]) + '</td><td>' + esc(a[3]) + '</td><td><span class="pill ' + (a[0] === 'auto' ? 'ok' : a[0] === 'team' ? 'warn' : 'idle') + '">' + esc(a[4]) + '</span></td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="small mute" style="margin:0">' + t('صور التجسس المرفوعة عنها السرية (CORONA وGAMBIT وHEXAGON) أفلام ممسوحة بلا إحداثيات دقيقة: ينزّلها الفريق ويرجعها جغرافيًا ثم يرفعها هنا، فتظهر «بانتظار مراجعة الفريق» حتى يعتمدها مختص.', 'Declassified reconnaissance images (CORONA, GAMBIT, HEXAGON) are scanned films without exact coordinates: the team downloads and georeferences them, then uploads them here, where they show «awaiting team review» until a specialist approves them.') + '</p>';
    box.innerHTML = cat + '<div id="arList"><span class="spin"></span></div>';
    if (!S.plotId) { $('#arList').innerHTML = '<p class="small mute" style="margin:0">' + t('احفظ القطعة لترى الصور التاريخية التي جهزها الفريق لها أو لتطلبها.', 'Save the plot to see or order the historical images the team prepares for it.') + '</p>'; return; }
    IA.api('imagery.list', { plotId: S.plotId }).then(function (list) {
      var h = '<b style="font-size:14px">' + t('صور تاريخية جهزها الفريق لهذه القطعة', 'Historical images the team prepared for this plot') + '</b>';
      h += list.length ? '<div class="list">' + list.map(function (x) { var rv = x.status === 'reviewed'; return '<div class="item" style="padding:10px 12px"><div><b class="ltr">' + esc(x.source) + '</b> · <span class="num">' + esc(String(x.date).slice(0, 10)) + '</span><br><span class="pill ' + (rv ? 'ok' : 'warn') + '">' + (rv ? t('راجعه الفريق', 'Reviewed by the team') : t('بانتظار مراجعة الفريق', 'Awaiting team review')) + '</span>' + (x.note ? '<div class="small mute">' + esc(x.note) + '</div>' : '') + '</div><div class="row-btns"><button class="btn sm" data-arshow="' + esc(x.id) + '">' + t('اعرض', 'Show') + '</button>' + (staff() && !rv ? '<button class="btn sm primary" data-arok="' + esc(x.id) + '">' + t('اعتمد', 'Approve') + '</button>' : '') + (staff() ? '<button class="btn sm" data-ardel="' + esc(x.id) + '">' + t('احذف', 'Delete') + '</button>' : '') + '</div></div>'; }).join('') + '</div>' : '<p class="small mute" style="margin:0">' + t('لا توجد صور تاريخية مضافة بعد لهذه القطعة.', 'No historical images have been added for this plot yet.') + '</p>';
      h += '<div class="row-btns"><button class="btn sm accent" id="arReq">' + t('اطلب من الفريق صورًا أقدم (1960–1984)', 'Ask the team for older images (1960–1984)') + '</button></div>';
      if (staff()) h += uploadForm();
      $('#arList').innerHTML = h;
      $$('[data-arshow]').forEach(function (b) { b.onclick = function () { var x = list.filter(function (q) { return q.id === b.dataset.arshow; })[0]; showArch(driveUrl(x.fileId), x); }; });
      $$('[data-arok]').forEach(function (b) { b.onclick = function () { IA.api('imagery.review', { id: b.dataset.arok, status: 'reviewed' }).then(archive).catch(function (e) { IA.toast(e.message, 'bad'); }); }; });
      $$('[data-ardel]').forEach(function (b) { b.onclick = function () { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = t('تأكيد الحذف', 'Confirm delete'); b.classList.add('accent'); return; } IA.api('imagery.delete', { id: b.dataset.ardel }).then(archive).catch(function (e) { IA.toast(e.message, 'bad'); }); }; });
      $('#arReq').onclick = function () { openField('archive'); };
      if (staff()) bindUpload();
    }).catch(function (e) { $('#arList').innerHTML = '<p class="small mute">' + esc(e.message) + '</p>'; });
  }
  function driveUrl(id) { return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w2400'; }
  function showArch(url, x) {
    if (arLayer) map.removeLayer(arLayer); if (lsLayer) { map.removeLayer(lsLayer); lsLayer = null; } if (wbLayer) { map.removeLayer(wbLayer); wbLayer = null; }
    var B = [[+x.s, +x.w], [+x.n, +x.e]]; arLayer = L.imageOverlay(url, B, { opacity: 1 }).addTo(map); if (poly) poly.bringToFront(); map.fitBounds(B);
    hint(t('الصورة التاريخية معروضة. اضغط «عرض الخريطة» أو اعرض صورة أخرى لإخفائها.', 'The historical image is shown. Press «Map view» or show another image to hide it.')); setTimeout(function () { hint(''); }, 5000);
  }
  function uploadForm() {
    var b = G.bbox(S.ring, 1500), SRC = ['CORONA KH-4B', 'CORONA KH-4A', 'CORONA KH-1 – KH-4', 'GAMBIT KH-7', 'HEXAGON KH-9', 'Landsat MSS', t('صورة جوية', 'Aerial photograph'), t('مصدر آخر', 'Other source')];
    return '<details class="more"><summary>' + t('أضف صورة تاريخية مرجعة جغرافيًا (للفريق)', 'Add a georeferenced historical image (team)') + '</summary><div style="display:grid;gap:10px">' +
      '<ol class="small" style="margin:0;padding-inline-start:18px;color:var(--ink-2)"><li>' + t('ابحث في أرشيف USGS EarthExplorer ضمن البيانات المرفوعة عنها السرية بهذا النطاق:', 'Search the USGS EarthExplorer declassified data within this box:') + ' <span class="ltr num">N ' + b.n.toFixed(4) + ' · S ' + b.s.toFixed(4) + ' · E ' + b.e.toFixed(4) + ' · W ' + b.w.toFixed(4) + '</span></li><li>' + t('رجّع الصورة جغرافيًا في QGIS بنقاط تحكم ثابتة (تقاطعات طرق، أنهار، معالم قديمة).', 'Georeference it in QGIS with stable control points (road junctions, rivers, old landmarks).') + '</li><li>' + t('صدّرها بنظام WGS84 (EPSG:4326) شمالًا إلى الأعلى بصيغة JPG أو PNG مع ملف العالم (.jgw أو .pgw)، ثم ارفعها هنا.', 'Export it in WGS84 (EPSG:4326), north up, as JPG or PNG with its world file (.jgw or .pgw), then upload it here.') + '</li></ol>' +
      '<div class="grid2"><label class="f"><span>' + t('المصدر', 'Source') + '</span><select class="in" id="arSrc">' + SRC.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select></label><label class="f"><span>' + t('تاريخ الالتقاط', 'Acquisition date') + '</span><input class="in ltr" id="arDate" type="date"></label></div>' +
      '<div class="grid2"><label class="f"><span>' + t('الصورة (JPG أو PNG)', 'Image (JPG or PNG)') + '</span><input class="in" id="arImg" type="file" accept="image/jpeg,image/png" style="padding-top:9px"></label><label class="f"><span>' + t('ملف العالم (اختياري، يملأ الحدود)', 'World file (optional, fills the bounds)') + '</span><input class="in" id="arWld" type="file" accept=".jgw,.pgw,.wld,.tfw" style="padding-top:9px"></label></div>' +
      '<div class="grid2"><label class="f"><span>' + t('الحد الشمالي (N)', 'North (N)') + '</span><input class="in num ltr" id="arN" type="number" step="0.000001"></label><label class="f"><span>' + t('الحد الجنوبي (S)', 'South (S)') + '</span><input class="in num ltr" id="arS" type="number" step="0.000001"></label><label class="f"><span>' + t('الحد الشرقي (E)', 'East (E)') + '</span><input class="in num ltr" id="arE" type="number" step="0.000001"></label><label class="f"><span>' + t('الحد الغربي (W)', 'West (W)') + '</span><input class="in num ltr" id="arW" type="number" step="0.000001"></label></div>' +
      '<label class="f"><span>' + t('ملاحظة (رقم الإطار، دقة الإرجاع، ما يظهر في الصورة)', 'Note (frame ID, georeferencing accuracy, what the image shows)') + '</span><textarea class="in" id="arNote" style="min-height:70px"></textarea></label>' +
      '<div class="row-btns"><button class="btn sm" id="arPrev">' + t('عاين على الخريطة', 'Preview on the map') + '</button><button class="btn sm primary" id="arUp">' + t('ارفع الصورة', 'Upload the image') + '</button></div><p class="small mute" id="arMsg" style="margin:0"></p></div></details>';
  }
  var arData = null;
  function bindUpload() {
    var img = null;
    $('#arImg').onchange = function () {
      var f = this.files[0]; if (!f) return; var fr = new FileReader();
      fr.onload = function () { var im = new Image(); im.onload = function () {
        var k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); img = { w: im.width, h: im.height }; arData = c.toDataURL('image/jpeg', 0.85);
        $('#arMsg').textContent = t('الصورة جاهزة: ', 'Image ready: ') + im.width + '×' + im.height + ' px'; wld();
      }; im.src = fr.result; }; fr.readAsDataURL(f);
    };
    var wf = null;
    $('#arWld').onchange = function () { var f = this.files[0]; if (!f) return; var fr = new FileReader(); fr.onload = function () { wf = String(fr.result).trim().split(/\s+/).map(Number); wld(); }; fr.readAsText(f); };
    function wld() {
      if (!wf || wf.length < 6 || !img) return; var A = wf[0], E = wf[3], C = wf[4], F0 = wf[5];
      var w = C - A / 2, n = F0 - E / 2, e = w + A * img.w, s = n + E * img.h;
      $('#arN').value = n.toFixed(6); $('#arS').value = s.toFixed(6); $('#arE').value = e.toFixed(6); $('#arW').value = w.toFixed(6);
      if (Math.abs(A) > 1 || Math.abs(n) > 90) $('#arMsg').textContent = t('ملف العالم لا يبدو بنظام WGS84 بالدرجات؛ صدّر الصورة بنظام EPSG:4326.', 'The world file does not look like WGS84 degrees; export the image in EPSG:4326.');
    }
    var box = function () { return { n: +$('#arN').value, s: +$('#arS').value, e: +$('#arE').value, w: +$('#arW').value }; };
    var okBox = function (x) { return x.n > x.s && x.e > x.w && x.n - x.s < 2 && x.e - x.w < 2; };
    $('#arPrev').onclick = function () { var x = box(); if (!arData) return IA.toast(t('اختر الصورة أولًا.', 'Choose the image first.'), 'bad'); if (!okBox(x)) return IA.toast(t('أكمل الحدود الأربعة بشكل صحيح.', 'Fill the four bounds correctly.'), 'bad'); showArch(arData, x); };
    $('#arUp').onclick = function () {
      var x = box(), btn = this; if (!arData) return IA.toast(t('اختر الصورة أولًا.', 'Choose the image first.'), 'bad'); if (!okBox(x)) return IA.toast(t('أكمل الحدود الأربعة بشكل صحيح.', 'Fill the four bounds correctly.'), 'bad');
      if (!$('#arDate').value) return IA.toast(t('أدخل تاريخ الالتقاط.', 'Enter the acquisition date.'), 'bad');
      btn.disabled = true; $('#arMsg').innerHTML = '<span class="spin"></span> ' + t('جارٍ الرفع…', 'Uploading…');
      IA.api('imagery.add', { plotId: S.plotId, source: $('#arSrc').value, date: $('#arDate').value, n: x.n, s: x.s, e: x.e, w: x.w, note: $('#arNote').value.trim(), image: arData })
        .then(function () { arData = null; IA.toast(t('رُفعت الصورة، وهي بانتظار مراجعة الفريق.', 'Image uploaded; it is awaiting team review.'), 'ok'); archive(); })
        .catch(function (e) { $('#arMsg').textContent = e.message; btn.disabled = false; });
    };
  }
  /* ---------------------------------------------------------------- hazard map layers */
  var OV = {}, ovOn = {};
  function ovDefs() {
    var d = [['adm', t('الحدود الإدارية الرسمية (محافظة وقضاء)', 'Official administrative borders (governorate, district)')], ['labels', t('أسماء الأماكن من Esri', 'Place names from Esri')], ['glofas', t('فيضان نهري كل 100 سنة', '100-year river flood')]];
    Object.keys(S.results).forEach(function (k) { var r = S.results[k]; if (r && r.data && r.data.overlay) d.push(['res:' + k, t(r.data.overlay.name[0], r.data.overlay.name[1])]); if (r && r.data && r.data.overlay2) d.push(['res2:' + k, t(r.data.overlay2.name[0], r.data.overlay2.name[1])]); });
    return d;
  }
  function makeOv(key) {
    if (key === 'hill') return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 16, opacity: 0.55, attribution: 'Esri' });
    if (key === 'glofas') return L.tileLayer.wms('https://ows.globalfloods.eu/glofas-ows/ows.py', { layers: 'FloodHazard100y', format: 'image/png', transparent: true, version: '1.1.1', opacity: 0.75, attribution: 'GloFAS · JRC CEMS' });
    var two = key.indexOf('res2:') === 0, r = S.results[key.slice(two ? 5 : 4)], o = r && r.data && (two ? r.data.overlay2 : r.data.overlay); if (!o) return null;
    if (o.kind === 'points') { var gp = L.layerGroup(); o.pts.forEach(function (p) { L.circleMarker([p.lat, p.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: p.c, fillOpacity: 0.9 }).bindPopup(esc(p.tip)).addTo(gp); }); return gp; }
    if (o.kind === 'image') return L.imageOverlay(o.url, [[o.b.s, o.b.w], [o.b.n, o.b.e]], { opacity: o.opacity || 1 });
    if (o.kind === 'quakes') { var g = L.layerGroup(); o.events.forEach(function (e) { L.circleMarker([e.lat, e.lon], { radius: Math.max(3, (e.mag - 3) * 3.2), color: '#fff', weight: 1, fillColor: e.mag >= 6 ? '#B23A2E' : e.mag >= 5 ? '#E07A3F' : '#C27A12', fillOpacity: 0.85 }).bindPopup('<b>M ' + F(e.mag, 1) + '</b> · ' + e.year + '<br>' + C.m(e.d) + '<br><small>' + esc(e.place || '') + '</small>').addTo(g); }); return g; }
    return null;
  }
  function setOverlay(key, on) {
    if (key === 'adm') { admOn = on; if (on) ADM.addTo(map); else map.removeLayer(ADM); renderLayers(); return; }
    if (key === 'labels') { lblOn = on; if (LBL) { if (on) base.sat.addLayer(LBL); else base.sat.removeLayer(LBL); } renderLayers(); return; }
    if (OV[key]) { map.removeLayer(OV[key]); delete OV[key]; }
    ovOn[key] = on;
    if (on) { var l = makeOv(key); if (l) { OV[key] = l.addTo(map); if (poly) poly.bringToFront(); if (key === 'res:quake') map.setView(G.centroid(S.ring), 7); else if ((key.indexOf('res:') === 0 || key.indexOf('res2:') === 0) && S.ring.length >= 3) map.fitBounds(L.latLngBounds(S.ring).pad(8)); } }
    renderLayers();
  }
  function renderLayers() {
    var box = $('#layersBox'); if (!box) return;
    box.innerHTML = '<b style="font-size:14px">' + t('طبقات الخريطة', 'Map layers') + '</b>' + ovDefs().map(function (d) { return '<label style="display:flex;gap:8px;align-items:center;font-size:13.5px"><input type="checkbox" data-lk="' + d[0] + '"' + ((d[0] === 'labels' ? lblOn : d[0] === 'adm' ? admOn : ovOn[d[0]]) ? ' checked' : '') + '> ' + esc(d[1]) + '</label>'; }).join('') + '<span class="small mute">' + t('شغّل الفحوصات لتظهر طبقاتها هنا.', 'Run the checks to add their layers here.') + '</span>';
    $$('[data-lk]', box).forEach(function (c) { c.onchange = function () { setOverlay(c.dataset.lk, c.checked); }; });
  }
  $('#bLayers').addEventListener('click', function () { var b = $('#layersBox'); b.hidden = !b.hidden; renderLayers(); });
  var lsLayer = null;
  function showLandsat(y, btn) {
    var c = G.centroid(S.ring), b = G.boxAround(c, 2500), out = $('#lsOut');
    $$('#lsY .chip').forEach(function (x) { x.classList.toggle('on', x === btn); });
    out.innerHTML = '<span class="spin"></span> ' + t('أبحث عن أصفى صورة في ', 'Looking for the clearest image of ') + y + '…';
    G.landsatYear(b, y).then(function (r) {
      if (!r) { out.textContent = t('لا توجد صورة صافية لهذه السنة فوق الموقع.', 'No clear image of this year covers the place.'); return; }
      if (lsLayer) map.removeLayer(lsLayer); if (wbLayer) { map.removeLayer(wbLayer); wbLayer = null; }
      lsLayer = L.imageOverlay(r.url, [[b.s, b.w], [b.n, b.e]], { opacity: 1 }).addTo(map); if (poly) poly.bringToFront();
      map.fitBounds([[b.s, b.w], [b.n, b.e]]);
      out.innerHTML = esc(r.date) + ' · ' + esc(String(r.sat).replace('landsat-', 'Landsat ')) + (r.mss ? t(' · 79 م، ألوان تقريبية (لا حزمة زرقاء)', ' · 79 m, approximate colour (no blue band)') : '') + ' · ' + t('غيوم ', 'cloud ') + F(r.cloud, 0) + ' % · <button class="btn sm" id="lsOff">' + t('أخفِ الصورة', 'Hide the image') + '</button>';
      $('#lsOff').onclick = function () { if (lsLayer) map.removeLayer(lsLayer); lsLayer = null; $$('#lsY .chip').forEach(function (x) { x.classList.remove('on'); }); out.textContent = ''; };
    }).catch(function (e) { out.textContent = e.message; });
  }
  function rescoreSvc() { var r = S.results.services; var nr = C.scoreServices(ctx(), r.data.items, r.data.road); nr.at = r.at; S.results.services = nr; renderResults(); showSvc(); }
  function showSvc() {
    svcLayer.clearLayers(); var r = S.results.services; if (!r || !r.data) return;
    r.data.items.forEach(function (x) { if (x.status === 'absent') return; var c = C.CAT[x.cat] || ['', '', '#888'];
      L.marker([x.lat, x.lon], { icon: L.divIcon({ className: '', html: '<div class="pin" style="background:' + c[2] + '">' + (x.status === 'mapped' ? '' : '✓') + '</div>', iconSize: [22, 22], iconAnchor: [11, 11] }) })
        .bindPopup('<b>' + esc(C.catName(x.cat)) + '</b>' + (x.name ? '<br>' + esc(x.name) : '') + '<br>' + C.m(x.d) + '<br><small>' + t(VS[x.status][0], VS[x.status][1]) + '</small>').addTo(svcLayer); });
    map.fitBounds(L.latLng(G.centroid(S.ring)).toBounds(S.radius * 2000));
  }
  function addPoiAt(ll) {
    S.addPoi = false; map.getContainer().style.cursor = ''; hint('');
    var r = S.results.services; if (!r) return;
    var box = document.createElement('div'); box.className = 'card'; box.style.display = 'grid'; box.style.gap = '10px';
    box.innerHTML = '<b>' + t('منشأة رُصدت من صورة القمر الصناعي', 'Place spotted on the satellite image') + '</b><label class="f"><span>' + t('النوع', 'Type') + '</span><select class="in" id="npC">' + Object.keys(C.CAT).filter(function (k) { return k !== 'college'; }).map(function (k) { return '<option value="' + k + '">' + esc(C.catName(k)) + '</option>'; }).join('') + '</select></label><label class="f"><span>' + t('الاسم أو الوصف', 'Name or description') + '</span><input class="in" id="npN"></label><div class="row-btns"><button class="btn primary sm" id="npOk">' + t('أضف', 'Add') + '</button><button class="btn sm" id="npX">' + t('إلغاء', 'Cancel') + '</button></div>';
    var host = $('[data-res="services"] .res-b'); host.insertBefore(box, host.firstChild); box.scrollIntoView({ block: 'nearest' });
    $('#npX').onclick = function () { box.remove(); };
    $('#npOk').onclick = function () { var c = G.centroid(S.ring); r.data.items.push({ id: 'sat-' + Date.now(), cat: $('#npC').value, name: $('#npN').value.trim(), lat: ll.lat, lon: ll.lng, d: G.dist(c, [ll.lat, ll.lng]), status: 'satnew', by: S.user.username }); r.data.items.sort(function (a, b) { return a.d - b.d; }); rescoreSvc(); };
  }

  /* ================================================================ save, report, field request */
  function compactResults() {
    var o = {}; Object.keys(S.results).forEach(function (k) { var r = S.results[k]; if (r.error) return; var c = { level: r.level, score: r.score, summary: r.summary, rows: r.rows, conf: r.conf, src: r.src, note: r.note || '', at: r.at };
      if (k === 'services') c.items = r.data.items.slice(0, 120).map(function (x) { return [x.cat, x.name, +x.lat.toFixed(6), +x.lon.toFixed(6), Math.round(x.d), x.status]; });
      o[k] = c; }); return o;
  }
  function plotPayload() { var c = G.centroid(S.ring); return { id: S.plotId, name: $('#pName').value.trim() || t('قطعة بلا اسم', 'Unnamed plot'), ring: S.ring.map(function (p) { return [+p[0].toFixed(7), +p[1].toFixed(7)]; }), area: Math.round(G.area(S.ring)), lat: +c[0].toFixed(6), lon: +c[1].toFixed(6), radiusKm: S.radius }; }
  $('#bSave').addEventListener('click', function () {
    if (S.ring.length < 3) return; var b = this; b.disabled = true;
    IA.api('plots.save', plotPayload()).then(function (p) { S.plotId = p.id;
      return IA.api('reports.save', { plotId: p.id, score: C.overall(S.results), results: compactResults(), notes: $('#notes').value.trim(), radiusKm: S.radius });
    }).then(function (r) { S.reportId = r.id; IA.toast(t('حُفظت القطعة والتقرير.', 'Plot and report saved.'), 'ok'); archive(); })
      .catch(function (e) { IA.toast(e.message, 'bad'); }).then(function () { b.disabled = false; });
  });
  $('#bReport').addEventListener('click', function () {
    var rep = { id: S.reportId, plot: plotPayload(), score: C.overall(S.results), results: compactResults(), notes: $('#notes').value.trim(), by: S.user.name || S.user.username, at: new Date().toISOString(), lang: IA.lang };
    IA.store.set('ia_report_draft', rep);
    window.open('report.html' + (S.reportId ? '?id=' + encodeURIComponent(S.reportId) : '?draft=1'), '_blank');
  });
  $('#bField').addEventListener('click', function () { openField(''); });
  function openField(kind, note) { S.fieldKind = kind; S.fieldNote = note || ''; go('field'); }

  /* ================================================================ my plots */
  function loadPlots() {
    var box = $('#plotList'); box.innerHTML = '<div class="empty"><span class="spin"></span></div>';
    Promise.all([IA.api('plots.list'), IA.api('monitor.list').catch(function () { return []; })]).then(function (res) {
      var list = res[0], MON = {}; (res[1] || []).forEach(function (x) { MON[x.plotId] = x; });
      if (!list.length) { box.innerHTML = '<div class="empty">' + t('لا توجد قطع محفوظة بعد.', 'No saved plots yet.') + '</div>'; return; }
      box.innerHTML = list.map(function (p) { return '<div class="item"><div><h3>' + esc(p.name) + '</h3><div class="mute num">' + F(+p.area, 0) + t(' م² · ', ' m² · ') + esc(String(p.created).slice(0, 10)) + (p.score !== '' && p.score != null ? t(' · الدرجة ', ' · score ') + esc(p.score) : '') + (p.owner && p.owner !== S.user.username ? ' · ' + esc(p.owner) : '') + '</div>' + monBadge(MON[p.id]) + '</div><div class="row-btns"><button class="btn sm primary" data-open="' + esc(p.id) + '">' + t('افتح', 'Open') + '</button>' + (p.reportId ? '<a class="btn sm" target="_blank" href="report.html?id=' + encodeURIComponent(p.reportId) + '">' + t('التقرير', 'Report') + '</a>' : '') + '</div></div>'; }).join('');
      $$('[data-open]', box).forEach(function (b) { b.addEventListener('click', function () { openPlot(list.filter(function (p) { return p.id === b.dataset.open; })[0]); }); });
    }).catch(function (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }
  function monBadge(x) {
    if (!x || !(x.on === true || x.on === 'TRUE')) return '';
    var nw = +x.newCount || 0;
    return '<div style="margin-top:6px"><span class="pill ' + (nw ? 'warn' : 'ok') + '">' + t('مراقَبة', 'Monitored') + (x.lastDate ? t(' · آخر صورة ', ' · latest image ') + esc(String(x.lastDate).slice(0, 10)) : '') + (nw ? t(' · صور جديدة: ', ' · new images: ') + nw : '') + '</span></div>';
  }
  function openPlot(p) {
    IA.api('monitor.seen', { plotId: p.id }).catch(function () {});
    S.plotId = p.id; S.ring = JSON.parse(p.ring); S.sigma = 0; RL.reset(); $('#pName').value = p.name; S.radius = +p.radiusKm || 5; S.results = {}; S.reportId = p.reportId || '';
    C.LIST.forEach(function (c) { S.status[c.id] = 'idle'; });
    $$('#radius .chip').forEach(function (x) { x.classList.toggle('on', +x.dataset.r === S.radius); });
    go('check'); plotChanged(true);
    if (p.reportId) IA.api('reports.get', { id: p.reportId }).then(function (r) {
      var res = r.results || {}; Object.keys(res).forEach(function (k) { var x = res[k]; S.results[k] = { id: k, level: x.level, score: x.score, summary: x.summary, rows: x.rows, conf: x.conf, src: x.src, note: x.note, at: x.at, data: k === 'services' ? { items: (x.items || []).map(function (a) { return { cat: a[0], name: a[1], lat: a[2], lon: a[3], d: a[4], status: a[5] }; }), road: { d: Infinity } } : {} }; S.status[k] = 'ok'; });
      $('#notes').value = r.notes || ''; renderChecks(); renderResults();
    }).catch(function () {}); else { renderChecks(); renderResults(); }
  }

  /* ================================================================ satellites catalogue */
  var satF = 'all';
  function renderSats() {
    var SA = window.SATS, pg = $('#satsPage'); if (!SA) return;
    var keys = ['all'].concat(Object.keys(SA.ACC));
    var rows = SA.ROWS.filter(function (r) { return satF === 'all' || r[0] === satF; });
    var used = {}; rows.forEach(function (r) { used[r[8]] = 1; if (r[10]) used[r[10]] = 1; });
    pg.innerHTML = '<h1>' + t('الأقمار الصناعية', 'Satellites') + '</h1><p class="lead">' + t('الأقمار الصناعية والبيانات الفضائية التي يقيس بها افحص أرضي فعلًا. كلها مجانية، وترخيصها يسمح باستخدامها في خدمة مدفوعة مع ذكر المصدر.', 'The satellites and space data Ifhas Ardhi actually measures with. All are free, and their licences allow use in a paid service with attribution.') + '</p>' +
      '<div class="chips" id="satF">' + keys.map(function (k) { return '<button class="chip' + (satF === k ? ' on' : '') + '" data-sf="' + k + '">' + (k === 'all' ? t('الكل', 'All') : esc(t(SA.ACC[k][0], SA.ACC[k][1]))) + ' <span class="num mute">' + (k === 'all' ? SA.ROWS.length : SA.ROWS.filter(function (r) { return r[0] === k; }).length) + '</span></button>'; }).join('') + '</div>' +
      '<div class="tbl-wrap card" style="padding:0"><table class="tbl"><thead><tr><th>' + t('القمر', 'Satellite') + '</th><th>' + t('الجهة', 'Operator') + '</th><th>' + t('النوع', 'Type') + '</th><th>' + t('السنوات', 'Years') + '</th><th>' + t('الدقة', 'Resolution') + '</th><th>' + t('ما يفيد في فحص الأرض', 'Use for land checks') + '</th><th>' + t('الترخيص', 'Licence') + '</th><th>' + t('الوصول', 'Access') + '</th></tr></thead><tbody>' +
      rows.map(function (r) { var A = SA.ACC[r[0]], T = SA.TYP[r[1]] || ['', '']; return '<tr><td class="ltr"><b>' + esc(r[2]) + '</b><br><a class="small" target="_blank" rel="noopener" href="' + esc(SA.SRC[r[8]][1]) + '">' + t('المصدر', 'source') + '</a></td><td class="ltr small">' + esc(r[3]) + '</td><td>' + esc(t(T[0], T[1])) + '</td><td class="num ltr">' + esc(r[4]) + '</td><td class="num ltr">' + esc(r[5]) + '</td><td class="small">' + esc(t(r[6], r[7])) + '</td><td class="small">' + esc(t(r[9][0], r[9][1])) + (r[10] ? '<br><a target="_blank" rel="noopener" href="' + esc(SA.SRC[r[10]][1]) + '">' + t('نص الترخيص', 'licence text') + '</a>' : '') + '</td><td><span class="pill ' + A[2] + '">' + esc(t(A[0], A[1])) + '</span></td></tr>'; }).join('') + '</tbody></table></div>' +
      '<details class="more"><summary>' + t('مصادر هذه الصفحة', 'Sources for this page') + '</summary><ul class="small">' + Object.keys(used).map(function (k) { return '<li class="ltr"><a target="_blank" rel="noopener" href="' + esc(SA.SRC[k][1]) + '">' + esc(SA.SRC[k][0]) + '</a></li>'; }).join('') + '</ul></details>';
    $$('[data-sf]', pg).forEach(function (b) { b.onclick = function () { satF = b.dataset.sf; renderSats(); }; });
  }

  /* ================================================================ lab analysis */
  function renderLab() {
    var pg = $('#labPage');
    pg.innerHTML = '<h1>' + t('التحليل المختبري لعينة التربة', 'Soil sample lab analysis') + '</h1><p class="lead">' + t('أدخل نتائج المختبر كما في ورقة النتائج. يُقرأ كل رقم وفق معياره المنشور، وما ليس له معيار منشور يُسجَّل لمراجعة المختص.', 'Enter the results as printed on the lab sheet. Each value is read against its published standard; values without one are recorded for the specialist.') + '</p>' +
      '<form class="card" id="labF" style="display:grid;gap:14px"><div class="grid3"><label class="f"><span>' + t('القطعة', 'Plot') + '</span><select class="in" id="lbPlot"><option value="">' + t('— بدون قطعة —', '— no plot —') + '</option></select></label><label class="f"><span>' + t('رقم العينة', 'Sample number') + '</span><input class="in" id="lbS"></label><label class="f"><span>' + t('عمق العينة (سم)', 'Sample depth (cm)') + '</span><input class="in num ltr" id="lbD" type="number" min="0"></label></div>' +
      '<div class="grid2"><label class="f"><span>' + t('المختبر', 'Laboratory') + '</span><input class="in" id="lbL"></label><label class="f"><span>' + t('تاريخ النتيجة', 'Result date') + '</span><input class="in ltr" id="lbT" type="date" value="' + IA.today() + '"></label></div>' +
      '<label class="f" style="max-width:360px"><span>' + t('استخدام الأرض (لمقارنة التلوث بالحد المناسب)', 'Land use (to compare contamination with the right limit)') + '</span><select class="in" id="lbUse"><option value="res">' + t('سكني', 'Residential') + '</option><option value="agri">' + t('زراعي', 'Agricultural') + '</option></select></label>' +
      LAB.SECTIONS.map(function (sec) { return '<details class="more"' + (sec[0] === 'build' ? ' open' : '') + '><summary>' + esc(t(sec[1], sec[2])) + '</summary><div class="grid3">' + LAB.FIELDS.filter(function (f) { return f[5] === sec[0]; }).map(function (f) { return '<label class="f"><span>' + esc(t(f[1], f[2])) + (f[3] ? ' (' + f[3] + ')' : '') + '</span><input class="in num ltr" type="number" step="' + f[4] + '" data-lab="' + f[0] + '"></label>'; }).join('') + '</div></details>'; }).join('') +
      '<p class="small mute" style="margin:0">' + t('أدخل ما في ورقة المختبر فقط، واترك الباقي فارغًا.', 'Enter only what is on the lab sheet and leave the rest empty.') + '</p>' +
      '<div class="row-btns"><button class="btn primary">' + t('اقرأ النتائج واحفظها', 'Read and save the results') + '</button></div></form><div id="labOut"></div><h2 style="margin:8px 0 0;font-size:20px">' + t('تحاليل سابقة', 'Earlier analyses') + '</h2><div class="list" id="labList"></div>';
    IA.api('plots.list').then(function (list) { $('#lbPlot').innerHTML += list.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === S.plotId ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join(''); }).catch(function () {});
    $('#labF').addEventListener('submit', function (e) {
      e.preventDefault(); var v = {}; $$('[data-lab]').forEach(function (i) { v[i.dataset.lab] = i.value; });
      var ev = LAB.evaluate(v, { use: $('#lbUse').value }); if (!ev.rows.length) return IA.toast(t('أدخل قيمة واحدة على الأقل.', 'Enter at least one value.'), 'bad');
      $('#labOut').innerHTML = labTable(ev);
      IA.api('labs.save', { plotId: $('#lbPlot').value, sample: $('#lbS').value, depth: $('#lbD').value, lab: $('#lbL').value, date: $('#lbT').value, values: v, evaluation: ev.rows.map(function (r) { return [r.key, r.value, r.cls, r.level]; }), level: ev.level })
        .then(function () { IA.toast(t('حُفظ التحليل.', 'Analysis saved.'), 'ok'); labList(); }).catch(function (x) { IA.toast(x.message, 'bad'); });
    });
    labList();
  }
  function labTable(ev) {
    return '<div class="card lab-out" style="display:grid;gap:12px"><h3>' + t('القراءة وفق المعايير', 'Reading against the standards') + '</h3><div class="kv">' + ev.rows.map(function (r) { return '<div><span><b>' + esc(LAB.label(r.key)) + '</b><br><span class="num">' + esc(r.value) + '</span><br><span class="small mute">' + esc(r.meaning) + '</span></span><span><span class="pill ' + r.level + '">' + esc(r.cls) + '</span><br><span class="src ltr">' + esc(r.src) + '</span></span></div>'; }).join('') + '</div><p class="small mute">' + t('هذه قراءة فنية للأرقام؛ قرار تصميم الأساس يعود لمهندس التربة.', 'This is a technical reading of the numbers; the foundation design decision rests with the geotechnical engineer.') + '</p></div>';
  }
  function labList() {
    var box = $('#labList'); if (!box) return;
    IA.api('labs.list').then(function (list) {
      box.innerHTML = list.length ? list.map(function (x) { return '<div class="item"><div><h3>' + esc(x.sample || t('عينة', 'Sample')) + (x.plotName ? ' · ' + esc(x.plotName) : '') + '</h3><div class="mute">' + esc(x.lab || '') + ' · ' + esc(String(x.date).slice(0, 10)) + '</div></div><span class="pill ' + esc(x.level) + '">' + esc(LV[x.level] ? t(LV[x.level][0], LV[x.level][1]) : x.level) + '</span></div>'; }).join('') : '<div class="empty">' + t('لا توجد تحاليل بعد.', 'No analyses yet.') + '</div>';
    }).catch(function (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  /* ================================================================ field requests */
  var SVC = { insar: ['قياس هبوط الأرض برادار Sentinel-1 (InSAR)', 'Ground subsidence measurement with Sentinel-1 radar (InSAR)'], archive: ['صور تاريخية أقدم للأرض (1960–1984) يجهزها الفريق', 'Older historical images of the land (1960–1984), prepared by the team'], gps: ['مسح حدود القطعة بجهاز GPS', 'GPS survey of the plot boundary'], visit: ['زيارة موقع وتحقق من الخدمات المحيطة', 'Site visit and check of the services around'], sample: ['أخذ عينة تربة وتحليلها مختبريًا', 'Soil sampling and lab analysis'], resistivity: ['جسّ كهربائي للمياه الجوفية', 'Resistivity sounding for groundwater'], full: ['فحص ميداني شامل', 'Full field inspection'] };
  var FST = { new: ['جديد', 'New', 'info'], scheduled: ['مجدول', 'Scheduled', 'warn'], done: ['منجز', 'Done', 'ok'], cancelled: ['ملغى', 'Cancelled', 'idle'] };
  function renderField() {
    var pg = $('#fieldPage');
    pg.innerHTML = '<h1>' + t('الطلبات الميدانية', 'Field requests') + '</h1><p class="lead">' + t('ما لا يُحسم عن بُعد يذهب إليه فريق افحص أرضي. كل خدمة تُطلب وحدها.', 'What cannot be settled remotely, the Ifhas Ardhi team visits. Each service is ordered on its own.') + '</p>' +
      '<form class="card" id="fF" style="display:grid;gap:14px"><div class="grid2"><label class="f"><span>' + t('الخدمة', 'Service') + '</span><select class="in" id="fS">' + Object.keys(SVC).map(function (k) { return '<option value="' + k + '"' + (S.fieldKind === k ? ' selected' : '') + '>' + esc(t(SVC[k][0], SVC[k][1])) + '</option>'; }).join('') + '</select></label><label class="f"><span>' + t('القطعة', 'Plot') + '</span><select class="in" id="fP"><option value="">' + t('— قطعة غير محفوظة —', '— unsaved plot —') + '</option></select></label></div>' +
      '<div class="grid2"><label class="f"><span>' + t('هاتف التواصل', 'Contact phone') + '</span><input class="in ltr" id="fT" inputmode="tel" autocomplete="tel"></label><label class="f"><span>' + t('الموقع أو العنوان', 'Location or address') + '</span><input class="in" id="fA"></label></div>' +
      '<label class="f"><span>' + t('ملاحظات', 'Notes') + '</span><textarea class="in" id="fN"></textarea></label><div class="row-btns"><button class="btn primary">' + t('أرسل الطلب', 'Send the request') + '</button></div></form><h2 style="margin:8px 0 0;font-size:20px">' + t('الطلبات', 'Requests') + '</h2><div class="list" id="fList"></div>' + (staff() ? visitFormHtml() : '');
    S.fieldKind = ''; if (S.fieldNote) { $('#fN').value = S.fieldNote; S.fieldNote = ''; }
    if (staff()) bindVisit();
    if (S.ring.length >= 3) { var c = G.centroid(S.ring); $('#fA').value = c[0].toFixed(6) + ', ' + c[1].toFixed(6); }
    IA.api('plots.list').then(function (list) { $('#fP').innerHTML += list.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === S.plotId ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join(''); }).catch(function () {});
    $('#fF').addEventListener('submit', function (e) {
      e.preventDefault(); if (!$('#fT').value.trim()) return IA.toast(t('أضف رقم هاتف للتواصل.', 'Add a contact phone.'), 'bad');
      IA.api('field.request', { service: $('#fS').value, plotId: $('#fP').value, phone: $('#fT').value.trim(), address: $('#fA').value.trim(), notes: $('#fN').value.trim() })
        .then(function () { IA.toast(t('أُرسل الطلب، وسيتصل بك الفريق.', 'Request sent; the team will call you.'), 'ok'); $('#fN').value = ''; fieldList(); }).catch(function (x) { IA.toast(x.message, 'bad'); });
    });
    fieldList();
  }
  /* ---------------------------------------------------------------- field visit form (team) */
  var VQ = [
    ['landClass', 'sel', 'صنف الأرض حسب سندها', 'Land class on its title deed', [['res', 'سكني', 'Residential'], ['agri', 'زراعي', 'Agricultural'], ['ind', 'صناعي', 'Industrial'], ['com', 'تجاري', 'Commercial'], ['unk', 'غير معروف', 'Unknown']]],
    ['road', 'sel', 'الطريق إلى القطعة', 'Road to the plot', [['paved', 'معبّد', 'Paved'], ['gravel', 'مفروش بالحصى', 'Gravel'], ['dirt', 'ترابي', 'Dirt'], ['none', 'لا يوجد', 'None']]],
    ['power', 'chk', 'كهرباء وطنية قريبة', 'Grid electricity nearby'], ['tap', 'chk', 'ماء إسالة', 'Mains water'], ['sewer', 'chk', 'مجاري', 'Sewer'],
    ['ponding', 'chk', 'آثار تجمّع مياه أو غمر', 'Signs of ponding or flooding'], ['cracks', 'chk', 'تشققات في المباني المجاورة', 'Cracks in nearby buildings'], ['salt', 'chk', 'أملاح ظاهرة على السطح', 'Visible salt on the surface'], ['sand', 'chk', 'رمال زاحفة', 'Drifting sand'],
    ['wellLevel', 'num', 'منسوب الماء في أقرب بئر (م تحت السطح)', 'Water level in the nearest well (m below ground)'], ['wellEc', 'num', 'إيصالية ماء البئر (dS/m)', 'Well water conductivity (dS/m)'], ['wellDist', 'num', 'بعد البئر عن القطعة (م)', 'Distance of the well from the plot (m)'],
    ['restrict', 'txt', 'قيود ظاهرة (موقع أثري، ضغط عالٍ، أنبوب، مقلع، مكب، مقبرة)', 'Visible restrictions (heritage site, power line, pipeline, quarry, landfill, cemetery)'],
    ['services', 'txt', 'خدمات تأكدت منها ميدانيًا', 'Services confirmed on site'],
    ['verdict', 'txt', 'خلاصة المختص', 'Specialist conclusion']
  ];
  function visitFormHtml() {
    return '<h2 style="margin:16px 0 0;font-size:20px">' + t('نموذج الزيارة الميدانية', 'Field visit form') + '</h2><form class="card" id="vF" style="display:grid;gap:12px"><div class="grid2"><label class="f"><span>' + t('القطعة', 'Plot') + '</span><select class="in" id="vP"></select></label><label class="f"><span>' + t('تاريخ الزيارة', 'Visit date') + '</span><input class="in ltr" type="date" id="vD" value="' + IA.today() + '"></label></div>' +
      '<div class="grid2">' + VQ.filter(function (q) { return q[1] === 'sel'; }).map(function (q) { return '<label class="f"><span>' + esc(t(q[2], q[3])) + '</span><select class="in" data-vq="' + q[0] + '">' + q[4].map(function (o) { return '<option value="' + o[0] + '">' + esc(t(o[1], o[2])) + '</option>'; }).join('') + '</select></label>'; }).join('') + '</div>' +
      '<div class="chips">' + VQ.filter(function (q) { return q[1] === 'chk'; }).map(function (q) { return '<label class="chip" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-vq="' + q[0] + '"> ' + esc(t(q[2], q[3])) + '</label>'; }).join('') + '</div>' +
      '<div class="grid3">' + VQ.filter(function (q) { return q[1] === 'num'; }).map(function (q) { return '<label class="f"><span>' + esc(t(q[2], q[3])) + '</span><input class="in num ltr" type="number" step="0.01" data-vq="' + q[0] + '"></label>'; }).join('') + '</div>' +
      VQ.filter(function (q) { return q[1] === 'txt'; }).map(function (q) { return '<label class="f"><span>' + esc(t(q[2], q[3])) + '</span><textarea class="in" style="min-height:64px" data-vq="' + q[0] + '"></textarea></label>'; }).join('') +
      '<div class="row-btns"><button class="btn primary">' + t('احفظ نتائج الزيارة', 'Save the visit results') + '</button></div><p class="small mute" style="margin:0">' + t('النتائج تظهر في تقرير القطعة بعنوان «الزيارة الميدانية»، ومنسوب البئر يُضاف إلى قاعدة الآبار.', 'The results appear in the plot report under «Site visit», and the well level is added to the well records.') + '</p></form>';
  }
  function bindVisit() {
    IA.api('plots.list').then(function (list) { $('#vP').innerHTML = list.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === S.plotId ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join(''); }).catch(function () {});
    $('#vF').addEventListener('submit', function (e) {
      e.preventDefault(); var d = {}; $$('[data-vq]').forEach(function (el) { d[el.dataset.vq] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
      if (!$('#vP').value) return IA.toast(t('احفظ القطعة أولًا ثم اخترها.', 'Save the plot first, then choose it.'), 'bad');
      IA.api('visit.save', { plotId: $('#vP').value, date: $('#vD').value, data: d }).then(function () {
        IA.toast(t('حُفظت نتائج الزيارة.', 'Visit results saved.'), 'ok');
        if (d.wellLevel !== '' && S.ring.length >= 3) { var c = G.centroid(S.ring); IA.api('wells.add', { lat: c[0], lon: c[1], depth_m: '', water_level_m: d.wellLevel, quality: d.wellEc ? 'EC ' + d.wellEc + ' dS/m' : '', source: t('زيارة ميدانية — على بعد ', 'Site visit — ') + (d.wellDist || '?') + t(' م من القطعة', ' m from the plot'), date: $('#vD').value }).catch(function () {}); }
      }).catch(function (x) { IA.toast(x.message, 'bad'); });
    });
  }
  C.VQ = VQ;
  function fieldList() {
    var box = $('#fList'); if (!box) return;
    IA.api('field.list').then(function (list) {
      box.innerHTML = list.length ? list.map(function (x) { var st = FST[x.status] || FST.new; return '<div class="item"><div><h3>' + esc(SVC[x.service] ? t(SVC[x.service][0], SVC[x.service][1]) : x.service) + '</h3><div class="mute">' + esc(String(x.created).slice(0, 10)) + ' · ' + esc(x.username) + ' · <span class="ltr">' + esc(x.phone) + '</span>' + (x.address ? ' · ' + esc(x.address) : '') + (x.notes ? '<br>' + esc(x.notes) : '') + '</div></div>' + (staff() ? '<select class="in" style="height:36px;width:auto" data-fst="' + esc(x.id) + '">' + Object.keys(FST).map(function (k) { return '<option value="' + k + '"' + (x.status === k ? ' selected' : '') + '>' + t(FST[k][0], FST[k][1]) + '</option>'; }).join('') + '</select>' : '<span class="pill ' + st[2] + '">' + t(st[0], st[1]) + '</span>') + '</div>'; }).join('') : '<div class="empty">' + t('لا توجد طلبات بعد.', 'No requests yet.') + '</div>';
      $$('[data-fst]', box).forEach(function (s) { s.addEventListener('change', function () { IA.api('field.update', { id: s.dataset.fst, status: s.value }).then(function () { IA.toast(t('حُدّثت الحالة.', 'Status updated.'), 'ok'); }).catch(function (e) { IA.toast(e.message, 'bad'); }); }); });
    }).catch(function (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  /* ================================================================ wells */
  function renderWells() {
    var pg = $('#wellsPage');
    pg.innerHTML = '<h1>' + t('قاعدة الآبار', 'Well records') + '</h1><p class="lead">' + t('كل بئر تُسجَّل هنا تقوّي فحص المياه الجوفية لكل القطع القريبة منها. الآبار التي يقيسها الفريق تُعلَّم بأنها متحقق منها.', 'Every well recorded here strengthens the groundwater check for all nearby plots. Wells measured by the team are marked verified.') + '</p>' +
      '<form class="card" id="wF" style="display:grid;gap:14px"><div class="grid3"><label class="f"><span>' + t('خط العرض', 'Latitude') + '</span><input class="in num ltr" id="wLa" type="number" step="0.000001" required></label><label class="f"><span>' + t('خط الطول', 'Longitude') + '</span><input class="in num ltr" id="wLo" type="number" step="0.000001" required></label><label class="f"><span>' + t('تاريخ القياس', 'Measurement date') + '</span><input class="in ltr" id="wDt" type="date" value="' + IA.today() + '"></label></div>' +
      '<div class="grid3"><label class="f"><span>' + t('عمق البئر (م)', 'Well depth (m)') + '</span><input class="in num ltr" id="wDp" type="number" step="0.1"></label><label class="f"><span>' + t('منسوب الماء تحت السطح (م)', 'Water level below ground (m)') + '</span><input class="in num ltr" id="wWl" type="number" step="0.1"></label><label class="f"><span>' + t('نوعية الماء (مثال: EC أو عذب/مالح)', 'Water quality (e.g. EC or fresh/saline)') + '</span><input class="in" id="wQ"></label></div>' +
      '<label class="f"><span>' + t('مصدر المعلومة', 'Source of the information') + '</span><input class="in" id="wS" placeholder="' + esc(t('قياس الفريق، صاحب البئر، شركة حفر، دراسة منشورة…', 'Team measurement, well owner, drilling company, published study…')) + '"></label>' +
      '<div class="row-btns"><button class="btn primary">' + t('سجّل البئر', 'Record the well') + '</button><button class="btn" type="button" id="wHere">' + t('استخدم مركز القطعة الحالية', 'Use the current plot centre') + '</button></div></form><div class="tbl-wrap card" style="padding:0"><table class="tbl"><thead><tr><th>' + t('الموقع', 'Location') + '</th><th>' + t('العمق', 'Depth') + '</th><th>' + t('المنسوب', 'Level') + '</th><th>' + t('النوعية', 'Quality') + '</th><th>' + t('المصدر', 'Source') + '</th><th>' + t('التاريخ', 'Date') + '</th></tr></thead><tbody id="wList"></tbody></table></div>';
    $('#wHere').addEventListener('click', function () { if (S.ring.length < 3) return IA.toast(t('لا توجد قطعة محددة.', 'No plot is marked.'), 'bad'); var c = G.centroid(S.ring); $('#wLa').value = c[0].toFixed(6); $('#wLo').value = c[1].toFixed(6); });
    $('#wF').addEventListener('submit', function (e) {
      e.preventDefault();
      IA.api('wells.add', { lat: +$('#wLa').value, lon: +$('#wLo').value, depth_m: $('#wDp').value, water_level_m: $('#wWl').value, quality: $('#wQ').value.trim(), source: $('#wS').value.trim(), date: $('#wDt').value })
        .then(function () { IA.toast(t('سُجّلت البئر.', 'Well recorded.'), 'ok'); wellList(); }).catch(function (x) { IA.toast(x.message, 'bad'); });
    });
    wellList();
  }
  function wellList() {
    IA.api('wells.list').then(function (list) {
      $('#wList').innerHTML = list.length ? list.map(function (x) { return '<tr><td class="ltr num">' + (+x.lat).toFixed(5) + ', ' + (+x.lon).toFixed(5) + '</td><td class="num">' + esc(x.depth_m) + '</td><td class="num">' + esc(x.water_level_m) + '</td><td>' + esc(x.quality) + '</td><td>' + esc(x.source) + (x.verified === true || x.verified === 'TRUE' ? ' <span class="pill ok">' + t('متحقق', 'verified') + '</span>' : '') + '</td><td class="num">' + esc(String(x.date).slice(0, 10)) + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="mute">' + t('لا توجد آبار مسجلة بعد.', 'No wells recorded yet.') + '</td></tr>';
    }).catch(function (e) { $('#wList').innerHTML = '<tr><td colspan="6">' + esc(e.message) + '</td></tr>'; });
  }

  /* ================================================================ users (admin) */
  function renderUsers() {
    var pg = $('#usersPage');
    pg.innerHTML = '<h1>' + t('المستخدمون', 'Users') + '</h1><p class="lead">' + t('الحسابات تُنشأ من هنا فقط. المكتب يفحص ويحفظ ويطلب؛ المختص يتحقق من المنشآت ويحدّث الطلبات؛ المدير يدير الحسابات.', 'Accounts are created here only. An office checks, saves and orders; a specialist verifies places and updates requests; an admin manages accounts.') + '</p>' +
      '<form class="card" id="uF" style="display:grid;gap:14px"><div class="grid3"><label class="f"><span>' + t('اسم المستخدم (إنجليزي)', 'Username (Latin)') + '</span><input class="in ltr" id="uU" required pattern="[a-z0-9_.]{3,24}" autocapitalize="none"></label><label class="f"><span>' + t('الاسم الظاهر', 'Display name') + '</span><input class="in" id="uN" required></label><label class="f"><span>' + t('الدور', 'Role') + '</span><select class="in" id="uR"><option value="office">' + t('مكتب', 'Office') + '</option><option value="staff">' + t('مختص', 'Specialist') + '</option><option value="admin">' + t('مدير', 'Admin') + '</option></select></label></div>' +
      '<div class="grid2"><label class="f"><span>' + t('كلمة المرور (8 أحرف على الأقل)', 'Password (at least 8 characters)') + '</span><input class="in ltr" id="uP" required minlength="8"></label><label class="f"><span>' + t('الهاتف', 'Phone') + '</span><input class="in ltr" id="uT"></label></div><div class="row-btns"><button class="btn primary">' + t('أنشئ الحساب', 'Create the account') + '</button></div></form><div class="list" id="uList"></div>';
    $('#uF').addEventListener('submit', function (e) {
      e.preventDefault();
      IA.api('users.create', { username: $('#uU').value.trim().toLowerCase(), name: $('#uN').value.trim(), role: $('#uR').value, password: $('#uP').value, phone: $('#uT').value.trim() })
        .then(function () { IA.toast(t('أُنشئ الحساب.', 'Account created.'), 'ok'); $('#uF').reset(); userList(); }).catch(function (x) { IA.toast(x.message, 'bad'); });
    });
    userList();
  }
  function userList() {
    IA.api('users.list').then(function (list) {
      $('#uList').innerHTML = list.map(function (u) { var on = u.active === true || u.active === 'TRUE'; return '<div class="item"><div><h3>' + esc(u.name) + ' <span class="mute ltr">@' + esc(u.username) + '</span></h3><div class="mute">' + roleName(u.role) + ' · ' + t('آخر دخول ', 'last sign-in ') + esc(String(u.lastLogin || '—').slice(0, 16)) + '</div></div><div class="row-btns"><span class="pill ' + (on ? 'ok' : 'idle') + '">' + (on ? t('فعّال', 'Active') : t('موقوف', 'Disabled')) + '</span>' + (u.username !== S.user.username ? '<button class="btn sm" data-tg="' + esc(u.username) + '" data-on="' + (on ? 0 : 1) + '">' + (on ? t('أوقف', 'Disable') : t('فعّل', 'Enable')) + '</button>' : '') + '<button class="btn sm" data-pw="' + esc(u.username) + '">' + t('كلمة مرور جديدة', 'New password') + '</button></div></div>'; }).join('');
      $$('[data-tg]').forEach(function (b) { b.addEventListener('click', function () { IA.api('users.setActive', { username: b.dataset.tg, active: b.dataset.on === '1' }).then(userList).catch(function (e) { IA.toast(e.message, 'bad'); }); }); });
      $$('[data-pw]').forEach(function (b) { b.addEventListener('click', function () {
        var row = b.closest('.item'), f = document.createElement('div'); f.className = 'row-btns'; f.style.gridColumn = '1/-1';
        f.innerHTML = '<input class="in ltr" style="max-width:240px" minlength="8" placeholder="' + esc(t('كلمة المرور الجديدة', 'New password')) + '"><button class="btn sm primary">' + t('احفظ', 'Save') + '</button>'; row.appendChild(f);
        f.querySelector('button').onclick = function () { var v = f.querySelector('input').value; if (v.length < 8) return IA.toast(t('8 أحرف على الأقل.', 'At least 8 characters.'), 'bad'); IA.api('users.setPassword', { username: b.dataset.pw, password: v }).then(function () { IA.toast(t('تغيّرت كلمة المرور.', 'Password changed.'), 'ok'); f.remove(); }).catch(function (e) { IA.toast(e.message, 'bad'); }); };
      }); });
    }).catch(function (e) { $('#uList').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }
})();
