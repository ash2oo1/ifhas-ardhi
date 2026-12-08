/* افحص أرضي — the surroundings of the land: air quality year by year, 40 years of greenness and surface water,
   the sun and climate over the plot, nuisance and hazard sources around it (with the prevailing wind), the latest
   Sentinel-2 image with change detection, and extra places from the Overture open map. Extends window.CHECKS. */
(function (w) {
  'use strict';
  var G = w.GEO, IA = w.IA, C = w.CHECKS, PMT = w.PMT, t = function (a, e) { return IA.t(a, e); }, F = function (v, d) { return IA.fmt(v, d); }, m = C.m;

  C.LIST = [
    { id: 'flood', w: 20, ar: 'خطر الغرق والمياه السطحية', en: 'Flood and surface water' },
    { id: 'drainage', w: 13, ar: 'مسارات السيول والأودية', en: 'Flash-flood paths and wadis' },
    { id: 'terrain', w: 9, ar: 'التضاريس وتجمّع المياه', en: 'Terrain and ponding' },
    { id: 'services', w: 14, ar: 'الخدمات ضمن النطاق', en: 'Services within the radius' },
    { id: 'nuisance', w: 9, ar: 'مصادر الإزعاج والخطر حولها', en: 'Nuisance and hazard sources around it' },
    { id: 'quake', w: 7, ar: 'الزلازل التاريخية', en: 'Historical earthquakes' },
    { id: 'soil', w: 7, ar: 'التربة ومناخها', en: 'Soil and its climate' },
    { id: 'water', w: 5, ar: 'المياه الجوفية والآبار', en: 'Groundwater and wells' },
    { id: 'dunes', w: 4, ar: 'زحف الرمال والتصحر', en: 'Sand encroachment and desertification' },
    { id: 'history', w: 3, ar: 'تاريخ الأرض والغطاء الأرضي', en: 'Land history and cover' },
    { id: 'growth', w: 3, ar: 'نمو العمران حولها', en: 'Urban growth around it' },
    { id: 'heat', w: 2, ar: 'حرارة سطح الأرض', en: 'Land surface heat' },
    { id: 'green', w: 0, ar: 'النبات والمياه عبر 40 سنة', en: 'Greenness and water over 40 years' },
    { id: 'sun', w: 0, ar: 'الشمس والمناخ فوق القطعة', en: 'Sun and climate over the plot' },
    { id: 'latest', w: 0, ar: 'أحدث صورة قمر صناعي والتغيّر', en: 'Latest satellite image and change' },
    { id: 'subsidence', w: 0, ar: 'هبوط الأرض (رادار)', en: 'Ground subsidence (radar)' }
  ];

  var DIRS = [['الشمال', 'north'], ['الشمال الشرقي', 'north-east'], ['الشرق', 'east'], ['الجنوب الشرقي', 'south-east'], ['الجنوب', 'south'], ['الجنوب الغربي', 'south-west'], ['الغرب', 'west'], ['الشمال الغربي', 'north-west']];
  function compass(deg) { var d = DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8]; return t(d[0], d[1]); }
  function bearing(a, b) { var r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r), x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r); return (Math.atan2(y, x) / r + 360) % 360; }
  function angDiff(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  function mean(a) { var s = 0, n = 0; a.forEach(function (v) { if (v != null && isFinite(v)) { s += v; n++; } }); return n ? s / n : null; }
  function ymd(d) { return d.toISOString().slice(0, 10); }
  C.compass = compass; C.bearing = bearing;

  /* ------------------------------------------------------------ shared climate (ERA5 reanalysis, last five full years) */
  var CLIM = {};
  C.climate = function (c) {
    var k = c[0].toFixed(3) + ',' + c[1].toFixed(3); if (CLIM[k]) return CLIM[k];
    CLIM[k] = C.power(c).then(function (j) {
      var P = j.p, n = j.dates.length, yrs = n / 365.25, tx = P.T2M_MAX || [], pr = P.PRECTOTCORR || [], sw = P.ALLSKY_SFC_SW_DWN || [], wd = P.WD10M || [], ws = P.WS10M || [];
      var rose = [0, 0, 0, 0, 0, 0, 0, 0], nr = 0, h45 = 0, h50 = 0, tmax = -99, rain = 0;
      for (var i = 0; i < n; i++) {
        if (wd[i] != null) { rose[Math.round(wd[i] / 45) % 8]++; nr++; }
        if (tx[i] != null) { if (tx[i] >= 45) h45++; if (tx[i] >= 50) h50++; if (tx[i] > tmax) tmax = tx[i]; }
        if (pr[i] != null) rain += pr[i];
      }
      var top = rose.indexOf(Math.max.apply(null, rose));
      return { years: j.years, ghi: mean(sw), rain: rain / yrs, h45: h45 / yrs, h50: h50 / yrs, tmax: tmax, rose: rose.map(function (v) { return nr ? v / nr * 100 : 0; }), windFrom: top * 45, windShare: nr ? rose[top] / nr * 100 : 0, wsMean: mean(ws) };
    });
    CLIM[k].catch(function () { delete CLIM[k]; });
    return CLIM[k];
  };

  /* ------------------------------------------------------------ the sun (NOAA/Michalsky-type solar position, accurate to about 0.1°) */
  function sunPos(ms, lat, lon) {
    var r = Math.PI / 180, d = ms / 864e5 + 2440587.5 - 2451545.0;
    var g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d, L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * r, e = (23.439 - 0.00000036 * d) * r;
    var ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    var gmst = (18.697374558 + 24.06570982441908 * d) % 24, H = ((gmst * 15 + lon) * r - ra), la = lat * r;
    var alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
    var az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.sin(la) * Math.cos(H));
    return { alt: alt / r, az: (az / r + 360) % 360 };
  }
  C.sunPos = sunPos;
  function sunDay(y, mo, da, lat, lon, tz) {
    var t0 = Date.UTC(y, mo, da, 0, 0) - tz * 3600e3, pts = [], rise = null, set = null, noon = { alt: -90 };
    for (var k = 0; k <= 288; k++) { var ms = t0 + k * 300e3, p = sunPos(ms, lat, lon); p.h = k / 12; pts.push(p); if (p.alt > -0.833 && rise == null) rise = p; if (p.alt > -0.833) set = p; if (p.alt > noon.alt) noon = p; }
    return { pts: pts, rise: rise, set: set, noon: noon, len: rise && set ? set.h - rise.h : 0 };
  }
  function hm(h) { var hh = Math.floor(h), mm = Math.round((h - hh) * 60); if (mm === 60) { hh++; mm = 0; } return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; }
  function facades(ring, days) {
    var n = ring.length, a2 = 0, i; for (i = 0; i < n; i++) { var p = ring[i], q = ring[(i + 1) % n]; a2 += p[1] * q[0] - q[1] * p[0]; }
    var ccw = a2 > 0, out = [];
    for (i = 0; i < n; i++) {
      var A = ring[i], B = ring[(i + 1) % n], len = G.dist(A, B); if (len < 3) continue;
      var b = bearing(A, B), nrm = (b + (ccw ? -90 : 90) + 360) % 360;
      var hrs = days.map(function (D) { var c = 0; D.pts.forEach(function (p) { if (p.alt > 0 && Math.cos((p.az - nrm) * Math.PI / 180) > 0) c++; }); return c / 12; });
      out.push({ nrm: nrm, len: len, hrs: hrs });
    }
    return out;
  }
  function sunSvg(days, lab) {
    var S = 240, c = S / 2, R = 100, col = ['#E07A3F', '#C27A12', '#2C6E9B'];
    var P = function (p) { var rr = (90 - p.alt) / 90 * R, a = p.az * Math.PI / 180; return [c + rr * Math.sin(a), c - rr * Math.cos(a)]; };
    var s = '<svg viewBox="0 0 ' + S + ' ' + (S + 26) + '" width="100%" style="max-width:320px" xmlns="http://www.w3.org/2000/svg" font-family="Manrope,sans-serif" font-size="10">';
    [0, 30, 60].forEach(function (a) { s += '<circle cx="' + c + '" cy="' + c + '" r="' + ((90 - a) / 90 * R) + '" fill="none" stroke="#9aa8a2" stroke-width="' + (a ? 0.6 : 1.2) + '" stroke-dasharray="' + (a ? '3 3' : '') + '"/>'; });
    s += '<line x1="' + c + '" y1="' + (c - R) + '" x2="' + c + '" y2="' + (c + R) + '" stroke="#c9d3cf" stroke-width=".6"/><line x1="' + (c - R) + '" y1="' + c + '" x2="' + (c + R) + '" y2="' + c + '" stroke="#c9d3cf" stroke-width=".6"/>';
    s += '<text x="' + c + '" y="' + (c - R - 5) + '" text-anchor="middle" font-weight="700">N</text><text x="' + (c + R + 8) + '" y="' + (c + 3) + '" text-anchor="middle">E</text><text x="' + c + '" y="' + (c + R + 13) + '" text-anchor="middle">S</text><text x="' + (c - R - 8) + '" y="' + (c + 3) + '" text-anchor="middle">W</text>';
    days.forEach(function (D, k) {
      var pts = D.pts.filter(function (p) { return p.alt > 0; }); if (!pts.length) return;
      s += '<polyline fill="none" stroke="' + col[k] + '" stroke-width="2" points="' + pts.map(function (p) { var q = P(p); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '"/>';
      pts.forEach(function (p, i) { if (i % 12 === 0) { var q = P(p); s += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="1.8" fill="' + col[k] + '"/>'; } });
    });
    s += lab.map(function (l, k) { return '<rect x="' + (8 + k * 78) + '" y="' + (S + 10) + '" width="10" height="4" fill="' + col[k] + '"/><text x="' + (22 + k * 78) + '" y="' + (S + 15) + '">' + l + '</text>'; }).join('');
    return s + '</svg>';
  }
  C.sun = function (ctx) {
    var c = ctx.c, Y = new Date().getUTCFullYear(), tz = Math.round(c[1] / 15);
    var sm = sunDay(Y, 5, 21, c[0], c[1], tz), eq = sunDay(Y, 2, 20, c[0], c[1], tz), wn = sunDay(Y, 11, 21, c[0], c[1], tz);
    var fac = facades(ctx.ring, [sm, wn]);
    return C.climate(c).catch(function () { return null; }).then(function (K) {
      var rows = [
        [t('طول النهار: 21 حزيران / 21 كانون الأول', 'Day length: 21 June / 21 December'), F(sm.len, 1) + ' / ' + F(wn.len, 1) + t(' ساعة', ' h')],
        [t('شروق وغروب 21 حزيران (UTC' + (tz >= 0 ? '+' : '') + tz + ')', 'Sunrise and sunset, 21 June (UTC' + (tz >= 0 ? '+' : '') + tz + ')'), sm.rise ? hm(sm.rise.h) + ' – ' + hm(sm.set.h) : '—'],
        [t('ارتفاع الشمس ظهرًا: صيفًا / شتاءً', 'Noon sun height: summer / winter'), F(sm.noon.alt, 0) + '° / ' + F(wn.noon.alt, 0) + '°'],
        [t('اتجاه الشروق والغروب صيفًا', 'Sunrise and sunset direction in summer'), sm.rise ? F(sm.rise.az, 0) + '° (' + compass(sm.rise.az) + ') · ' + F(sm.set.az, 0) + '° (' + compass(sm.set.az) + ')' : '—']
      ];
      fac.slice(0, 8).forEach(function (f) { rows.push([t('ضلع بطول ' + F(f.len, 0) + ' م يواجه ' + compass(f.nrm), 'Side of ' + F(f.len, 0) + ' m facing ' + compass(f.nrm)), t('شمس مباشرة: صيفًا ' + F(f.hrs[0], 1) + ' س · شتاءً ' + F(f.hrs[1], 1) + ' س', 'Direct sun: summer ' + F(f.hrs[0], 1) + ' h · winter ' + F(f.hrs[1], 1) + ' h')]); });
      var src = 'Solar position (NOAA-type algorithm)', summary;
      var west = fac.filter(function (f) { return angDiff(f.nrm, 270) <= 45; }).sort(function (a, b) { return b.len - a.len; })[0];
      summary = t('في 21 حزيران يشرق النهار ' + F(sm.len, 1) + ' ساعة وترتفع الشمس ظهرًا إلى ' + F(sm.noon.alt, 0) + '°، وفي 21 كانون الأول ' + F(wn.len, 1) + ' ساعة و' + F(wn.noon.alt, 0) + '°. ', 'On 21 June daylight lasts ' + F(sm.len, 1) + ' h and the noon sun reaches ' + F(sm.noon.alt, 0) + '°; on 21 December ' + F(wn.len, 1) + ' h and ' + F(wn.noon.alt, 0) + '°. ') +
        (west ? t('الضلع المواجه للغرب (' + F(west.len, 0) + ' م) يتلقى شمس العصر صيفًا ' + F(west.hrs[0], 1) + ' ساعة. ', 'The west-facing side (' + F(west.len, 0) + ' m) gets ' + F(west.hrs[0], 1) + ' h of afternoon sun in summer. ') : '');
      if (K) {
        rows.push([t('الإشعاع الشمسي اليومي (متوسط ' + K.years + ')', 'Daily solar radiation (mean ' + K.years + ')'), F(K.ghi, 2) + t(' كيلوواط ساعة/م²', ' kWh/m²')]);
        rows.push([t('الإشعاع الشمسي السنوي', 'Annual solar radiation'), F(K.ghi * 365, 0) + t(' كيلوواط ساعة/م²', ' kWh/m²')]);
        rows.push([t('أيام بحرارة 45 °م فأكثر في السنة', 'Days a year at 45 °C or more'), F(K.h45, 0), K.h45 >= 30 ? 'warn' : null]);
        rows.push([t('أيام بحرارة 50 °م فأكثر في السنة', 'Days a year at 50 °C or more'), F(K.h50, 1), K.h50 >= 1 ? 'warn' : null]);
        rows.push([t('أعلى حرارة هواء في ' + K.years, 'Highest air temperature in ' + K.years), F(K.tmax, 1) + ' °C']);
        rows.push([t('المطر السنوي', 'Annual rainfall'), F(K.rain, 0) + t(' ملم', ' mm')]);
        rows.push([t('الرياح السائدة تهب من', 'The prevailing wind blows from'), compass(K.windFrom) + ' (' + F(K.windShare, 0) + t(' % من الأيام)', ' % of days)')]);
        summary += t('الرياح السائدة تهب من ' + compass(K.windFrom) + '، وتصل حرارة الهواء 45 °م فأكثر نحو ' + F(K.h45, 0) + ' يومًا في السنة.', 'The prevailing wind blows from the ' + compass(K.windFrom) + ', and air temperature reaches 45 °C or more on about ' + F(K.h45, 0) + ' days a year.');
        src += ' · NASA POWER (MERRA-2) ' + K.years;
      }
      return { id: 'sun', level: 'info', score: null, conf: 'global', src: src, summary: summary, rows: rows,
        note: t('ساعات الشمس محسوبة لجدار مبني على حدود القطعة بلا ظل من مبانٍ مجاورة. المخطط: مسار الشمس في السماء (المركز = فوق الرأس، والنقاط كل ساعة).', 'Sun hours are computed for a wall built on the plot boundary, with no shade from neighbouring buildings. The chart is the sun path in the sky (centre = overhead, dots every hour).'),
        data: { svg: sunSvg([sm, eq, wn], ['21 Jun', '20 Mar', '21 Dec']), climate: K } };
    });
  };

  /* ------------------------------------------------------------ air quality year by year (CAMS global) against the WHO 2021 guidelines */
  var WHO = { pm25: [35, 25, 15, 10, 5], pm10: [70, 50, 30, 20, 15], no2: [40, 30, 20, null, 10] };
  function whoClass(v, k) {
    var L = WHO[k]; if (v == null) return ['—', null];
    if (v <= L[4]) return [t('ضمن إرشاد الصحة العالمية', 'Within the WHO guideline'), 'ok'];
    var names = [t('الهدف المرحلي 1', 'Interim target 1'), t('الهدف المرحلي 2', 'Interim target 2'), t('الهدف المرحلي 3', 'Interim target 3'), t('الهدف المرحلي 4', 'Interim target 4')];
    for (var i = 3; i >= 0; i--) if (L[i] != null && v <= L[i]) return [t('أعلى من الإرشاد، ضمن ', 'Above the guideline, within ') + names[i], i >= 2 ? 'warn' : 'bad'];
    return [t('أعلى من كل الأهداف المرحلية', 'Above every interim target'), 'bad'];
  }
  C.air = function (ctx) {
    var c = ctx.c, now = new Date(), Y = now.getUTCFullYear(), end = new Date(now.getTime() - 2 * 864e5), start = new Date(end.getTime() - 364 * 864e5);
    var wins = [];
    for (var y = 2023; y <= Y - 1; y++) wins.push([String(y), y + '-01-01', y + '-12-31']);
    wins.push([t('آخر 12 شهرًا', 'Last 12 months'), ymd(start), ymd(end)]);
    var q = function (s, e) { return IA.getJSON('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + c[0].toFixed(3) + '&longitude=' + c[1].toFixed(3) + '&hourly=pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,dust&domains=cams_global&timezone=GMT&start_date=' + s + '&end_date=' + e, { timeout: 40000 }); };
    return Promise.all(wins.map(function (wn) { return q(wn[1], wn[2]).catch(function () { return null; }); })).then(function (J) {
      var Ys = [];
      J.forEach(function (j, k) {
        var H = j && j.hourly; if (!H || !H.time) return;
        var pm = H.pm2_5 || [], ok = pm.filter(function (v) { return v != null; }).length; if (ok < pm.length * 0.5) return;
        var days = {}, d24 = 0; H.time.forEach(function (tm, i) { var dd = tm.slice(0, 10); if (pm[i] == null) return; (days[dd] = days[dd] || []).push(pm[i]); });
        Object.keys(days).forEach(function (dd) { if (mean(days[dd]) > 15) d24++; });
        Ys.push({ lab: wins[k][0], pm25: mean(pm), pm10: mean(H.pm10 || []), no2: mean(H.nitrogen_dioxide || []), so2: mean(H.sulphur_dioxide || []), dust: mean(H.dust || []), d24: d24, nd: Object.keys(days).length });
      });
      if (!Ys.length) throw new Error(t('بيانات جودة الهواء غير متاحة الآن لهذا الموقع.', 'Air-quality data is not available for this place right now.'));
      var last = Ys[Ys.length - 1], full = Ys.filter(function (x) { return /^\d{4}$/.test(x.lab); }), first = full[0], lastFull = full[full.length - 1];
      var v = last.pm25, score = v <= 10 ? 90 : v <= 15 ? 78 : v <= 25 ? 62 : v <= 35 ? 48 : v <= 50 ? 35 : 25, level = C.levelOf(score);
      var trend = '', ch = null;
      if (first && lastFull && first !== lastFull) { ch = (lastFull.pm25 - first.pm25) / first.pm25 * 100; trend = ch <= -5 ? t('يتحسّن', 'improving') : ch >= 5 ? t('يسوء', 'getting worse') : t('مستقر تقريبًا', 'roughly stable'); }
      var cls = whoClass(last.pm25, 'pm25'), dustShare = last.pm10 ? last.dust / last.pm10 * 100 : null;
      var summary = t('متوسط الجسيمات الدقيقة PM2.5 في آخر 12 شهرًا ' + F(v, 0) + ' ميكروغرام/م³ (إرشاد منظمة الصحة العالمية السنوي 5). ', 'Fine particles PM2.5 averaged ' + F(v, 0) + ' µg/m³ over the last 12 months (WHO annual guideline: 5). ') +
        (trend ? t('الاتجاه منذ ' + first.lab + ': ' + trend + ' (' + (ch >= 0 ? '+' : '') + F(ch, 0) + ' %). ', 'Trend since ' + first.lab + ': ' + trend + ' (' + (ch >= 0 ? '+' : '') + F(ch, 0) + ' %). ') : '') +
        (dustShare != null ? t('الغبار نحو ' + F(Math.min(dustShare, 100), 0) + ' % من الجسيمات العالقة PM10.', 'Dust makes up about ' + F(Math.min(dustShare, 100), 0) + ' % of PM10.') : '');
      var rows = Ys.map(function (x) { return [t('PM2.5 / PM10 — ', 'PM2.5 / PM10 — ') + x.lab, F(x.pm25, 0) + ' / ' + F(x.pm10, 0) + ' µg/m³']; });
      rows.push([t('تصنيف PM2.5 لآخر 12 شهرًا', 'PM2.5 class, last 12 months'), cls[0], cls[1]]);
      var cn = whoClass(last.no2, 'no2'); rows.push([t('ثاني أكسيد النيتروجين NO₂ (عوادم ومولدات ومعامل)', 'Nitrogen dioxide NO₂ (traffic, generators, industry)'), F(last.no2, 1) + ' µg/m³ · ' + cn[0], cn[1]]);
      rows.push([t('ثاني أكسيد الكبريت SO₂ (حرق نفط ووقود ثقيل)', 'Sulphur dioxide SO₂ (oil and heavy-fuel burning)'), F(last.so2, 1) + ' µg/m³']);
      rows.push([t('أيام تجاوز فيها PM2.5 حد الـ 24 ساعة (15)', 'Days above the 24-hour PM2.5 guideline (15)'), F(last.d24) + t(' من ', ' of ') + F(last.nd)]);
      return { id: 'air', level: level, score: score, summary: summary, conf: 'global', src: 'CAMS global atmospheric composition (ECMWF Copernicus) · WHO Air Quality Guidelines 2021', rows: rows,
        note: t('خلية النموذج نحو 45 كم: تمثل هواء المنطقة العام، لا مصدرًا قريبًا بعينه. المصادر القريبة (معامل، مولدات، مكبات) تظهر في فحص «مصادر الإزعاج والخطر». تبدأ السجلات من آب 2022.', 'The model cell is about 45 km: it represents the general air of the area, not a specific nearby source. Nearby sources (factories, generators, landfills) are in the «Nuisance and hazard sources» check. Records start in August 2022.'),
        data: { years: Ys } };
    });
  };

  /* ------------------------------------------------------------ 40 years of greenness (NDVI) and surface water (MNDWI) from Landsat */
  var R0 = 0.0000275;
  var NDVI = R0 + '*(nir08-red)/(' + R0 + '*(nir08+red)-0.4)', MNDWI = R0 + '*(green-swir16)/(' + R0 + '*(green+swir16)-0.4)';
  function pickLandsat(b, y) {
    var c = [(b.s + b.n) / 2, (b.w + b.e) / 2];
    var cover = function (it) { var g = it.geometry; if (!g || g.type !== 'Polygon') return true; return G.inPoly(c[0], c[1], g.coordinates[0].map(function (p) { return [p[1], p[0]]; })); };
    var pref = function (it) { var p = it.properties.platform || ''; return y < 2012 ? (p === 'landsat-5' || p === 'landsat-4' ? 0 : 1) : (p === 'landsat-7' ? 1 : 0); };
    var good = function (items, maxc) { return items.filter(function (it) { var cc = it.properties['eo:cloud_cover']; return cover(it) && (cc == null || cc <= maxc); }).sort(function (a, z) { return pref(a) - pref(z) || (a.properties['eo:cloud_cover'] || 0) - (z.properties['eo:cloud_cover'] || 0); }).slice(0, 3); };
    /* up to three clear images per year: the per-pixel median drops a dust-storm or hazy day */
    return G.search('landsat-c2-l2', b, [y + '-02-15T00:00:00Z', y + '-05-31T23:59:59Z'], 100).then(function (items) {
      var it = good(items, 20); if (it.length) return it;
      return G.search('landsat-c2-l2', b, [y + '-01-01T00:00:00Z', y + '-12-31T23:59:59Z'], 200).then(function (all) { return good(all, 10); });
    });
  }
  function med(a) { a.sort(function (x, z) { return x - z; }); var n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; }
  function lineSvg(rows, keys, cols, labs) {
    var W = 300, H = 120, P = 26, xs = rows.map(function (r) { return r.y; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), mx = 0;
    rows.forEach(function (r) { keys.forEach(function (k) { if (r[k] != null) mx = Math.max(mx, r[k]); }); }); mx = Math.max(10, Math.ceil(mx / 10) * 10);
    var X = function (v) { return P + (x1 === x0 ? 0 : (v - x0) / (x1 - x0)) * (W - P - 8); }, Yv = function (v) { return H - 18 - v / mx * (H - 30); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + (H + 14) + '" width="100%" style="max-width:420px" xmlns="http://www.w3.org/2000/svg" font-family="Manrope,sans-serif" font-size="9">';
    s += '<line x1="' + P + '" y1="' + Yv(0) + '" x2="' + (W - 8) + '" y2="' + Yv(0) + '" stroke="#9aa8a2"/><text x="' + (P - 4) + '" y="' + (Yv(mx) + 3) + '" text-anchor="end">' + mx + '%</text><text x="' + (P - 4) + '" y="' + (Yv(0) + 3) + '" text-anchor="end">0</text>';
    rows.forEach(function (r) { s += '<text x="' + X(r.y).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="middle">' + r.y + '</text>'; });
    keys.forEach(function (k, j) { var pts = rows.filter(function (r) { return r[k] != null; }); if (!pts.length) return; s += '<polyline fill="none" stroke="' + cols[j] + '" stroke-width="2" points="' + pts.map(function (r) { return X(r.y).toFixed(1) + ',' + Yv(r[k]).toFixed(1); }).join(' ') + '"/>' + pts.map(function (r) { return '<circle cx="' + X(r.y).toFixed(1) + '" cy="' + Yv(r[k]).toFixed(1) + '" r="2.2" fill="' + cols[j] + '"/>'; }).join(''); s += '<rect x="' + (P + j * 110) + '" y="' + (H + 4) + '" width="10" height="4" fill="' + cols[j] + '"/><text x="' + (P + 14 + j * 110) + '" y="' + (H + 9) + '">' + labs[j] + '</text>'; });
    return s + '</svg>';
  }
  C.green = function (ctx) {
    var now = new Date(), Yl = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    var YS = [1987, 1992, 1997, 2002, 2007, 2012, 2017, 2022]; if (Yl > 2022) YS.push(Yl);
    var b = G.boxAround(ctx.c, 1200), rad = Math.max(30, Math.sqrt(ctx.area) / 2 + 15);
    var q = '&expression=' + encodeURIComponent(NDVI + ';' + MNDWI + ';nir08*0+1') + '&asset_as_band=true&nodata=0&rescale=-1,1&resampling=nearest';
    var one = function (y) {
      return pickLandsat(b, y).then(function (its) {
        if (!its || !its.length) return null;
        return Promise.all(its.map(function (it) { return G.pixels(G.bboxUrl(b, 'landsat-c2-l2', it.id, q, 128)).catch(function () { return null; }); })).then(function (ims) {
          var ok = [], used = [];
          ims.forEach(function (im, k) { if (im && (!ok.length || (im.width === ok[0].width && im.height === ok[0].height))) { ok.push(im); used.push(its[k]); } });
          if (!ok.length) return null;
          var W = ok[0].width, H = ok[0].height, L = { w: W, h: H, b: b }, n = 0, gr = 0, wa = 0, np = 0, nv = 0, wp = 0;
          for (var i = 0; i < W * H; i++) {
            var nds = [], mws = [];
            ok.forEach(function (im) { if (im.data[4 * i + 3] >= 128) { nds.push(im.data[4 * i] / 255 * 2 - 1); mws.push(im.data[4 * i + 1] / 255 * 2 - 1); } });
            if (!nds.length) continue;
            var nd = med(nds), mw = med(mws), ll = G.pxLatLon(L, i), d = G.dist(ll, ctx.c);
            if (d <= 1000) { n++; if (nd >= 0.3) gr++; if (mw > 0) wa++; }
            if (G.inPoly(ll[0], ll[1], ctx.ring) || d <= rad) { np++; nv += nd; if (mw > 0) wp++; }
          }
          if (!n) return null;
          var it = used[0];
          return { y: y, date: used.map(function (u) { return String(u.properties.datetime).slice(5, 10); }).join(' / '), sat: String(it.properties.platform || '').replace('landsat-', 'Landsat '), n: used.length, green: gr / n * 100, water: wa / n * 100, ndvi: np ? nv / np : null, wetPlot: np ? wp / np * 100 : 0, id: it.id };
        });
      }).catch(function () { return null; });
    };
    return Promise.all(YS.map(one)).then(function (R) {
      R = R.filter(Boolean); if (R.length < 2) throw new Error(t('لا تكفي صور لاندسات الصافية لهذا الموقع.', 'Not enough clear Landsat images for this place.'));
      var a = R[0], z = R[R.length - 1], wet = R.filter(function (r) { return r.wetPlot >= 30; });
      var level = wet.length ? 'warn' : 'info';
      var summary = t('ضمن 1 كم حول القطعة: الغطاء النباتي ' + F(a.green, 0) + ' % في ' + a.y + ' و' + F(z.green, 0) + ' % في ' + z.y + '، والمياه السطحية ' + F(a.water, 1) + ' % ثم ' + F(z.water, 1) + ' %. ', 'Within 1 km of the plot: vegetation ' + F(a.green, 0) + ' % in ' + a.y + ' and ' + F(z.green, 0) + ' % in ' + z.y + '; surface water ' + F(a.water, 1) + ' % then ' + F(z.water, 1) + ' %. ') +
        (wet.length ? t('ظهر الماء على سطح القطعة في صور ' + wet.map(function (r) { return r.y; }).join('، ') + '.', 'Water showed on the plot surface in the images of ' + wet.map(function (r) { return r.y; }).join(', ') + '.') : t('لم يظهر ماء على سطح القطعة في أي من هذه الصور.', 'No water showed on the plot surface in any of these images.'));
      var rows = R.map(function (r) { return [r.y + ' · ' + r.sat + ' · ' + r.date, t('نبات ', 'green ') + F(r.green, 0) + ' % · ' + t('ماء ', 'water ') + F(r.water, 1) + ' % · NDVI ' + (r.ndvi == null ? '—' : F(r.ndvi, 2)), r.wetPlot >= 30 ? 'warn' : null]; });
      var bb = G.boxAround(ctx.c, Math.min(Math.max(ctx.radiusKm, 1), 3) * 1000);
      return { id: 'green', level: level, score: null, conf: 'global', summary: summary, rows: rows, src: 'Landsat 5/7/8/9 Collection 2 surface reflectance (USGS) · NDVI, MNDWI',
        note: t('حتى ثلاث صور ربيعية صافية لكل سنة (شباط–أيار) حين يكون النبات في أوجه، وتُؤخذ القيمة الوسطى لكل بكسل فيُستبعد أثر يوم غبار أو ضباب. النبات = NDVI ≥ 0.3، والماء = MNDWI > 0. دقة لاندسات 30 م.', 'Up to three clear spring images per year (February–May), when vegetation peaks; the per-pixel median removes a dusty or hazy day. Vegetation = NDVI ≥ 0.3, water = MNDWI > 0. Landsat resolution is 30 m.'),
        data: { svg: lineSvg(R, ['green', 'water'], ['#1F8A64', '#2C6E9B'], [t('نبات %', 'green %'), t('ماء %', 'water %')]), years: R,
          overlay: { kind: 'image', url: G.bboxUrl(bb, 'landsat-c2-l2', z.id, '&expression=' + encodeURIComponent(NDVI) + '&asset_as_band=true&nodata=0&rescale=-0.1,0.7&colormap_name=rdylgn', 700), b: bb, name: ['النبات ' + z.y, 'Vegetation ' + z.y], opacity: 0.8 } } };
    });
  };

  /* ------------------------------------------------------------ latest Sentinel-2 image (about every 5 days) and change inside the plot */
  function s2Off(it) { var pb = String(it.properties['s2:processing_baseline'] || '0'); return parseFloat(pb) >= 4 ? 1000 : 0; }
  function s2Stats(ctx, it) {
    var b = G.bbox(ctx.ring, 40), o = s2Off(it);
    var ex = '(B08-B04)/(B08+B04-' + 2 * o + ');(B02+B03+B04-' + 3 * o + ')/30000;SCL/11';
    return G.pixels(G.bboxUrl(b, 'sentinel-2-l2a', it.id, '&expression=' + encodeURIComponent(ex) + '&asset_as_band=true&nodata=0&rescale=-1,1&resampling=nearest', 256)).then(function (im) {
      var L = { w: im.width, h: im.height, b: b }, px = [];
      for (var i = 0; i < L.w * L.h; i++) {
        if (im.data[4 * i + 3] < 128) { px.push(null); continue; } var ll = G.pxLatLon(L, i); if (!G.inPoly(ll[0], ll[1], ctx.ring) && G.dist(ll, ctx.c) > Math.max(10, Math.sqrt(ctx.area) / 2)) { px.push(null); continue; }
        var scl = Math.round((im.data[4 * i + 2] / 255 * 2 - 1) * 11); if ([3, 8, 9, 10].indexOf(scl) >= 0) { px.push(null); continue; }
        px.push({ i: i, nd: im.data[4 * i] / 255 * 2 - 1, br: im.data[4 * i + 1] / 255 * 2 - 1 });
      }
      return px;
    });
  }
  C.latest = function (ctx) {
    var b = G.bbox(ctx.ring, 200), now = Date.now();
    var clear = function (items) { return items.filter(function (it) { return (it.properties['eo:cloud_cover'] || 0) <= 20; }).sort(function (a, z) { return a.properties.datetime < z.properties.datetime ? 1 : -1; }); };
    return G.search('sentinel-2-l2a', b, [ymd(new Date(now - 120 * 864e5)) + 'T00:00:00Z', ymd(new Date(now)) + 'T23:59:59Z'], 100).then(function (items) {
      var A = clear(items)[0]; if (!A) throw new Error(t('لا توجد صورة Sentinel-2 صافية خلال آخر 4 أشهر.', 'No clear Sentinel-2 image in the last 4 months.'));
      var ta = Date.parse(A.properties.datetime);
      return G.search('sentinel-2-l2a', b, [ymd(new Date(ta - 395 * 864e5)) + 'T00:00:00Z', ymd(new Date(ta - 335 * 864e5)) + 'T23:59:59Z'], 100).then(function (prev) {
        var B = clear(prev).sort(function (a, z) { return (a.properties['eo:cloud_cover'] || 0) - (z.properties['eo:cloud_cover'] || 0); })[0];
        return Promise.all([s2Stats(ctx, A), B ? s2Stats(ctx, B) : Promise.resolve(null)]).then(function (S) {
          var a = S[0], p = S[1], da = String(A.properties.datetime).slice(0, 10), db = B ? String(B.properties.datetime).slice(0, 10) : null;
          var va = a.filter(Boolean), nd = mean(va.map(function (x) { return x.nd; })), br = mean(va.map(function (x) { return x.br; }));
          var rows = [[t('تاريخ أحدث صورة صافية', 'Date of the latest clear image'), da + ' · ' + String(A.properties.platform || 'Sentinel-2').replace('sentinel-', 'Sentinel-').toUpperCase().replace('SENTINEL', 'Sentinel')], [t('مؤشر النبات داخل القطعة (NDVI)', 'Vegetation index inside the plot (NDVI)'), nd == null ? '—' : F(nd, 2)], [t('سطوع السطح (انعكاسية)', 'Surface brightness (reflectance)'), br == null ? '—' : F(br, 2)]];
          var level = 'info', summary, share = null;
          if (p && va.length) {
            var both = 0, chg = 0; for (var k = 0; k < Math.min(a.length, p.length); k++) { if (!a[k] || !p[k]) continue; both++; if (Math.abs(a[k].nd - p[k].nd) > 0.15 || Math.abs(a[k].br - p[k].br) > 0.06) chg++; }
            share = both ? chg / both * 100 : null;
            rows.push([t('صورة المقارنة (نفس الموسم قبل سنة)', 'Comparison image (same season a year earlier)'), db]);
            rows.push([t('نسبة القطعة التي تغيّر سطحها', 'Share of the plot whose surface changed'), share == null ? '—' : F(share, 0) + ' %', share != null && share >= 25 ? 'warn' : 'ok']);
            if (share != null && share >= 25) { level = 'warn'; summary = t('تغيّر سطح ' + F(share, 0) + ' % من القطعة بين ' + db + ' و' + da + ': قد يكون بناءً أو حفرًا أو تسوية أو زراعة. قارن الصورتين وتحقق ميدانيًا.', F(share, 0) + ' % of the plot surface changed between ' + db + ' and ' + da + ': it may be building, digging, levelling or farming. Compare the two images and check on site.'); }
            else summary = t('لا تغيّر ملحوظ في سطح القطعة بين ' + db + ' و' + da + '.', 'No notable change in the plot surface between ' + db + ' and ' + da + '.');
          } else summary = t('أحدث صورة صافية للقطعة بتاريخ ' + da + '. لا توجد صورة صافية من الموسم نفسه قبل سنة للمقارنة.', 'The latest clear image of the plot is from ' + da + '. No clear image from the same season a year earlier is available to compare.');
          if (va.length < 3) rows.push([t('ملاحظة', 'Note'), t('القطعة صغيرة: ' + va.length + ' بكسل فقط بدقة 10 م', 'Small plot: only ' + va.length + ' pixels at 10 m')]);
          var vb = G.boxAround(ctx.c, Math.max(600, Math.sqrt(ctx.area) * 3)), vq = '&assets=visual&asset_bidx=' + encodeURIComponent('visual|1,2,3') + '&nodata=0';
          return { id: 'latest', level: level, score: null, conf: 'global', summary: summary, rows: rows, src: 'Contains modified Copernicus Sentinel data ' + da.slice(0, 4) + ' · Sentinel-2 L2A · ' + da,
            note: t('Sentinel-2 يصوّر كل موقع كل 5 أيام تقريبًا بدقة 10 م؛ يتحدث هذا الفحص كلما شغّلته. فعّل «المراقبة» ليتحقق النظام يوميًا من الصور الجديدة لهذه القطعة.', 'Sentinel-2 images every place about every 5 days at 10 m; this check updates each time you run it. Turn on «monitoring» so the system checks daily for new images of this plot.'),
            data: { date: da, prev: db, share: share, overlay: { kind: 'image', url: G.bboxUrl(vb, 'sentinel-2-l2a', A.id, vq, 900), b: vb, name: ['Sentinel-2 ' + da, 'Sentinel-2 ' + da] },
              overlay2: B ? { kind: 'image', url: G.bboxUrl(vb, 'sentinel-2-l2a', B.id, vq, 900), b: vb, name: ['Sentinel-2 ' + db, 'Sentinel-2 ' + db] } : null, monitor: true } };
        });
      });
    });
  };

  /* ------------------------------------------------------------ nuisance and hazard sources around the plot, and which lie upwind */
  var NZ = {
    oil: ['منشأة نفطية / مصفى / شعلة غاز', 'Oil facility / refinery / gas flare', 'انبعاثات وروائح وخطر حريق', 'Emissions, odours and fire risk', 1000, 3000, 1, '#7A2E1F'],
    industrial: ['منطقة صناعية / معمل', 'Industrial area / factory', 'ضوضاء ونقل ثقيل وانبعاثات بحسب النشاط', 'Noise, heavy traffic and emissions depending on the activity', 300, 1000, 1, '#8A5A2B'],
    chimney: ['مدخنة معمل', 'Factory chimney', 'دخان وانبعاثات', 'Smoke and emissions', 500, 2000, 1, '#5E4B3C'],
    plant: ['محطة توليد كهرباء', 'Power station', 'انبعاثات وضوضاء', 'Emissions and noise', 500, 2000, 1, '#6A4C93'],
    substation: ['محطة تحويل كهرباء', 'Electrical substation', 'طنين وقيود بناء حولها', 'Hum and building restrictions around it', 50, 200, 0, '#6A4C93'],
    line: ['خط نقل كهرباء (ضغط عالٍ)', 'Power transmission line', 'مسافة أمان وقيود بناء تحت الخط', 'Safety clearance; building restricted under the line', 30, 100, 0, '#6A4C93'],
    pipeline: ['أنبوب نفط أو غاز أو ماء', 'Oil, gas or water pipeline', 'حرم أنبوب يُمنع البناء فيه وخطر تسرّب', 'A protected corridor where building is barred; leak risk', 50, 200, 0, '#7A2E1F'],
    landfill: ['مكب نفايات', 'Landfill / waste site', 'روائح وحشرات وخطر على المياه الجوفية', 'Odours, pests and risk to groundwater', 1000, 3000, 1, '#5B6B2F'],
    sewage: ['محطة معالجة مياه ثقيلة', 'Sewage treatment plant', 'روائح', 'Odours', 300, 1000, 1, '#5B6B2F'],
    quarry: ['مقلع / كسارة', 'Quarry / crusher', 'غبار وتفجيرات ونقل ثقيل', 'Dust, blasting and heavy traffic', 500, 1500, 1, '#8C7A5B'],
    fuel: ['محطة وقود', 'Fuel station', 'خطر حريق وأبخرة', 'Fire risk and fumes', 50, 150, 0, '#6A7570'],
    airport: ['مطار', 'Airport', 'ضوضاء الطائرات وقيود ارتفاع البناء', 'Aircraft noise and building-height limits', 2000, 5000, 0, '#3E4B45'],
    airstrip: ['مهبط طائرات صغير', 'Small airstrip / helipad', 'ضوضاء متقطعة وقيود ارتفاع قربه', 'Intermittent noise and height limits near it', 300, 1000, 0, '#3E4B45'],
    military: ['منطقة عسكرية', 'Military area', 'قيود دخول وبناء', 'Access and building restrictions', 300, 1000, 0, '#3E4B45'],
    rail: ['سكة حديد', 'Railway', 'ضوضاء واهتزاز', 'Noise and vibration', 50, 200, 0, '#3E4B45'],
    cemetery: ['مقبرة', 'Cemetery', 'قد تؤثر في رغبة المشترين وقيمة الأرض', 'May affect buyer appeal and land value', 0, 200, 0, '#6A7570'],
    heritage: ['موقع أثري أو تراثي', 'Archaeological or heritage site', 'البناء قربه يحتاج موافقة الهيئة العامة للآثار والتراث', 'Building near it needs approval from the antiquities and heritage authority', 0, 500, 0, '#A0522D']
  };
  C.NZ = NZ;
  function nzKind(tg) {
    if (/^(refinery|oil|petroleum|gas)$/.test(tg.industrial || '') || tg.man_made === 'petroleum_well' || tg.man_made === 'flare' || tg.flare) return 'oil';
    if (tg.man_made === 'chimney') return 'chimney';
    if (tg.power === 'plant') return 'plant'; if (tg.power === 'substation') return 'substation'; if (tg.power === 'line') return 'line';
    if (tg.man_made === 'pipeline') return 'pipeline';
    if (tg.landuse === 'landfill' || tg.amenity === 'waste_transfer_station') return 'landfill';
    if (tg.man_made === 'wastewater_plant') return 'sewage';
    if (tg.landuse === 'quarry') return 'quarry';
    if (tg.amenity === 'fuel') return 'fuel';
    if (tg.aeroway === 'aerodrome') return tg.iata || /international|public|regional/.test(tg['aerodrome:type'] || tg.aerodrome || '') ? 'airport' : 'airstrip';
    if (tg.landuse === 'military' || tg.military) return 'military';
    if (tg.railway === 'rail') return 'rail';
    if (tg.landuse === 'cemetery' || tg.amenity === 'grave_yard') return 'cemetery';
    if (tg.historic) return 'heritage';
    if (tg.landuse === 'industrial' || tg.man_made === 'works' || tg.industrial) return 'industrial';
    return null;
  }
  function geomDist(c, e) {
    var segs = [];
    var addLine = function (g) { if (g && g.length) { segs.push(g.map(function (p) { return [p.lat, p.lon]; })); } };
    if (e.type === 'node') return { d: G.dist(c, [e.lat, e.lon]), p: [e.lat, e.lon], inside: false };
    if (e.geometry) addLine(e.geometry);
    (e.members || []).forEach(function (mb) { if (mb.geometry) addLine(mb.geometry); });
    var best = Infinity, bp = null, inside = false;
    segs.forEach(function (S) {
      for (var i = 1; i < S.length; i++) { var d = G.segDist(c, S[i - 1], S[i]); if (d < best) { best = d; bp = S[i]; } }
      if (S.length === 1) { var d1 = G.dist(c, S[0]); if (d1 < best) { best = d1; bp = S[0]; } }
      if (S.length > 3 && S[0][0] === S[S.length - 1][0] && S[0][1] === S[S.length - 1][1] && G.inPoly(c[0], c[1], S)) inside = true;
    });
    return { d: inside ? 0 : best, p: bp, inside: inside };
  }
  C.nuisance = function (ctx) {
    var R = Math.round(Math.min(Math.max(ctx.radiusKm, 2), 5) * 1000), la = ctx.c[0].toFixed(6), lo = ctx.c[1].toFixed(6), A = '(around:' + R + ',' + la + ',' + lo + ')', A2 = '(around:1500,' + la + ',' + lo + ')';
    var q = '[out:json][timeout:90];(' +
      'nwr' + A + '[landuse~"^(industrial|landfill|quarry|military|cemetery)$"];nwr' + A + '[man_made~"^(works|wastewater_plant|petroleum_well|chimney|flare)$"];nwr' + A + '[industrial~"^(refinery|oil|petroleum|gas)$"];' +
      'nwr' + A + '[power~"^(plant|substation)$"];nwr' + A + '[amenity~"^(fuel|waste_transfer_station|grave_yard)$"];nwr' + A + '[aeroway=aerodrome];nwr' + A + '[military];nwr' + A + '[historic~"^(archaeological_site|ruins|tell|castle|city_gate)$"];' +
      'way' + A2 + '[power=line];way' + A2 + '[man_made=pipeline];way' + A2 + '[railway=rail];);out tags geom 400;';
    return Promise.all([C._overpass(q), C.climate(ctx.c).catch(function () { return null; })]).then(function (res) {
      var J = res[0], K = res[1], items = [];
      (J.elements || []).forEach(function (e) {
        var tg = e.tags || {}, k = nzKind(tg); if (!k) return;
        var g = geomDist(ctx.c, e); if (!g.p || !isFinite(g.d)) return;
        var br = g.inside ? null : bearing(ctx.c, g.p), up = !!(K && br != null && NZ[k][6] && angDiff(br, K.windFrom) <= 35);
        items.push({ k: k, name: tg['name:' + IA.lang] || tg.name || tg['name:ar'] || tg['name:en'] || tg.operator || '', d: g.d, inside: g.inside, br: br, up: up, lat: g.p[0], lon: g.p[1] });
      });
      items.sort(function (a, b) { return a.d - b.d; });
      var byK = {}; items.forEach(function (x) { if (!byK[x.k]) byK[x.k] = x; });
      var score = 92, rows = [], worst = 'ok', notes = [];
      Object.keys(byK).sort(function (a, b) { return byK[a].d - byK[b].d; }).forEach(function (k) {
        var x = byK[k], N = NZ[k], lv = (x.inside || x.d <= N[4]) && (N[4] > 0 || x.inside) ? 'bad' : x.d <= N[5] ? 'warn' : 'info';
        var upAny = items.some(function (y) { return y.k === k && y.up && y.d <= N[5] * 1.5; });
        if (lv === 'bad') { score -= 22; worst = 'bad'; } else if (lv === 'warn') { score -= 8; if (worst !== 'bad') worst = 'warn'; }
        if (upAny && lv !== 'info') score -= 5;
        var where = x.inside ? t('القطعة داخلها', 'the plot is inside it') : m(x.d) + ' · ' + compass(x.br);
        rows.push([t(N[0], N[1]) + (x.name ? ' — ' + x.name : ''), where + (upAny ? t(' · في جهة الريح السائدة', ' · upwind') : ''), lv === 'info' ? null : lv]);
        if (lv !== 'info') notes.push(t(N[0], N[1]) + ': ' + t(N[2], N[3]));
      });
      score = Math.max(15, score);
      var level = worst === 'bad' ? 'bad' : worst === 'warn' ? 'warn' : 'ok';
      var summary = !items.length ? t('لا توجد مصادر إزعاج أو خطر مسجلة ضمن ' + m(R) + ' من القطعة.', 'No nuisance or hazard sources are on record within ' + m(R) + ' of the plot.') :
        (notes.length ? t('قريب من القطعة: ', 'Close to the plot: ') + notes.slice(0, 4).join('؛ ') + '.' : t('توجد منشآت ضمن ' + m(R) + ' لكنها على مسافة مريحة من القطعة.', 'There are facilities within ' + m(R) + ', but at a comfortable distance from the plot.'));
      if (K) summary += ' ' + t('الرياح السائدة تهب من ' + compass(K.windFrom) + '؛ ما يقع في هذه الجهة يصل دخانه وروائحه وغباره إلى القطعة أكثر من غيره.', 'The prevailing wind blows from the ' + compass(K.windFrom) + '; whatever lies that way sends its smoke, odours and dust to the plot more than the rest.');
      rows.push([t('عدد المصادر المسجلة ضمن ' + m(R), 'Sources on record within ' + m(R)), F(items.length)]);
      return { id: 'nuisance', level: level, score: score, summary: summary, conf: 'global', src: '© OpenStreetMap contributors (ODbL)' + (K ? ' · NASA POWER wind ' + K.years : ''), rows: rows,
        note: t('المسافات المعتمدة هنا للتنبيه من تقدير فريق افحص أرضي وليست حدودًا قانونية؛ الحدود الرسمية (حرم الأنابيب وخطوط الضغط العالي والمواقع الأثرية) تحددها الجهات المختصة. المنشآت غير المسجلة في الخرائط يتحقق منها الفريق من الصور وميدانيًا.', 'The alert distances used here are the Ifhas Ardhi team\'s estimates, not legal limits; official setbacks (pipeline corridors, high-voltage lines, heritage sites) are set by the competent authorities. Facilities missing from the maps are checked by the team on images and on site.'),
        data: { overlay: { kind: 'points', pts: items.slice(0, 250).map(function (x) { return { lat: x.lat, lon: x.lon, c: NZ[x.k][7], tip: t(NZ[x.k][0], NZ[x.k][1]) + (x.name ? ' — ' + x.name : '') + ' · ' + (x.inside ? t('داخلها', 'inside') : m(x.d)) }; }), name: ['مصادر الإزعاج والخطر', 'Nuisance and hazard sources'] }, windFrom: K ? K.windFrom : null } };
    });
  };

  /* ------------------------------------------------------------ more places: the Overture open map (latest monthly release) merged into the services check */
  var OVA = null;
  function overture() {
    if (OVA) return OVA;
    OVA = IA.getJSON('api/ovl', { timeout: 15000 }).catch(function () { return null; }).then(function (j) {
      if (j && j.ok) return j;
      return IA.getJSON('https://stac.overturemaps.org/catalog.json', { timeout: 15000 }).then(function (c) { if (!c || !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(c.latest || '')) throw new Error('no release'); return { ok: true, rel: c.latest }; });
    }).then(function (j) {
      var A = PMT.open(function (o, n) { return fetch('api/ovt?rel=' + encodeURIComponent(j.rel) + '&o=' + o + '&n=' + n).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); }); });
      A.rel = j.rel; return A.ready;
    });
    OVA.catch(function () { OVA = null; });
    return OVA;
  }
  /* Overture taxonomy (taxonomy.primary / basic_category) → our service categories; checked on the live data, Dec 2026 */
  var OSET = {
    university: ['college_university', 'university', 'college'], kindergarten: ['preschool', 'kindergarten', 'child_care_and_day_care', 'day_care_preschool'],
    school: ['school', 'elementary_school', 'middle_school', 'high_school', 'public_school', 'private_school', 'secondary_school', 'religious_school'],
    pharmacy: ['pharmacy', 'pharmacy_and_drug_store'], clinic: ['primary_care_or_general_clinic', 'family_practice', 'medical_center', 'urgent_care_clinic', 'walk_in_clinic', 'community_health_center'],
    doctors: ['doctors_office', 'dental_clinic', 'specialized_health_care', 'pediatric_clinic', 'vision_or_eye_care_clinic', 'dentist'],
    supermarket: ['supermarket', 'grocery_store', 'hypermarket'], mall: ['shopping_mall', 'shopping_center'], marketplace: ['market', 'farmers_market', 'public_market'],
    fuel: ['gas_station', 'fuel_station'], police: ['police_station', 'police_department'], fire_station: ['fire_station', 'fire_department'], bank: ['bank_or_credit_union', 'bank']
  };
  function ovCat(p) {
    var pr = '', b = String(p.basic_category || '').toLowerCase();
    try { pr = String((JSON.parse(p.taxonomy || '{}') || {}).primary || '').toLowerCase(); } catch (e) { pr = ''; }
    if (!pr && p.categories) { try { pr = String((JSON.parse(p.categories) || {}).primary || '').toLowerCase(); } catch (e) {} }
    if (/hospital/.test(pr) && !/animal|veterin|pet/.test(pr)) return 'hospital';
    if (/^(mosque|church|shrine|temple|synagogue|cathedral|place_of_worship)$/.test(pr)) return 'place_of_worship';
    for (var k in OSET) if (OSET[k].indexOf(pr) >= 0) return k;
    for (var k2 in OSET) if (OSET[k2].indexOf(b) >= 0 && k2 !== 'supermarket') return k2;
    return null;
  }
  function ovName(p) {
    var n = p['@name'] || p['names.primary'] || p.name || '';
    if (!n && p.names) { try { var nj = typeof p.names === 'string' ? JSON.parse(p.names) : p.names; n = nj.primary || ''; } catch (e) { n = ''; } }
    return String(n || '');
  }
  C.overturePlaces = function (ctx) {
    return overture().then(function (A) {
      var R = Math.min(ctx.radiusKm, 2) * 1000, b = G.boxAround(ctx.c, R), z = Math.min(A.h.maxZ, 15), tl, br, nt;
      for (; z >= A.h.minZ; z--) { tl = PMT.tileXY(b.n, b.w, z); br = PMT.tileXY(b.s, b.e, z); nt = (br[0] - tl[0] + 1) * (br[1] - tl[1] + 1); if (nt <= 16) break; }
      var jobs = []; for (var x = tl[0]; x <= br[0]; x++) for (var y = tl[1]; y <= br[1]; y++) jobs.push([z, x, y]);
      var out = [], run = function () { var j = jobs.shift(); if (!j) return Promise.resolve(); return A.tile(j[0], j[1], j[2]).then(function (buf) { if (buf) PMT.decode(buf, j[0], j[1], j[2]).forEach(function (f) { if (f.type !== 1) return; var p = f.props, conf = p.confidence; if (conf != null && conf < 0.7) return; var cat = ovCat(p); if (!cat) return; var d = G.dist(ctx.c, [f.lat, f.lon]); if (d > R) return; out.push({ id: 'ov-' + (p.id || f.id || out.length), cat: cat, name: ovName(p), lat: f.lat, lon: f.lon, d: d, status: 'mapped', src: 'ov' }); }); }).catch(function () {}).then(run); };
      return Promise.all([run(), run(), run(), run()]).then(function () { return { items: out, rel: A.rel }; });
    });
  };
  var svcBase = C.services;
  C.services = function (ctx) {
    return Promise.all([svcBase(ctx), Promise.race([C.overturePlaces(ctx).catch(function () { return null; }), new Promise(function (res) { setTimeout(function () { res(null); }, 30000); })])]).then(function (res) {
      var r = res[0], ov = res[1]; if (!ov || !ov.items.length) return r;
      var items = r.data.items.slice(), add = 0;
      var norm = function (s) { return String(s || '').toLowerCase().replace(/[\sً-ْـ]/g, ''); };
      ov.items.forEach(function (o) {
        var dup = items.some(function (x) { var d = G.dist([x.lat, x.lon], [o.lat, o.lon]); return (x.cat === o.cat && d < 80) || (o.name && norm(x.name) === norm(o.name) && d < 200); });
        if (!dup) { items.push(o); add++; }
      });
      if (!add) return r;
      items.sort(function (a, b) { return a.d - b.d; });
      var nr = C.scoreServices(ctx, items, r.data.road);
      nr.rows.push([t('منشآت إضافية من قاعدة أماكن Overture العالمية', 'Extra places from the Overture global places data'), F(add)]);
      nr.src += ' · Overture Maps ' + ov.rel;
      return nr;
    });
  };
})(window);
