/* افحص أرضي — hazard checks and their map layers: flash-flood paths, river flood depth, earthquakes, surface heat,
   sand encroachment, subsidence (team), and the global groundwater model. Extends window.CHECKS. */
(function (w) {
  'use strict';
  var G = w.GEO, IA = w.IA, C = w.CHECKS, t = function (a, e) { return IA.t(a, e); }, F = function (v, d) { return IA.fmt(v, d); }, m = C.m;

  C.LIST = [
    { id: 'flood', w: 22, ar: 'خطر الغرق والمياه السطحية', en: 'Flood and surface water' },
    { id: 'drainage', w: 14, ar: 'مسارات السيول والأودية', en: 'Flash-flood paths and wadis' },
    { id: 'terrain', w: 10, ar: 'التضاريس وتجمّع المياه', en: 'Terrain and ponding' },
    { id: 'services', w: 15, ar: 'الخدمات ضمن النطاق', en: 'Services within the radius' },
    { id: 'quake', w: 8, ar: 'الزلازل التاريخية', en: 'Historical earthquakes' },
    { id: 'soil', w: 8, ar: 'التربة ومناخها', en: 'Soil and its climate' },
    { id: 'water', w: 5, ar: 'المياه الجوفية والآبار', en: 'Groundwater and wells' },
    { id: 'dunes', w: 5, ar: 'زحف الرمال والتصحر', en: 'Sand encroachment and desertification' },
    { id: 'history', w: 5, ar: 'تاريخ الأرض والغطاء الأرضي', en: 'Land history and cover' },
    { id: 'growth', w: 5, ar: 'نمو العمران حولها', en: 'Urban growth around it' },
    { id: 'heat', w: 3, ar: 'حرارة سطح الأرض', en: 'Land surface heat' },
    { id: 'subsidence', w: 0, ar: 'هبوط الأرض (رادار)', en: 'Ground subsidence (radar)' }
  ];

  /* our own Cloudflare endpoint (worker.js) reads data services that browsers cannot reach directly */
  function own(path) { return IA.getJSON(path, { timeout: 30000 }); }

  /* ------------------------------------------------------------ river flood depth (GloFAS, 100-year return period) added to the flood check */
  /* The GloFAS WMS layer is not queryable, so the map image itself is read: each legend colour is a depth class
     (checked against GetLegendGraphic, Dec 2026). */
  var GF = [[184, 219, 255, 'أقل من 1 م', 'under 1 m', 0.5], [154, 204, 255, '1–3 م', '1–3 m', 2], [103, 153, 255, '3–10 م', '3–10 m', 6], [51, 102, 255, 'أكثر من 10 م', 'over 10 m', 12], [51, 56, 255, 'مسطح مائي دائم', 'permanent water body', 99]];
  function merc(lat, lon) { return [lon * 20037508.34 / 180, Math.log(Math.tan((90 + lat) * Math.PI / 360)) * 6378137]; }
  function glofas(ctx) {
    var b = G.bbox(ctx.ring, 150), p0 = merc(b.s, b.w), p1 = merc(b.n, b.e), N = 64;
    var u = 'https://ows.globalfloods.eu/glofas-ows/ows.py?service=WMS&version=1.3.0&request=GetMap&layers=FloodHazard100y&styles=&crs=EPSG:3857&bbox=' + [p0[0], p0[1], p1[0], p1[1]].join(',') + '&width=' + N + '&height=' + N + '&format=image/png&transparent=true';
    return G.pixels(u).then(function (im) {
      var L = { w: im.width, h: im.height, b: b }, rad = Math.max(30, Math.sqrt(ctx.area) / 2), n = 0, hit = [0, 0, 0, 0, 0];
      for (var i = 0; i < L.w * L.h; i++) {
        var ll = G.pxLatLon(L, i); if (!G.inPoly(ll[0], ll[1], ctx.ring) && G.dist(ll, ctx.c) > rad) continue; n++;
        if (im.data[4 * i + 3] < 128) continue;
        var best = -1, bd = 1e9; for (var k = 0; k < GF.length; k++) { var d = Math.abs(im.data[4 * i] - GF[k][0]) + Math.abs(im.data[4 * i + 1] - GF[k][1]) + Math.abs(im.data[4 * i + 2] - GF[k][2]); if (d < bd) { bd = d; best = k; } }
        if (bd <= 30) hit[best]++;
      }
      var wet = hit.reduce(function (a, v) { return a + v; }, 0), top = -1; for (var c = 3; c >= 0; c--) if (hit[c]) { top = c; break; }
      return { n: n, share: n ? wet / n * 100 : 0, top: top, perm: hit[4] };
    });
  }
  var floodBase = C.flood;
  C.flood = function (ctx) {
    return Promise.all([floodBase(ctx), glofas(ctx).catch(function () { return null; })]).then(function (res) {
      var r = res[0], f = res[1];
      if (f && f.n) {
        if (f.top < 0 && !f.perm) r.rows.push([t('فيضان نهري يتكرر مرة كل 100 سنة', '100-year river flood'), t('القطعة خارج منطقة الغمر', 'The plot is outside the flooded area'), 'ok']);
        else {
          var cl = f.top >= 0 ? GF[f.top] : GF[4], deep = f.top >= 1;
          r.rows.push([t('فيضان نهري يتكرر مرة كل 100 سنة', '100-year river flood'), t('يغمر ' + F(f.share, 0) + ' % من القطعة، والعمق ' + cl[3], 'covers ' + F(f.share, 0) + ' % of the plot, depth ' + cl[4]), deep ? 'bad' : 'warn']);
          /* the model ignores local levees; when satellites never saw water on the plot since 1984 it only warns */
          var seen = r.level !== 'ok';
          if (seen) { r.score = Math.min(r.score, deep ? 20 : 45); r.level = deep ? 'bad' : (r.level === 'bad' ? 'bad' : 'warn'); }
          else { r.score = Math.min(r.score, 65); r.level = 'warn'; }
          r.summary += ' ' + t('وتقع القطعة ضمن منطقة غمر فيضان نهري يتكرر مرة كل 100 سنة (العمق ' + cl[3] + ') بحسب نموذج GloFAS العالمي (دقة 90 م). هذا نموذج عالمي قد لا يمثل أثر السداد والسدود المحلية؛ قارنه بسجل الغرق الفعلي في الصف الأول.', 'The plot lies within the area of a 100-year river flood (depth ' + cl[4] + ') according to the global GloFAS model (90 m). It is a global model that may not reflect local levees and dams; compare it with the actual flood record in the first row.');
        }
        r.src += ' · GloFAS flood hazard 100-yr (Copernicus Emergency Management Service)';
      } else r.rows.push([t('خريطة فيضان الـ 100 سنة', '100-year flood map'), t('اعرضها من طبقات الخريطة', 'Show it from the map layers')]);
      r.data.layers = ['glofas'];
      return r;
    });
  };

  /* ------------------------------------------------------------ flash-flood paths from the 30 m Copernicus DEM (fill, D8 flow, accumulation) */
  function dem(b, ms) {
    var q = function (lo, hi) { return '&assets=data&rescale=' + lo + ',' + hi + '&resampling=bilinear'; };
    return G.layer('cop-dem-glo-30', b, null, q(-100, 3000), 128).then(function (L0) {
      if (!L0) throw new Error(t('نموذج الارتفاع لا يغطي الموقع.', 'The elevation model does not cover this place.'));
      var lo = 1e9, hi = -1e9; for (var i = 0; i < L0.v.length; i++) if (L0.ok[i]) { var z = -100 + L0.v[i] / 255 * 3100; lo = Math.min(lo, z); hi = Math.max(hi, z); }
      lo = Math.floor(lo - 15); hi = Math.ceil(hi + 15);
      return G.layer('cop-dem-glo-30', b, null, q(lo, hi), ms).then(function (L) { var Z = new Float32Array(L.w * L.h); for (var k = 0; k < Z.length; k++) Z[k] = lo + L.v[k] / 255 * (hi - lo); L.z = Z; L.lo = lo; L.hi = hi; return L; });
    });
  }
  function flowAcc(L) {
    var W = L.w, H = L.h, N = W * H, Z = Float32Array.from(L.z), done = new Uint8Array(N), heap = [], i;
    var push = function (k) { heap.push(k); var c = heap.length - 1; while (c > 0) { var p = (c - 1) >> 1; if (Z[heap[p]] <= Z[heap[c]]) break; var tmp = heap[p]; heap[p] = heap[c]; heap[c] = tmp; c = p; } };
    var pop = function () { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var c = 0, n2 = heap.length; for (;;) { var l = 2 * c + 1, r = l + 1, s = c; if (l < n2 && Z[heap[l]] < Z[heap[s]]) s = l; if (r < n2 && Z[heap[r]] < Z[heap[s]]) s = r; if (s === c) break; var tmp = heap[s]; heap[s] = heap[c]; heap[c] = tmp; c = s; } } return top; };
    for (i = 0; i < N; i++) { var x = i % W, y = (i / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { done[i] = 1; push(i); } }
    var DX = [-1, 0, 1, -1, 1, -1, 0, 1], DY = [-1, -1, -1, 0, 0, 1, 1, 1], eps = (L.hi - L.lo) / 255 / 50 + 1e-4;
    while (heap.length) { var c0 = pop(), cx = c0 % W, cy = (c0 / W) | 0; for (var d = 0; d < 8; d++) { var nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; var n = ny * W + nx; if (done[n]) continue; done[n] = 1; if (Z[n] <= Z[c0]) Z[n] = Z[c0] + eps; push(n); } }
    var dir = new Int32Array(N).fill(-1);
    for (i = 0; i < N; i++) { var ix = i % W, iy = (i / W) | 0, best = 0, bi = -1; for (var e = 0; e < 8; e++) { var jx = ix + DX[e], jy = iy + DY[e]; if (jx < 0 || jy < 0 || jx >= W || jy >= H) continue; var j = jy * W + jx, s2 = (Z[i] - Z[j]) / (e === 1 || e === 3 || e === 4 || e === 6 ? 1 : 1.4142); if (s2 > best) { best = s2; bi = j; } } dir[i] = bi; }
    var order = Array.from({ length: N }, function (_, k) { return k; }).sort(function (a, b) { return Z[b] - Z[a]; }), acc = new Float64Array(N).fill(1);
    order.forEach(function (k) { if (dir[k] >= 0) acc[dir[k]] += acc[k]; });
    return acc;
  }
  C._flowAcc = flowAcc; C._dem = dem;
  C.drainage = function (ctx) {
    var half = 6000, b = G.boxAround(ctx.c, half);
    return dem(b, 400).then(function (L) {
      var acc = flowAcc(L), cellM = (2 * half) / L.w, cellA = cellM * cellM / 1e6, i;
      var rad = Math.max(30, Math.sqrt(ctx.area) / 2 + 30), plotMax = 0, nearMain = Infinity;
      for (i = 0; i < acc.length; i++) {
        var ll = G.pxLatLon(L, i), A = acc[i] * cellA;
        if (G.inPoly(ll[0], ll[1], ctx.ring) || G.dist(ll, ctx.c) <= rad) plotMax = Math.max(plotMax, A);
        if (A >= 5) { var d = G.dist(ll, ctx.c); if (d < nearMain) nearMain = d; }
      }
      var cv = document.createElement('canvas'); cv.width = L.w; cv.height = L.h; var g = cv.getContext('2d'), im = g.createImageData(L.w, L.h);
      for (i = 0; i < acc.length; i++) { var a2 = acc[i] * cellA; if (a2 < 0.25) continue; var s = Math.min(1, Math.log10(a2 / 0.25) / 2.5); im.data[4 * i] = 40 * (1 - s); im.data[4 * i + 1] = 140 + 60 * s | 0; im.data[4 * i + 2] = 255; im.data[4 * i + 3] = 150 + 105 * s | 0; }
      g.putImageData(im, 0, 0);
      var relief = L.hi - L.lo - 30, score, level, summary;
      if (plotMax >= 5) { score = 25; level = 'bad'; summary = t('مجرى سيل رئيسي يمر بالقطعة: مساحة الحوض الذي يصرّف مياهه عبرها نحو ' + F(plotMax, 1) + ' كم². أي مطر غزير في الحوض قد يجري فوقها.', 'A main flash-flood channel crosses the plot: it drains a catchment of about ' + F(plotMax, 1) + ' km². Heavy rain anywhere in it can run across the plot.'); }
      else if (plotMax >= 0.5) { score = 55; level = 'warn'; summary = t('مسار تصريف ثانوي يعبر القطعة (حوض نحو ' + F(plotMax, 1) + ' كم²). يلزم تصريف مياه الأمطار ورفع منسوب الأساس.', 'A minor drainage path crosses the plot (catchment about ' + F(plotMax, 1) + ' km²). Storm-water drainage and a raised foundation level are needed.'); }
      else if (nearMain < 200) { score = 70; level = 'warn'; summary = t('لا يعبر القطعة مسار سيل، لكن مجرى رئيسيًا يمر على بعد ' + m(nearMain) + ' منها.', 'No flash-flood path crosses the plot, but a main channel passes ' + m(nearMain) + ' away.'); }
      else { score = 90; level = 'ok'; summary = t('لا يعبر القطعة أي مسار لتصريف السيول.', 'No flash-flood drainage path crosses the plot.'); }
      return { id: 'drainage', level: level, score: score, summary: summary, conf: 'global', src: 'Copernicus DEM GLO-30 (ESA) · ' + t('تحليل مسارات الجريان D8', 'D8 flow-routing analysis'),
        rows: [[t('أكبر حوض يصرّف عبر القطعة', 'Largest catchment draining through the plot'), F(plotMax, 2) + t(' كم²', ' km²'), plotMax >= 5 ? 'bad' : plotMax >= 0.5 ? 'warn' : 'ok'],
               [t('أقرب مجرى رئيسي (حوض 5 كم² فأكثر)', 'Nearest main channel (catchment of 5 km² or more)'), isFinite(nearMain) ? m(nearMain) : t('لا يوجد ضمن 6 كم', 'none within 6 km')],
               [t('فرق الارتفاع في منطقة التحليل', 'Relief across the analysed area'), F(relief, 0) + t(' م', ' m')]],
        note: (relief < 5 ? t('المنطقة شبه مستوية؛ في السهول تحدد القنوات والسواقي والطرق جريان الماء أكثر من التضاريس، فالمسارات هنا تقديرية. ', 'The area is almost flat; on plains, canals and roads steer water more than terrain, so these paths are indicative. ') : '') + t('التحليل يغطي 12 × 12 كم حول القطعة؛ الأحواض الأكبر من ذلك تظهر أصغر من حقيقتها.', 'The analysis covers 12 × 12 km around the plot; catchments larger than that appear smaller than they are.'),
        data: { overlay: { kind: 'image', url: cv.toDataURL('image/png'), b: b, name: ['مسارات السيول', 'Flash-flood paths'] }, plotMax: plotMax, nearMain: nearMain } };
    });
  };

  /* ------------------------------------------------------------ historical earthquakes (USGS catalogue, magnitude 4 and above within 300 km) */
  C.quake = function (ctx) {
    var u = 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=' + ctx.c[0].toFixed(4) + '&longitude=' + ctx.c[1].toFixed(4) + '&maxradiuskm=300&minmagnitude=4&starttime=1900-01-01&orderby=magnitude&limit=5000';
    return IA.getJSON(u, { timeout: 40000 }).then(function (j) {
      var ev = (j.features || []).map(function (f) { var c = f.geometry.coordinates; return { mag: f.properties.mag, d: G.dist(ctx.c, [c[1], c[0]]), lat: c[1], lon: c[0], year: new Date(f.properties.time).getUTCFullYear(), place: f.properties.place, depth: c[2] }; });
      var in100 = ev.filter(function (e) { return e.d <= 100000; }), m5 = in100.filter(function (e) { return e.mag >= 5; }), top = ev[0], top100 = in100[0];
      var near = ev.slice().sort(function (a, b) { return a.d - b.d; })[0];
      var score = 85, level = 'ok', summary;
      if (top100 && top100.mag >= 6) { score = 45; level = 'bad'; summary = t('سُجّل زلزال بقوة ' + F(top100.mag, 1) + ' على بعد ' + m(top100.d) + ' من القطعة (' + top100.year + '). المنطقة نشطة زلزاليًا، ويجب أن يُصمَّم البناء وفق متطلبات الزلازل في كود البناء.', 'A magnitude ' + F(top100.mag, 1) + ' earthquake was recorded ' + m(top100.d) + ' from the plot (' + top100.year + '). The area is seismically active; buildings must follow the seismic provisions of the building code.'); }
      else if (m5.length) { score = 65; level = 'warn'; summary = t('سُجّل ' + F(m5.length) + ' زلزال بقوة 5 فأكثر ضمن 100 كم من القطعة منذ 1900.', F(m5.length) + ' earthquake(s) of magnitude 5 or more were recorded within 100 km of the plot since 1900.'); }
      else summary = ev.length ? t('لم يُسجَّل زلزال بقوة 5 فأكثر ضمن 100 كم من القطعة منذ 1900.', 'No earthquake of magnitude 5 or more was recorded within 100 km of the plot since 1900.') : t('لا توجد زلازل مسجلة بقوة 4 فأكثر ضمن 300 كم منذ 1900.', 'No earthquakes of magnitude 4 or more are recorded within 300 km since 1900.');
      return { id: 'quake', level: level, score: score, summary: summary, conf: 'global', src: 'USGS ComCat · M ≥ 4 · 1900–' + new Date().getFullYear(),
        rows: [[t('زلازل بقوة 4 فأكثر ضمن 300 كم', 'Earthquakes M ≥ 4 within 300 km'), F(ev.length) + (ev.length >= 5000 ? '+' : '')], [t('زلازل بقوة 4 فأكثر ضمن 100 كم', 'Earthquakes M ≥ 4 within 100 km'), F(in100.length)], [t('زلازل بقوة 5 فأكثر ضمن 100 كم', 'Earthquakes M ≥ 5 within 100 km'), F(m5.length), m5.length ? 'warn' : 'ok'],
               [t('أقوى زلزال ضمن 300 كم', 'Strongest within 300 km'), top ? 'M ' + F(top.mag, 1) + ' · ' + m(top.d) + ' · ' + top.year : '—'], [t('أقرب زلزال مسجل', 'Nearest recorded earthquake'), near ? 'M ' + F(near.mag, 1) + ' · ' + m(near.d) + ' · ' + near.year : '—']],
        note: t('السجل التاريخي دليل على نشاط المنطقة، أما معامل التصميم الزلزالي فيؤخذ من خريطة المناطق الزلزالية في كود البناء العراقي ويراجعه الفريق.', 'The historical record shows how active the area is; the seismic design factor itself comes from the seismic zone map of the Iraqi building code, reviewed by the team.'),
        data: { overlay: { kind: 'quakes', events: ev.slice(0, 200), name: ['الزلازل التاريخية', 'Historical earthquakes'] } } };
    });
  };

  /* ------------------------------------------------------------ land surface temperature (Landsat 8/9 thermal band, latest summers) */
  C.heat = function (ctx) {
    var half = Math.min(ctx.radiusKm, 5) * 1000, b = G.boxAround(ctx.c, half), y = new Date().getFullYear();
    return G.search('landsat-c2-l2', b, [(y - 3) + '-06-01T00:00:00Z', (y - 1) + '-08-31T23:59:59Z'], 100).then(function (items) {
      items = items.filter(function (it) { var p = it.properties, mo = +String(p.datetime).slice(5, 7); return (p.platform === 'landsat-8' || p.platform === 'landsat-9') && p['eo:cloud_cover'] < 10 && mo >= 6 && mo <= 8 && it.assets && it.assets.lwir11; })
        .sort(function (a, c) { return a.properties.datetime < c.properties.datetime ? 1 : -1; });
      var it = items[0]; if (!it) throw new Error(t('لا توجد صورة حرارية صيفية صافية فوق الموقع.', 'No clear summer thermal image covers the place.'));
      var q = '&assets=lwir11&nodata=0&rescale=40000,56000&resampling=nearest';
      return G.pixels(G.bboxUrl(b, 'landsat-c2-l2', it.id, q, 300)).then(function (im) {
        var W = im.width, H = im.height, L = { w: W, h: H, b: b }, sp = 0, np = 0, sa = 0, na = 0, mx = -99, toC = function (v) { return (40000 + v / 255 * 16000) * 0.00341802 + 149 - 273.15; };
        var rad = Math.max(60, Math.sqrt(ctx.area) / 2 + 30);
        var nd = Infinity, nc = null;
        for (var i = 0; i < W * H; i++) { if (im.data[4 * i + 3] < 128) continue; var c = toC(im.data[4 * i]), ll = G.pxLatLon(L, i), dc = G.dist(ll, ctx.c); sa += c; na++; if (dc <= half) mx = Math.max(mx, c); if (dc < nd) { nd = dc; nc = c; } if (G.inPoly(ll[0], ll[1], ctx.ring) || dc <= rad) { sp += c; np++; } }
        if (!np && nc != null) { sp = nc; np = 1; }
        if (!np || !na) throw new Error(t('الصورة الحرارية لا تغطي القطعة.', 'The thermal image does not cover the plot.'));
        var tp = sp / np, ta = sa / na, df = tp - ta, date = String(it.properties.datetime).slice(0, 10);
        var level = df > 3 ? 'warn' : 'info', score = df > 3 ? 60 : 85;
        return { id: 'heat', level: level, score: score, conf: 'global', src: 'Landsat 8/9 Collection 2 surface temperature (USGS) · ' + date,
          summary: t('حرارة سطح القطعة في صورة ' + date + ' نحو ' + F(tp, 0) + ' °م، مقابل ' + F(ta, 0) + ' °م متوسطًا للمنطقة حولها', 'Plot surface temperature on ' + date + ' was about ' + F(tp, 0) + ' °C, against ' + F(ta, 0) + ' °C on average around it') + ' (' + (df >= 0 ? '+' : '') + F(df, 1) + ' °). ' + (df > 3 ? t('القطعة أسخن من محيطها بوضوح، غالبًا لأنها جرداء أو مغطاة بإسفلت.', 'The plot is clearly hotter than its surroundings, usually because it is bare or paved.') : t('القطعة ليست أسخن من محيطها.', 'The plot is not hotter than its surroundings.')),
          rows: [[t('حرارة سطح القطعة', 'Plot surface temperature'), F(tp, 1) + ' °C'], [t('متوسط المنطقة حولها', 'Average of the area around it'), F(ta, 1) + ' °C'], [t('أعلى حرارة في النطاق', 'Highest in the radius'), F(mx, 1) + ' °C'], [t('تاريخ الصورة', 'Image date'), date]],
          note: t('حرارة سطح الأرض في لحظة مرور القمر الصناعي (نحو العاشرة صباحًا)، وليست حرارة الهواء.', 'Land surface temperature at the satellite overpass (around 10 a.m.), not air temperature.'),
          data: { overlay: { kind: 'image', url: G.bboxUrl(b, 'landsat-c2-l2', it.id, q + '&colormap_name=inferno', 600), b: b, name: ['حرارة سطح الأرض', 'Land surface heat'], opacity: 0.75 } } };
      });
    });
  };

  /* ------------------------------------------------------------ sand encroachment indicator: bare ground share around the plot, 2017 → 2023 */
  C.dunes = function (ctx) {
    var R = Math.min(Math.max(ctx.radiusKm, 2), 10) * 1000, b = G.boxAround(ctx.c, R), q = '&assets=data&nodata=0&resampling=nearest';
    var yr = function (y) { return G.layer('io-lulc-annual-v02', b, [y + '-01-01T00:00:00Z', y + '-12-31T23:59:59Z'], q, 400).catch(function () { return null; }); };
    return Promise.all([yr(2017), yr(2023)]).then(function (Ls) {
      if (!Ls[0] || !Ls[1]) throw new Error(t('لا تكفي خرائط الغطاء الأرضي هنا.', 'Not enough land-cover maps here.'));
      var share = function (L, rr) { var n = 0, bare = 0, veg = 0; for (var i = 0; i < L.w * L.h; i++) { if (!L.ok[i] || G.dist(G.pxLatLon(L, i), ctx.c) > rr) continue; n++; if (L.v[i] === 8) bare++; if (L.v[i] === 2 || L.v[i] === 5) veg++; } return { bare: n ? bare / n * 100 : 0, veg: n ? veg / n * 100 : 0 }; };
      var a1 = share(Ls[0], 1000), b1 = share(Ls[1], 1000), aR = share(Ls[0], R), bR = share(Ls[1], R), dB = b1.bare - a1.bare;
      var level = 'ok', score = 88, summary;
      if (b1.bare >= 60 && dB >= 5) { level = 'warn'; score = 55; summary = t('الأرض الجرداء حول القطعة (ضمن 1 كم) زادت من ' + F(a1.bare, 0) + ' % إلى ' + F(b1.bare, 0) + ' % بين 2017 و2023: مؤشر على تقدّم التصحر أو الرمال.', 'Bare ground around the plot (within 1 km) rose from ' + F(a1.bare, 0) + ' % to ' + F(b1.bare, 0) + ' % between 2017 and 2023: a sign of advancing desertification or sand.'); }
      else if (b1.bare >= 60) { level = 'info'; score = 75; summary = t('المنطقة حول القطعة جرداء في أغلبها (' + F(b1.bare, 0) + ' %)، دون زيادة واضحة منذ 2017.', 'The area around the plot is mostly bare (' + F(b1.bare, 0) + ' %), with no clear increase since 2017.'); }
      else summary = t('لا يظهر تقدّم للأرض الجرداء حول القطعة بين 2017 و2023.', 'No advance of bare ground appears around the plot between 2017 and 2023.');
      return { id: 'dunes', level: level, score: score, summary: summary, conf: 'global', src: 'Sentinel-2 10 m land cover (ESA Copernicus data) 2017–2023',
        rows: [[t('أرض جرداء ضمن 1 كم', 'Bare ground within 1 km'), F(a1.bare, 0) + ' % → ' + F(b1.bare, 0) + ' %', dB >= 5 ? 'warn' : null], [t('زراعة وأشجار ضمن 1 كم', 'Farmland and trees within 1 km'), F(a1.veg, 0) + ' % → ' + F(b1.veg, 0) + ' %'], [t('أرض جرداء ضمن النطاق', 'Bare ground within the radius'), F(aR.bare, 0) + ' % → ' + F(bR.bare, 0) + ' %']],
        note: t('مؤشر من خرائط الغطاء الأرضي وليس قياسًا لحركة الكثبان؛ حركة الكثبان الفعلية يقيسها الفريق بمقارنة الصور عالية الدقة عبر السنين.', 'An indicator from land-cover maps, not a measurement of dune movement; actual dune movement is measured by the team by comparing high-resolution images over the years.'), data: {} };
    });
  };

  /* ------------------------------------------------------------ subsidence: a team service (Sentinel-1 radar interferometry) */
  C.subsidence = function () {
    return Promise.resolve({ id: 'subsidence', level: 'info', score: null, conf: 'field', src: 'Sentinel-1 InSAR · ASF HyP3',
      summary: t('هبوط الأرض بالمليمترات يُقاس بتداخل صور رادار Sentinel-1 عبر السنين (InSAR). لا توجد خريطة جاهزة لهذا في العراق، فيعالجها فريق افحص أرضي لكل منطقة عند الطلب. يهم هذا الفحص خاصة في الترب الجبسية وقرب الآبار الكثيرة.', 'Millimetre-scale ground subsidence is measured by interferometry of Sentinel-1 radar images over the years (InSAR). No ready map exists for Iraq, so the Ifhas Ardhi team processes each area on request. It matters most on gypsiferous soils and near heavily pumped wells.'),
      rows: [], data: { request: 'insar' } });
  };

  /* ------------------------------------------------------------ groundwater: global water-table model added to the wells check */
  var waterBase = C.water;
  C.water = function (ctx) {
    return Promise.all([waterBase(ctx).catch(function (e) { return { id: 'water', level: 'info', score: null, conf: 'field', src: '', summary: e.message, rows: [], data: { wells: [] } }; }),
      /* the global water-table model is off: its public server no longer answers and its licence is not published (Dec 2026) */
      Promise.resolve(null)]).then(function (res) {
      var r = res[0], g = res[1];
      if (g && g.ok && g.wtd != null) {
        var d = +g.wtd;
        r.rows.unshift([t('عمق منسوب المياه الجوفية (نموذج عالمي)', 'Water-table depth (global model)'), F(d, 1) + t(' م تحت السطح', ' m below ground'), d < 3 ? 'warn' : null]);
        if (!r.data.wells.length) { r.conf = 'global'; r.summary = t('يقدّر النموذج العالمي منسوب المياه الجوفية هنا على عمق نحو ' + F(d, 1) + ' م تحت السطح. ', 'The global model estimates the water table here at about ' + F(d, 1) + ' m below ground. ') + (d < 3 ? t('الماء قريب من السطح: يلزم عزل الأساسات، وتزيد احتمالية الملوحة. ', 'Water is near the surface: foundations need damp-proofing, and salinity is more likely. ') : '') + t('لا توجد آبار مقاسة قريبة في قاعدة البيانات بعد.', 'No measured wells are on record nearby yet.'); }
        r.src = (r.src ? r.src + ' · ' : '') + 'Fan, Li & Miguez-Macho (2013), Science — global water-table depth';
        r.note = t('النموذج العالمي دقته نحو 1 كم، وهو تقدير وليس قياسًا لهذه القطعة؛ آبار المنطقة والزيارة الميدانية أدق منه.', 'The global model has a resolution of about 1 km; it is an estimate, not a measurement of this plot. Local wells and the site visit are more accurate.');
      }
      return r;
    });
  };
})(window);
