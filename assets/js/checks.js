/* افحص أرضي — the remote checks. Each check takes the plot context and resolves to a result:
   { id, level: ok|warn|bad|info, score: 0..100 | null, summary, rows: [[label, value, pill?]], conf: global|local|field, src, data } */
(function (w) {
  'use strict';
  var G = w.GEO, IA = w.IA, t = function (a, e) { return IA.t(a, e); }, F = function (v, d) { return IA.fmt(v, d); };
  var C = w.CHECKS = {};

  C.LIST = [
    { id: 'flood', w: 30, ar: 'خطر الغرق والمياه السطحية', en: 'Flood and surface water' },
    { id: 'terrain', w: 15, ar: 'التضاريس وتجمّع المياه', en: 'Terrain and ponding' },
    { id: 'services', w: 20, ar: 'الخدمات ضمن النطاق', en: 'Services within the radius' },
    { id: 'history', w: 5, ar: 'تاريخ الأرض والغطاء الأرضي', en: 'Land history and cover' },
    { id: 'growth', w: 10, ar: 'نمو العمران حولها', en: 'Urban growth around it' },
    { id: 'soil', w: 10, ar: 'التربة ومناخها', en: 'Soil and its climate' },
    { id: 'water', w: 10, ar: 'المياه الجوفية والآبار', en: 'Groundwater and wells' }
  ];
  C.name = function (id) { var m = C.LIST.filter(function (x) { return x.id === id; })[0]; return m ? t(m.ar, m.en) : id; };
  C.weight = function (id) { var m = C.LIST.filter(function (x) { return x.id === id; })[0]; return m ? m.w : 0; };
  C.overall = function (results) {
    var s = 0, wsum = 0; Object.keys(results).forEach(function (k) { var r = results[k]; if (r && r.score != null) { s += r.score * C.weight(k); wsum += C.weight(k); } });
    return wsum ? Math.round(s / wsum) : null;
  };
  C.levelOf = function (score) { return score == null ? 'info' : score >= 75 ? 'ok' : score >= 50 ? 'warn' : 'bad'; };
  function m(v) { return v < 1000 ? F(v, 0) + t(' م', ' m') : F(v / 1000, v < 10000 ? 1 : 0) + t(' كم', ' km'); }
  C.m = m;

  /* ------------------------------------------------------------ 1. flood and surface water (JRC Global Surface Water, Landsat since 1984) */
  C.flood = function (ctx) {
    var plotBox = G.bbox(ctx.ring, 60), wide = G.boxAround(ctx.c, 1500), q = '&assets=occurrence&nodata=255&resampling=nearest';
    return Promise.all([G.layer('jrc-gsw', plotBox, null, q, 256), G.layer('jrc-gsw', wide, null, q, 512)]).then(function (L) {
      var P = L[0], W = L[1]; if (!P || !W) throw new Error(t('أطلس المياه السطحية لا يغطي هذا الموقع.', 'The surface-water atlas does not cover this place.'));
      var n = 0, wet = 0, maxOcc = 0, i;
      for (i = 0; i < P.w * P.h; i++) { if (!P.ok[i]) continue; var ll = G.pxLatLon(P, i); if (!G.inPoly(ll[0], ll[1], ctx.ring) && G.dist(ll, ctx.c) > Math.max(45, Math.sqrt(ctx.area) / 2 + 30)) continue; n++; var v = P.v[i]; if (v > 0 && v <= 100) { wet++; maxOcc = Math.max(maxOcc, v); } }
      var near = Infinity, nearPerm = Infinity;
      for (i = 0; i < W.w * W.h; i++) { if (!W.ok[i]) continue; var o = W.v[i]; if (o > 0 && o <= 100) { var d = G.dist(G.pxLatLon(W, i), ctx.c); if (d < near) near = d; if (o >= 50 && d < nearPerm) nearPerm = d; } }
      var share = n ? wet / n * 100 : 0, score, level, summary;
      if (wet && maxOcc >= 25) { score = 15; level = 'bad'; summary = t('سطح القطعة كان ماءً في نسبة كبيرة من رصدات الأقمار الصناعية منذ 1984 (حتى ' + F(maxOcc) + ' % من الرصدات). أرض معرّضة للغمر.', 'The plot surface was water in a large share of satellite observations since 1984 (up to ' + F(maxOcc) + ' % of them). This land floods.'); }
      else if (wet) { score = 50; level = 'warn'; summary = t('غُمر جزء من القطعة بالماء في بعض السنوات منذ 1984 (' + F(maxOcc) + ' % من الرصدات كحد أعلى). يلزم السؤال عن الفيضانات الموسمية والتحقق ميدانيًا.', 'Part of the plot was under water in some years since 1984 (at most ' + F(maxOcc) + ' % of observations). Ask about seasonal floods and check on site.'); }
      else if (nearPerm < 250) { score = 70; level = 'warn'; summary = t('القطعة لم تُغمر منذ 1984، لكن مياهًا دائمة تقع على بعد ' + m(nearPerm) + ' منها.', 'The plot has not flooded since 1984, but permanent water lies ' + m(nearPerm) + ' away.'); }
      else { score = 95; level = 'ok'; summary = t('لم تغمر المياه هذه القطعة في أي رصد للأقمار الصناعية منذ 1984.', 'Water has not covered this plot in any satellite observation since 1984.'); }
      return { id: 'flood', level: level, score: score, summary: summary, conf: 'global', src: 'JRC Global Surface Water · Landsat 1984–2021 · European Commission',
        rows: [[t('نسبة سطح القطعة الذي غُمر يومًا', 'Share of the plot ever under water'), F(share, 0) + ' %', wet ? 'warn' : 'ok'],
               [t('أعلى تكرار للمياه داخل القطعة', 'Highest water occurrence inside the plot'), F(maxOcc) + ' %'],
               [t('أقرب مياه سطحية (أي سنة)', 'Nearest surface water (any year)'), isFinite(near) ? m(near) : t('أبعد من 1.5 كم', 'beyond 1.5 km')],
               [t('أقرب مياه شبه دائمة', 'Nearest near-permanent water'), isFinite(nearPerm) ? m(nearPerm) : t('أبعد من 1.5 كم', 'beyond 1.5 km')]],
        data: { share: share, maxOcc: maxOcc, near: near, nearPerm: nearPerm } };
    });
  };

  /* ------------------------------------------------------------ 2. terrain: is the plot lower than its surroundings? (Copernicus DEM) */
  C.terrain = function (ctx) {
    var pts = [], inside = [], b = G.bbox(ctx.ring, 0), i, j;
    for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { var la = b.s + (b.n - b.s) * (i + 0.5) / 4, lo = b.w + (b.e - b.w) * (j + 0.5) / 4; if (G.inPoly(la, lo, ctx.ring)) inside.push([la, lo]); }
    if (!inside.length) inside.push(ctx.c);
    var r1 = Math.max(150, Math.sqrt(ctx.area) / 2 + 120), r2 = r1 * 4, ring1 = [], ring2 = [];
    for (i = 0; i < 12; i++) { ring1.push(G.offset(ctx.c, i * 30, r1)); ring2.push(G.offset(ctx.c, i * 30, r2)); }
    pts = inside.concat(ring1, ring2);
    var box = G.boxAround(ctx.c, r2 + 150), DEM = null;
    return C._dem(box, 256).then(function (L) {
      DEM = L;
      var zAt = function (p) { var x = Math.min(L.w - 1, Math.max(0, Math.floor((p[1] - L.b.w) / (L.b.e - L.b.w) * L.w))), y = Math.min(L.h - 1, Math.max(0, Math.floor((L.b.n - p[0]) / (L.b.n - L.b.s) * L.h))); return L.z[y * L.w + x]; };
      var E = pts.map(zAt);
      var mean = function (a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; };
      var eIn = E.slice(0, inside.length), e1 = E.slice(inside.length, inside.length + 12), e2 = E.slice(inside.length + 12);
      var zP = mean(eIn), z1 = mean(e1), z2 = mean(e2), rel1 = zP - z1, rel2 = zP - z2;
      var lows = e1.filter(function (v) { return v < zP; }).length;
      var slope = 0; e2.forEach(function (v, k) { var opp = e2[(k + 6) % 12]; slope = Math.max(slope, Math.abs(v - opp) / (2 * r2) * 100); });
      var score = 90, level = 'ok', summary;
      if (rel1 < -1 && lows <= 2) { score = 40; level = 'bad'; summary = t('القطعة أخفض من محيطها القريب بنحو ' + F(-rel1, 1) + ' م، ومعظم ما حولها أعلى منها: مياه الأمطار تتجمع فيها على الأرجح.', 'The plot sits about ' + F(-rel1, 1) + ' m below its near surroundings, most of which is higher: rain water is likely to pond on it.'); }
      else if (rel1 < -0.3) { score = 65; level = 'warn'; summary = t('القطعة أخفض قليلًا من محيطها (' + F(-rel1, 1) + ' م). يُنصح بتعلية الأرض أو تصريف المياه قبل البناء.', 'The plot is slightly lower than its surroundings (' + F(-rel1, 1) + ' m). Raising the ground or draining it before building is advised.'); }
      else summary = t('القطعة ليست أخفض من محيطها، فلا يُتوقع أن تتجمع فيها مياه الأمطار.', 'The plot is not lower than its surroundings, so rain water is not expected to pond on it.');
      if (slope > 15) { score = Math.min(score, 60); level = level === 'bad' ? 'bad' : 'warn'; summary += ' ' + t('الانحدار العام حولها شديد (' + F(slope, 0) + ' %)، وقد يحتاج البناء إلى تسوية وجدران ساندة.', 'The general slope around it is steep (' + F(slope, 0) + ' %); building may need levelling and retaining walls.'); }
      var cv = document.createElement('canvas'); cv.width = DEM.w; cv.height = DEM.h; var g2 = cv.getContext('2d'), im = g2.createImageData(DEM.w, DEM.h), cs = (2 * (r2 + 150)) / DEM.w, Z = DEM.z, Wd = DEM.w;
      for (var yy = 1; yy < DEM.h - 1; yy++) for (var xx = 1; xx < Wd - 1; xx++) { var q = yy * Wd + xx, dx = (Z[q + 1] - Z[q - 1]) / (2 * cs) * 3, dy = (Z[q + Wd] - Z[q - Wd]) / (2 * cs) * 3, sl = Math.atan(Math.sqrt(dx * dx + dy * dy)), as = Math.atan2(dy, -dx), hs = Math.cos(0.785) * Math.cos(sl) + Math.sin(0.785) * Math.sin(sl) * Math.cos(5.5 - as), v = Math.max(0, Math.min(255, hs * 255)); im.data[4 * q] = im.data[4 * q + 1] = im.data[4 * q + 2] = v; im.data[4 * q + 3] = 170; }
      g2.putImageData(im, 0, 0);
      return { id: 'terrain', level: level, score: score, summary: summary, conf: 'global', src: 'Copernicus DEM GLO-30 (© DLR, Airbus, provided under COPERNICUS by the EU and ESA) · ±2–4 m vertical',
        rows: [[t('ارتفاع القطعة فوق سطح البحر', 'Plot elevation above sea level'), F(zP, 0) + t(' م', ' m')],
               [t('الفرق عن المحيط القريب', 'Difference from the near surroundings'), (rel1 >= 0 ? '+' : '') + F(rel1, 1) + t(' م', ' m') + t(' (حلقة ', ' (ring ') + m(r1) + ')', rel1 < -0.3 ? 'warn' : 'ok'],
               [t('الفرق عن المحيط الأبعد', 'Difference from the wider surroundings'), (rel2 >= 0 ? '+' : '') + F(rel2, 1) + t(' م', ' m') + t(' (حلقة ', ' (ring ') + m(r2) + ')'],
               [t('أكبر انحدار عام حولها', 'Steepest general slope around it'), F(slope, 1) + ' %']],
        note: t('الدقة الرأسية لنموذج الارتفاع بضعة أمتار؛ الفروق الصغيرة تُؤكَّد بمسح ميداني.', 'The elevation model is accurate to a few metres vertically; small differences are confirmed by a field survey.'),
        data: { z: zP, rel1: rel1, rel2: rel2, slope: slope, overlay: { kind: 'image', url: cv.toDataURL('image/png'), b: box, name: ['التضاريس المظللة', 'Shaded relief'] } } };
    });
  };

  /* ------------------------------------------------------------ 3. services within the chosen radius */
  var CAT = {
    school: ['مدرسة', 'School', '#2C6E9B'], kindergarten: ['روضة', 'Kindergarten', '#2C6E9B'], university: ['جامعة / كلية', 'University / college', '#5B4BA0'], college: ['جامعة / كلية', 'University / college', '#5B4BA0'],
    hospital: ['مستشفى', 'Hospital', '#B23A2E'], clinic: ['مستوصف / مركز صحي', 'Clinic / health centre', '#D0583F'], doctors: ['عيادة', 'Doctor', '#D0583F'], pharmacy: ['صيدلية', 'Pharmacy', '#D0583F'],
    place_of_worship: ['جامع / دار عبادة', 'Mosque / place of worship', '#1F8A64'], marketplace: ['سوق', 'Market', '#C27A12'], supermarket: ['أسواق مركزية', 'Supermarket', '#C27A12'], mall: ['مركز تجاري', 'Mall', '#C27A12'],
    fuel: ['محطة وقود', 'Fuel station', '#6A7570'], police: ['مركز شرطة', 'Police', '#3E4B45'], fire_station: ['دفاع مدني', 'Fire station', '#3E4B45'], bank: ['مصرف', 'Bank', '#6A7570']
  };
  C.CAT = CAT;
  C.catName = function (k) { return CAT[k] ? t(CAT[k][0], CAT[k][1]) : k; };
  /* overpass-api.de is often at capacity; the mail.ru mirror answers reliably but slowly (checked Dec 2026) */
  var OVP = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  /* one request at a time (the public servers allow very few per address), the same query answered once per session,
     and answers kept in this browser for 7 days */
  var OVQ = Promise.resolve(), OVM = {};
  function ovKey(q) { var h = 0; for (var i = 0; i < q.length; i++) h = (h * 31 + q.charCodeAt(i)) | 0; return 'ia_ovp_' + h; }
  function overpassRaw(q, k) {
    k = k || 0;
    return fetch(OVP[k], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function (e) { if (k + 1 < OVP.length) return new Promise(function (res) { setTimeout(res, [800, 5000, 10000][k] || 1000); }).then(function () { return overpassRaw(q, k + 1); }); throw new Error(t('خدمة الخرائط مشغولة الآن؛ أعد المحاولة بعد دقيقة.', 'The map service is busy; try again in a minute.')); });
  }
  function overpass(q) {
    var key = ovKey(q); if (OVM[key]) return OVM[key];
    try { var c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < 7 * 864e5) return (OVM[key] = Promise.resolve(c.j)); } catch (e) {}
    var p = OVQ.then(function () { return overpassRaw(q); });
    OVQ = p.catch(function () {});
    OVM[key] = p.then(function (j) { try { var s = JSON.stringify({ t: Date.now(), j: j }); if (s.length < 1500000) localStorage.setItem(key, s); } catch (e) { try { Object.keys(localStorage).forEach(function (k2) { if (k2.indexOf('ia_ovp_') === 0) localStorage.removeItem(k2); }); } catch (e2) {} } return j; });
    OVM[key].catch(function () { delete OVM[key]; });
    return OVM[key];
  }
  C._overpass = overpass;
  C.services = function (ctx) {
    var R = Math.round(ctx.radiusKm * 1000), la = ctx.c[0].toFixed(6), lo = ctx.c[1].toFixed(6), A = '(around:' + R + ',' + la + ',' + lo + ')';
    var q1 = '[out:json][timeout:60];(nwr' + A + '[amenity~"^(school|kindergarten|college|university|hospital|clinic|doctors|pharmacy|place_of_worship|marketplace|fuel|police|fire_station|bank)$"];nwr' + A + '[shop~"^(supermarket|mall)$"];nwr' + A + '[healthcare~"^(hospital|clinic|centre)$"];);out center tags 600;';
    var q2 = '[out:json][timeout:60];way(around:' + Math.max(3000, R) + ',' + la + ',' + lo + ')[highway~"^(motorway|trunk|primary|secondary|tertiary)$"];out geom 200;';
    return Promise.all([overpass(q1), overpass(q2)]).then(function (J) {
      var items = [], seen = {};
      (J[0].elements || []).forEach(function (e) {
        var tg = e.tags || {}, k = tg.amenity || tg.shop || (tg.healthcare === 'centre' ? 'clinic' : tg.healthcare); if (!CAT[k]) return;
        var p = e.type === 'node' ? [e.lat, e.lon] : e.center ? [e.center.lat, e.center.lon] : null; if (!p) return;
        var key = k + Math.round(p[0] * 2000) + ':' + Math.round(p[1] * 2000); if (seen[key]) return; seen[key] = 1;
        items.push({ id: e.type[0] + e.id, cat: k, name: tg['name:' + IA.lang] || tg.name || tg['name:ar'] || tg['name:en'] || '', lat: p[0], lon: p[1], d: G.dist(ctx.c, p), status: 'mapped' });
      });
      items.sort(function (a, b) { return a.d - b.d; });
      var road = { d: Infinity, name: '', type: '' };
      (J[1].elements || []).forEach(function (wy) { var g = wy.geometry || []; for (var i = 1; i < g.length; i++) { var d = G.segDist(ctx.c, [g[i - 1].lat, g[i - 1].lon], [g[i].lat, g[i].lon]); if (d < road.d) road = { d: d, name: (wy.tags && (wy.tags.name || wy.tags.ref)) || '', type: wy.tags.highway }; } });
      return C.scoreServices(ctx, items, road);
    });
  };
  C.near = function (items, cats) { var f = items.filter(function (x) { return cats.indexOf(x.cat) >= 0 && x.status !== 'absent'; }); return f.length ? f[0] : null; };
  C.scoreServices = function (ctx, items, road) {
    var groups = { edu: ['school', 'kindergarten', 'university', 'college'], health: ['hospital', 'clinic', 'doctors', 'pharmacy'], daily: ['marketplace', 'supermarket', 'mall', 'fuel', 'bank'], worship: ['place_of_worship'], safety: ['police', 'fire_station'] };
    var live = items.filter(function (x) { return x.status !== 'absent'; });
    var cnt = function (cats) { return live.filter(function (x) { return cats.indexOf(x.cat) >= 0; }).length; };
    var sch = C.near(live, ['school']), hos = C.near(live, ['hospital']), hl = C.near(live, groups.health);
    var s = 0;
    s += sch ? (sch.d <= 1500 ? 30 : sch.d <= 3000 ? 20 : 12) : 6;
    s += hl ? (hl.d <= 2000 ? 30 : hl.d <= 5000 ? 20 : 12) : 6;
    s += road.d <= 500 ? 40 : road.d <= 1500 ? 26 : road.d <= 3000 ? 14 : 6;
    var level = C.levelOf(s), unverified = live.filter(function (x) { return x.status === 'mapped'; }).length;
    var summary = t('ضمن ' + F(ctx.radiusKm, ctx.radiusKm % 1 ? 1 : 0) + ' كم — منشآت تعليمية: ' + F(cnt(groups.edu)) + '، صحية: ' + F(cnt(groups.health)) + '، خدمية: ' + F(cnt(groups.daily)) + '. ',
      'Within ' + F(ctx.radiusKm) + ' km: ' + F(cnt(groups.edu)) + ' education, ' + F(cnt(groups.health)) + ' health and ' + F(cnt(groups.daily)) + ' daily-service places. ') +
      (isFinite(road.d) ? t('أقرب طريق رئيسي على بعد ' + m(road.d) + '.', 'The nearest main road is ' + m(road.d) + ' away.') : t('لا يوجد طريق رئيسي مسجل ضمن 3 كم.', 'No main road is recorded within 3 km.'));
    return { id: 'services', level: level, score: s, summary: summary, conf: unverified ? 'global' : 'local', src: t('خرائط عالمية مفتوحة + تحقق فريق افحص أرضي', 'Open world maps + Ifhas Ardhi team verification') + ' · © OpenStreetMap contributors (ODbL)',
      rows: [[t('أقرب مدرسة', 'Nearest school'), sch ? m(sch.d) : t('لا توجد ضمن النطاق', 'none in range'), sch && sch.d <= 1500 ? 'ok' : 'warn'],
             [t('أقرب مستشفى', 'Nearest hospital'), hos ? m(hos.d) : t('لا يوجد ضمن النطاق', 'none in range'), hos && hos.d <= 5000 ? 'ok' : 'warn'],
             [t('أقرب منشأة صحية (أي نوع)', 'Nearest health facility (any)'), hl ? m(hl.d) : '—'],
             [t('أقرب طريق رئيسي', 'Nearest main road'), isFinite(road.d) ? m(road.d) + (road.name ? ' · ' + road.name : '') : '—', road.d <= 500 ? 'ok' : road.d <= 1500 ? 'warn' : 'bad'],
             [t('منشآت لم يُتحقق منها بعد', 'Places not yet verified'), F(unverified), unverified ? 'warn' : 'ok']],
      note: t('ليست كل المنشآت مسجلة في الخرائط. ما يرصده الفريق من صور الأقمار الصناعية يُضاف يدويًا، وما يبقى مشكوكًا فيه يُتحقق منه ميدانيًا.', 'Not every place is on the maps. Places the team spots on satellite images are added by hand, and doubtful ones are checked on site.'),
      data: { items: items, road: road, radiusKm: ctx.radiusKm } };
  };

  /* ------------------------------------------------------------ 4. land history: high-resolution imagery releases and land cover by year */
  var LC = { 1: ['مياه', 'Water'], 2: ['أشجار وبساتين', 'Trees and orchards'], 4: ['نبات مغمور', 'Flooded vegetation'], 5: ['أرض زراعية', 'Farmland'], 7: ['مبانٍ', 'Buildings'], 8: ['أرض جرداء', 'Bare ground'], 9: ['ثلج', 'Snow'], 10: ['غيوم', 'Clouds'], 11: ['مراعٍ وشجيرات', 'Rangeland and shrubs'] };
  C.LC = LC;
  var LCY = [2017, 2018, 2019, 2020, 2021, 2022, 2023];
  function lcYear(b, y, ms) { return G.layer('io-lulc-annual-v02', b, [y + '-01-01T00:00:00Z', y + '-12-31T23:59:59Z'], '&assets=data&nodata=0&resampling=nearest', ms || 256); }
  var WB = null;
  C.wayback = function () {
    if (WB) return Promise.resolve(WB);
    return IA.getJSON('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json', { timeout: 20000 }).then(function (j) {
      WB = Object.keys(j).map(function (k) { var e = j[k], mt = /(\d{4}-\d{2}-\d{2})/.exec(e.itemTitle || ''); return { rel: +k, date: mt ? mt[1] : '', url: (e.itemURL || '').replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}') }; })
        .filter(function (e) { return e.date && e.url; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      return WB;
    });
  };
  C.history = function (ctx) {
    var b = G.bbox(ctx.ring, 40);
    return Promise.all([Promise.all(LCY.map(function (y) { return lcYear(b, y).catch(function () { return null; }); })), C.wayback().catch(function () { return []; })]).then(function (res) {
      var Ls = res[0], wb = res[1], years = [];
      Ls.forEach(function (L, k) {
        if (!L) return; var cnt = {}, n = 0;
        for (var i = 0; i < L.w * L.h; i++) { if (!L.ok[i]) continue; var ll = G.pxLatLon(L, i); if (!G.inPoly(ll[0], ll[1], ctx.ring) && G.dist(ll, ctx.c) > Math.max(10, Math.sqrt(ctx.area) / 2)) continue; cnt[L.v[i]] = (cnt[L.v[i]] || 0) + 1; n++; }
        if (!n) return; var top = Object.keys(cnt).sort(function (a, c) { return cnt[c] - cnt[a]; })[0];
        years.push({ y: LCY[k], cls: +top, share: cnt[top] / n * 100, mix: cnt, n: n });
      });
      if (!years.length) throw new Error(t('لا توجد خرائط غطاء أرضي لهذا الموقع.', 'No land-cover maps cover this place.'));
      var first = years[0], last = years[years.length - 1], wasGreen = [2, 5].indexOf(first.cls) >= 0, nowGreen = [2, 5].indexOf(last.cls) >= 0;
      var score = 90, level = 'ok', summary;
      var nm = function (c) { return LC[c] ? t(LC[c][0], LC[c][1]) : '—'; };
      if (wasGreen && !nowGreen) { score = 55; level = 'warn'; summary = t('غطاء القطعة في ' + first.y + ': ' + nm(first.cls) + '، وفي ' + last.y + ': ' + nm(last.cls) + '. قد تكون أرضًا زراعية جُرّفت: تحقق من صنف الأرض (زراعي أو سكني) في التسجيل العقاري قبل الشراء.', 'The plot was ' + nm(first.cls) + ' in ' + first.y + ' and became ' + nm(last.cls) + ' by ' + last.y + '. It may be bulldozed farmland: check the land class (agricultural or residential) at the registry before buying.'); }
      else if (first.cls === last.cls) summary = t('غطاء القطعة ثابت: ' + nm(last.cls) + ' من ' + first.y + ' إلى ' + last.y + '.', 'The plot cover is stable: ' + nm(last.cls) + ' from ' + first.y + ' to ' + last.y + '.');
      else summary = t('تغيّر غطاء القطعة من ' + nm(first.cls) + ' (' + first.y + ') إلى ' + nm(last.cls) + ' (' + last.y + ').', 'The plot cover changed from ' + nm(first.cls) + ' (' + first.y + ') to ' + nm(last.cls) + ' (' + last.y + ').');
      var rows = years.map(function (Y) { return [String(Y.y), nm(Y.cls) + ' · ' + F(Y.share, 0) + ' %']; });
      if (wb.length) rows.push([t('صور عالية الدقة متاحة', 'High-resolution images available'), F(wb.length) + t(' إصدارًا، ', ' releases, ') + wb[0].date.slice(0, 4) + '–' + wb[wb.length - 1].date.slice(0, 4)]);
      return { id: 'history', level: level, score: score, summary: summary, conf: 'global', src: 'Sentinel-2 10 m land cover (ESA Copernicus data) · World Imagery archive', rows: rows, data: { years: years, wayback: wb } };
    });
  };

  /* ------------------------------------------------------------ 5. urban growth inside the radius */
  C.growth = function (ctx) {
    var R = Math.min(ctx.radiusKm, 10) * 1000, b = G.boxAround(ctx.c, R), ys = [2017, 2019, 2021, 2023];
    return Promise.all(ys.map(function (y) { return lcYear(b, y, 512).catch(function () { return null; }); })).then(function (Ls) {
      var out = [];
      Ls.forEach(function (L, k) { if (!L) return; var n = 0, bu = 0, fa = 0; for (var i = 0; i < L.w * L.h; i++) { if (!L.ok[i]) continue; if (G.dist(G.pxLatLon(L, i), ctx.c) > R) continue; n++; if (L.v[i] === 7) bu++; if (L.v[i] === 5 || L.v[i] === 2) fa++; } if (n) out.push({ y: ys[k], built: bu / n * 100, green: fa / n * 100, km2: bu / n * Math.PI * R * R / 1e6 }); });
      if (out.length < 2) throw new Error(t('لا تكفي خرائط الغطاء الأرضي لحساب النمو هنا.', 'Not enough land-cover maps to measure growth here.'));
      var a = out[0], z = out[out.length - 1], fromZero = a.built < 0.2, g = fromZero ? (z.built >= 0.5 ? 100 : 0) : (z.built - a.built) / a.built * 100;
      var score = g >= 20 ? 90 : g >= 5 ? 75 : 55, level = g >= 5 ? 'ok' : 'info';
      var chg = fromZero ? t(' (مبانٍ جديدة في منطقة كانت شبه خالية منها)', ' (new buildings in an area that had almost none)') : ' (' + (g >= 0 ? '+' : '') + F(g, 0) + ' %)';
      var summary = t('المباني تغطي ' + F(z.built, 1) + ' % من مساحة النطاق في ' + z.y + '، مقابل ' + F(a.built, 1) + ' % في ' + a.y, 'Buildings cover ' + F(z.built, 1) + ' % of the radius in ' + z.y + ', against ' + F(a.built, 1) + ' % in ' + a.y) + chg + '. ' +
        (g >= 20 ? t('منطقة تنمو بسرعة، وهذا يدعم ارتفاع قيمة الأرض.', 'A fast-growing area, which supports rising land value.') : g >= 5 ? t('نمو عمراني معتدل.', 'Moderate urban growth.') : t('نمو عمراني محدود.', 'Limited urban growth.'));
      return { id: 'growth', level: level, score: score, summary: summary, conf: 'global', src: 'Sentinel-2 10 m land cover (ESA Copernicus data)',
        rows: out.map(function (o) { return [String(o.y), t('مبانٍ ', 'buildings ') + F(o.built, 1) + ' % · ' + F(o.km2, 1) + t(' كم²', ' km²') + t(' · زراعة وأشجار ', ' · farmland and trees ') + F(o.green, 0) + ' %']; }),
        data: { series: out, growth: g } };
    });
  };

  /* ------------------------------------------------------------ 6. soil: global model, nearby measured profiles, soil climate */
  C.texture = function (sa, si, cl) {
    var k;
    if (si + 1.5 * cl < 15) k = ['رملية', 'Sand'];
    else if (si + 2 * cl < 30) k = ['رملية مزيجية', 'Loamy sand'];
    else if ((cl >= 7 && cl < 20 && sa > 52) || (cl < 7 && si < 50)) k = ['مزيجية رملية', 'Sandy loam'];
    else if (cl >= 7 && cl < 27 && si >= 28 && si < 50 && sa <= 52) k = ['مزيجية', 'Loam'];
    else if ((si >= 50 && cl >= 12 && cl < 27) || (si >= 50 && si < 80 && cl < 12)) k = ['مزيجية غرينية', 'Silt loam'];
    else if (si >= 80 && cl < 12) k = ['غرينية', 'Silt'];
    else if (cl >= 20 && cl < 35 && si < 28 && sa > 45) k = ['مزيجية طينية رملية', 'Sandy clay loam'];
    else if (cl >= 27 && cl < 40 && sa > 20 && sa <= 45) k = ['مزيجية طينية', 'Clay loam'];
    else if (cl >= 27 && cl < 40 && sa <= 20) k = ['مزيجية طينية غرينية', 'Silty clay loam'];
    else if (cl >= 35 && sa > 45) k = ['طينية رملية', 'Sandy clay'];
    else if (cl >= 40 && si >= 40) k = ['طينية غرينية', 'Silty clay'];
    else k = ['طينية', 'Clay'];
    return t(k[0], k[1]);
  };
  var DEPTHS = ['0-5cm', '5-15cm', '15-30cm', '30-60cm', '60-100cm', '100-200cm'];
  function grids(c) {
    var props = ['clay', 'sand', 'silt', 'phh2o', 'soc', 'cec', 'bdod'];
    var q = 'https://rest.isric.org/soilgrids/v2.0/properties/query?lon=' + c[1].toFixed(5) + '&lat=' + c[0].toFixed(5) + props.map(function (p) { return '&property=' + p; }).join('') + DEPTHS.map(function (d) { return '&depth=' + d; }).join('') + '&value=mean';
    return IA.getJSON(q, { timeout: 120000 }).then(function (j) {
      var R = {}; ((j.properties || {}).layers || []).forEach(function (l) { var df = (l.unit_measure && l.unit_measure.d_factor) || 1; R[l.name] = l.depths.map(function (d) { return d.values.mean == null ? NaN : d.values.mean / df; }); });
      return R;
    });
  }
  /* SoilGrids masks built-up land and water; when the plot cell has no value, use the nearest predicted cell around it */
  function gridsNear(c) {
    var ok = function (R) { return R.clay && R.clay.some(function (v) { return !isNaN(v); }); };
    var tries = [[0, 0], [0, 1500], [90, 1500], [180, 1500], [270, 1500]]; /* at most 5 calls: ISRIC fair use is 5 a minute */
    return tries.reduce(function (p, tr) {
      return p.then(function (got) { if (got) return got; var pt = tr[1] ? G.offset(c, tr[0], tr[1]) : c;
        return grids(pt).then(function (R) { if (ok(R)) { R._d = tr[1]; return R; } return null; }); });
    }, Promise.resolve(null)).then(function (R) { if (!R) throw new Error('masked'); return R; });
  }
  function profiles(c) {
    var v = '(first:1){ valueAvg }', d = 0.6, q = '{ wosisLatestProfiles(first: 40, filter: {latitude: {greaterThan: ' + (c[0] - d) + ', lessThan: ' + (c[0] + d) + '}, longitude: {greaterThan: ' + (c[1] - d) + ', lessThan: ' + (c[1] + d) + '}}) { profileId profileCode year latitude longitude layers(first:12){ upperDepth lowerDepth clayValues' + v + ' sandValues' + v + ' siltValues' + v + ' phaqValues' + v + ' tceqValues' + v + ' elcospValues' + v + ' } } }';
    return IA.getJSON('https://graphql.isric.org/wosis/graphql', { method: 'POST', body: JSON.stringify({ query: q }), headers: { 'content-type': 'application/json' }, timeout: 30000 }).then(function (j) {
      var g = function (a) { return a && a[0] && a[0].valueAvg != null ? +a[0].valueAvg : NaN; };
      return ((j.data && j.data.wosisLatestProfiles) || []).map(function (p) { return { code: p.profileCode, year: p.year, d: G.dist(c, [p.latitude, p.longitude]), layers: (p.layers || []).map(function (l) { return { top: l.upperDepth, bot: l.lowerDepth, clay: g(l.clayValues), sand: g(l.sandValues), ph: g(l.phaqValues), caco3: g(l.tceqValues), ec: g(l.elcospValues) }; }).sort(function (a, b) { return a.top - b.top; }) }; })
        .sort(function (a, b) { return a.d - b.d; }).slice(0, 3);
    }).catch(function () { return []; });
  }
  /* NASA POWER daily data (last five full years) read through our own endpoint; shared by the soil, sun and nuisance checks */
  var PWR = {};
  C.power = function (c) {
    var k = c[0].toFixed(3) + ',' + c[1].toFixed(3);
    if (!PWR[k]) { PWR[k] = IA.getJSON('api/power?lat=' + c[0].toFixed(4) + '&lon=' + c[1].toFixed(4), { timeout: 60000 }).then(function (j) { if (!j || !j.ok || !j.dates) throw new Error(t('بيانات المناخ غير متاحة لهذا الموقع.', 'Climate data is not available here.')); return j; }); PWR[k].catch(function () { delete PWR[k]; }); }
    return PWR[k];
  };
  function soilClimate(c) {
    return C.power(c).then(function (j) {
      var D = j.dates, y = D[D.length - 1].slice(0, 4), mo = [], P = j.p;
      for (var k = 0; k < 12; k++) mo.push({ t0: [], m0: [], m1: [] });
      D.forEach(function (d, i) { if (d.slice(0, 4) !== y) return; var o = mo[+d.slice(4, 6) - 1]; [['t0', 'TS'], ['m0', 'GWETTOP'], ['m1', 'GWETROOT']].forEach(function (q) { var v = (P[q[1]] || [])[i]; if (v != null) o[q[0]].push(v); }); });
      var avg = function (a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : NaN; };
      return { year: y, months: mo.map(function (o) { return { t0: avg(o.t0), t0max: o.t0.length ? Math.max.apply(null, o.t0) : NaN, m0: avg(o.m0), m1: avg(o.m1) }; }) };
    }).catch(function () { return null; });
  }
  C.soil = function (ctx) {
    return Promise.all([gridsNear(ctx.c).catch(function (e) { return { _err: e.message }; }), profiles(ctx.c), soilClimate(ctx.c)]).then(function (res) {
      var S = res[0], P = res[1], K = res[2];
      if (S._err && !P.length && !K) throw new Error(t('خدمات التربة لا تستجيب الآن؛ أعد المحاولة بعد دقيقة.', 'The soil services are not answering; try again in a minute.'));
      var rows = [], score = 80, warn = [];
      var top = function (p) { return S[p] ? (S[p][0] * 5 + S[p][1] * 10 + S[p][2] * 15) / 30 : NaN; };
      var sub = function (p) { return S[p] ? (S[p][3] * 30 + S[p][4] * 40) / 70 : NaN; };
      if (!S._err && S.clay) {
        var cl = top('clay'), sa = top('sand'), si = top('silt'), ph = top('phh2o'), cl2 = sub('clay');
        if (S._d) rows.push([t('موقع التقدير', 'Estimate location'), t('أقرب خلية تربة مقدّرة على بعد ', 'Nearest predicted soil cell ') + m(S._d) + t(' (موقع القطعة مبني أو مغطى في النموذج)', ' away (the plot cell is built-up or masked in the model)'), 'warn']);
        rows.push([t('قوام التربة السطحية (0–30 سم)', 'Topsoil texture (0–30 cm)'), C.texture(sa, si, cl) + ' · ' + t('طين ', 'clay ') + F(cl, 0) + ' % · ' + t('رمل ', 'sand ') + F(sa, 0) + ' % · ' + t('غرين ', 'silt ') + F(si, 0) + ' %']);
        rows.push([t('الطين في العمق 30–100 سم', 'Clay at 30–100 cm'), F(cl2, 0) + ' %', cl2 >= 40 ? 'warn' : null]);
        rows.push([t('الحموضة pH (0–30 سم)', 'pH (0–30 cm)'), F(ph, 1), ph > 8.4 ? 'warn' : null]);
        rows.push([t('الكثافة الظاهرية', 'Bulk density'), F(top('bdod'), 2) + ' g/cm³']);
        rows.push([t('الكربون العضوي', 'Organic carbon'), F(top('soc'), 1) + ' g/kg']);
        if (cl2 >= 40) { score -= 15; warn.push(t('التربة العميقة طينية ثقيلة: قد تنتفخ وتنكمش مع الرطوبة وتصرّف المياه ببطء.', 'The deeper soil is heavy clay: it may swell and shrink with moisture and drains slowly.')); }
        if (ph > 8.4) { score -= 10; warn.push(t('التربة قلوية بشدة (pH أعلى من 8.4)، وقد يدل ذلك على صوديوم مرتفع.', 'The soil is strongly alkaline (pH above 8.4), which can indicate high sodium.')); }
      }
      if (P.length) {
        var p0 = P[0], L0 = p0.layers.filter(function (l) { return !isNaN(l.ec) || !isNaN(l.caco3); })[0];
        rows.push([t('أقرب مقطع تربة مقاس', 'Nearest measured soil profile'), m(p0.d) + (p0.year ? ' · ' + p0.year : '')]);
        if (L0) {
          if (!isNaN(L0.ec)) { rows.push([t('ملوحة المقطع (EC)', 'Profile salinity (EC)'), F(L0.ec, 1) + ' dS/m · ' + L0.top + '–' + L0.bot + t(' سم', ' cm'), L0.ec >= 4 ? 'warn' : 'ok']); if (L0.ec >= 4) { score -= 15; warn.push(t('المقطع المقاس القريب مالح (EC من 4 dS/m فأكثر).', 'The nearby measured profile is saline (EC of 4 dS/m or more).')); } }
          if (!isNaN(L0.caco3)) rows.push([t('الكلس (CaCO₃) في المقطع', 'Lime (CaCO₃) in the profile'), F(L0.caco3 / 10, 0) + ' %']);
        }
      }
      if (K) {
        var mo = K.months, fin = function (key) { return mo.map(function (o) { return o[key]; }).filter(isFinite); }, T0 = fin('t0'), M0 = fin('m0'), M1 = fin('m1'), pk = Math.max.apply(null, mo.map(function (o) { return o.t0max; }).filter(isFinite));
        if (T0.length) rows.push([t('حرارة سطح الأرض', 'Ground surface temperature') + ' ' + K.year, F(Math.min.apply(null, T0), 0) + '–' + F(Math.max.apply(null, T0), 0) + ' °C' + t(' (متوسط شهري)، وأعلى متوسط يومي ', ' (monthly mean), highest daily mean ') + F(pk, 0) + ' °C']);
        if (M0.length) rows.push([t('رطوبة التربة السطحية (نسبة التشبع)', 'Surface soil wetness (fraction of saturation)') + ' ' + K.year, F(Math.min.apply(null, M0) * 100, 0) + '–' + F(Math.max.apply(null, M0) * 100, 0) + ' %']);
        if (M1.length) rows.push([t('رطوبة تربة منطقة الجذور (نسبة التشبع)', 'Root-zone soil wetness (fraction of saturation)'), F(Math.min.apply(null, M1) * 100, 0) + '–' + F(Math.max.apply(null, M1) * 100, 0) + ' %']);
      }
      score = Math.max(30, score);
      var summary = warn.length ? warn.join(' ') : t('لا تظهر في البيانات العالمية مشكلة واضحة في التربة. الجبس والكبريتات لا تُقاس من الفضاء: يلزم تحليل عينة قبل تصميم الأساس.', 'Global data show no clear soil problem. Gypsum and sulphate cannot be measured from space: a sample test is needed before designing the foundation.');
      return { id: 'soil', level: warn.length ? 'warn' : 'info', score: score, summary: summary, conf: P.length && P[0].d < 5000 ? 'local' : 'global', src: 'ISRIC SoilGrids 250 m (CC BY 4.0) · ISRIC WoSIS measured profiles · NASA POWER (MERRA-2)', rows: rows,
        note: t('النماذج العالمية للتربة تقدير على شبكة 250 م، وليست قياسًا لهذه القطعة. للقرار الهندسي اطلب تحليل عينة.', 'Global soil models are estimates on a 250 m grid, not a measurement of this plot. For engineering decisions order a sample test.'),
        data: { grids: S._err ? null : S, profiles: P, climate: K } };
    });
  };

  /* ------------------------------------------------------------ 7. groundwater: wells recorded in the Ifhas Ardhi database */
  C.water = function (ctx) {
    return IA.api('wells.near', { lat: ctx.c[0], lon: ctx.c[1], km: Math.max(5, ctx.radiusKm) }).then(function (wells) {
      wells = (wells || []).map(function (x) { x.d = G.dist(ctx.c, [+x.lat, +x.lon]); return x; }).sort(function (a, b) { return a.d - b.d; });
      if (!wells.length) return { id: 'water', level: 'info', score: null, conf: 'field', src: t('قاعدة آبار افحص أرضي', 'Ifhas Ardhi well records'),
        summary: t('لا توجد قياسات آبار قريبة في قاعدة البيانات بعد. عمق المياه الجوفية هنا يُحدَّد بالجسّ الكهربائي في الموقع.', 'No nearby well measurements are on record yet. The groundwater depth here is found by an electrical resistivity sounding on site.'), rows: [], data: { wells: [] } };
      var lv = wells.filter(function (x) { return x.water_level_m !== '' && !isNaN(+x.water_level_m); }), near = lv[0] || wells[0];
      var lvs = lv.slice(0, 5).map(function (x) { return +x.water_level_m; }), lo = Math.min.apply(null, lvs), hi = Math.max.apply(null, lvs);
      var depthTxt = lv.length ? (lo === hi ? F(lo, 0) : F(lo, 0) + '–' + F(hi, 0)) + t(' م', ' m') : '—';
      var score = lv.length ? (+near.water_level_m <= 40 ? 85 : +near.water_level_m <= 100 ? 65 : 45) : null;
      return { id: 'water', level: C.levelOf(score), score: score, conf: 'local', src: t('قاعدة آبار افحص أرضي', 'Ifhas Ardhi well records'),
        summary: t('أقرب بئر مسجلة على بعد ' + m(near.d) + '. منسوب الماء في أقرب الآبار: ' + depthTxt + ' تحت سطح الأرض.', 'The nearest recorded well is ' + m(near.d) + ' away. Water level in the nearest wells: ' + depthTxt + ' below ground.'),
        rows: wells.slice(0, 6).map(function (x) { return [m(x.d) + (x.date ? ' · ' + String(x.date).slice(0, 10) : ''), t('عمق البئر ', 'well depth ') + (x.depth_m || '—') + t(' م · منسوب الماء ', ' m · water level ') + (x.water_level_m || '—') + t(' م', ' m') + (x.quality ? ' · ' + x.quality : ''), x.verified === true || x.verified === 'TRUE' ? 'ok' : null]; }),
        note: t('الآبار القريبة دليل وليست قياسًا للقطعة نفسها؛ المسح الجيوفيزيائي يحدد العمق في موقعك.', 'Nearby wells are evidence, not a measurement of this plot; a geophysical survey finds the depth at your site.'),
        data: { wells: wells.slice(0, 20) } };
    });
  };
})(window);
