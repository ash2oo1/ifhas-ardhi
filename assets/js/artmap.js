/* افحص أرضي — artistic plot map: the plot and its surroundings drawn from OpenStreetMap (ODbL) in print-ready themes.
   Draws on a canvas at any size (A4 at 300 PPI, a square post, or a 9:16 story) and exports a PNG. */
(function () {
  'use strict';
  var IA = window.IA, t = IA.t;
  var AM = window.ARTMAP = {};

  AM.THEMES = {
    shandal: { n: ['شندل', 'Shandal'], bg: '#072A20', land: null, farm: '#0B3324', green: '#0F3D2C', water: '#1E5A6E', wline: '#2C7A90', bld: '#0E3A2B', bldS: null, road: '#D9B27C', road2: 'rgba(217,178,124,.55)', road3: 'rgba(217,178,124,.28)', rail: 'rgba(255,255,255,.35)', plot: '#E07A3F', plotF: 'rgba(224,122,63,.45)', ink: '#FFFFFF', ink2: 'rgba(255,255,255,.7)', band: '#072A20' },
    night: { n: ['ليلي', 'Night'], bg: '#0B1220', land: null, farm: '#0F1A26', green: '#122A20', water: '#16365A', wline: '#24507F', bld: '#1A2436', bldS: null, road: '#F2C46D', road2: 'rgba(242,196,109,.6)', road3: 'rgba(160,175,200,.35)', rail: 'rgba(200,210,230,.4)', plot: '#FF7A45', plotF: 'rgba(255,122,69,.4)', ink: '#F3E9D2', ink2: 'rgba(243,233,210,.7)', band: '#0B1220' },
    blueprint: { n: ['مخطط أزرق', 'Blueprint'], bg: '#123A6B', land: null, farm: null, green: 'rgba(255,255,255,.06)', water: '#0C2C55', wline: 'rgba(255,255,255,.55)', bld: 'rgba(255,255,255,.08)', bldS: 'rgba(255,255,255,.55)', road: '#FFFFFF', road2: 'rgba(255,255,255,.75)', road3: 'rgba(255,255,255,.4)', rail: 'rgba(255,255,255,.6)', plot: '#FFD166', plotF: 'rgba(255,209,102,.3)', ink: '#FFFFFF', ink2: 'rgba(255,255,255,.75)', band: '#123A6B', grid: 'rgba(255,255,255,.07)' },
    paper: { n: ['ورقي', 'Paper'], bg: '#F4ECDC', land: null, farm: '#E9E0C6', green: '#CFD9B5', water: '#A9C6D6', wline: '#7FA6BC', bld: '#D9CDB6', bldS: null, road: '#5A4A3A', road2: 'rgba(90,74,58,.7)', road3: 'rgba(90,74,58,.35)', rail: 'rgba(90,74,58,.5)', plot: '#B23A2E', plotF: 'rgba(178,58,46,.35)', ink: '#3A2E22', ink2: 'rgba(58,46,34,.7)', band: '#F4ECDC' },
    ink: { n: ['حبر', 'Ink'], bg: '#FFFFFF', land: null, farm: null, green: '#EDEDED', water: '#D6D6D6', wline: '#9A9A9A', bld: '#E4E4E4', bldS: '#BDBDBD', road: '#111111', road2: 'rgba(17,17,17,.75)', road3: 'rgba(17,17,17,.35)', rail: 'rgba(17,17,17,.5)', plot: '#E07A3F', plotF: 'rgba(224,122,63,.35)', ink: '#111111', ink2: 'rgba(17,17,17,.65)', band: '#FFFFFF' },
    atlas: { n: ['أطلس', 'Atlas'], bg: '#EEF0E8', land: null, farm: '#E6E2C2', green: '#B9D3A0', water: '#8FB8D6', wline: '#6F9EC2', bld: '#CFC8B8', bldS: null, road: '#FFFFFF', roadC: '#A59F92', road2: '#FFFFFF', road3: 'rgba(255,255,255,.9)', rail: '#8A8A8A', plot: '#0B3D2E', plotF: 'rgba(11,61,46,.35)', ink: '#1E2A24', ink2: 'rgba(30,42,36,.7)', band: '#EEF0E8' }
  };
  AM.FORMATS = { a4: { n: ['A4 للطباعة (300 PPI)', 'A4 print (300 PPI)'], w: 2480, h: 3508 }, sq: { n: ['مربع للنشر', 'Square post'], w: 2160, h: 2160 }, story: { n: ['قصة 9:16', 'Story 9:16'], w: 1440, h: 2560 }, wide: { n: ['عريض للتقرير', 'Wide for the report'], w: 2400, h: 1500 } };

  /* ------------------------------------------------------------ data */
  function centroid(r) { var a = 0, b = 0; r.forEach(function (p) { a += p[0]; b += p[1]; }); return [a / r.length, b / r.length]; }
  AM.bbox = function (ring, half, aspect) { /* aspect = width/height of the map area */
    var c = centroid(ring), k = Math.cos(c[0] * Math.PI / 180), hx = half * Math.max(1, aspect), hy = half * Math.max(1, 1 / aspect);
    return { s: c[0] - hy / 110574, n: c[0] + hy / 110574, w: c[1] - hx / (111320 * k), e: c[1] + hx / (111320 * k), c: c };
  };
  AM.fetch = function (b) {
    var bb = '(' + [b.s, b.w, b.n, b.e].map(function (v) { return v.toFixed(6); }).join(',') + ')';
    var q = '[out:json][timeout:120];(way["building"]' + bb + ';way["highway"]' + bb + ';way["railway"="rail"]' + bb + ';way["waterway"~"^(river|canal|stream|drain|ditch)$"]' + bb + ';way["natural"="water"]' + bb + ';relation["natural"="water"]' + bb + ';way["landuse"~"^(farmland|orchard|grass|meadow|forest|recreation_ground|cemetery|residential|commercial|industrial)$"]' + bb + ';way["leisure"~"^(park|garden|pitch|playground)$"]' + bb + ';way["natural"~"^(wood|scrub|grassland|wetland)$"]' + bb + ';);out geom qt;';
    return window.CHECKS._overpass(q);
  };

  /* join open member ways of a multipolygon into closed rings */
  function stitch(lines) {
    var out = [], pool = lines.map(function (l) { return l.slice(); }), key = function (p) { return p[0].toFixed(7) + ',' + p[1].toFixed(7); };
    while (pool.length) {
      var cur = pool.shift(), guard = 0;
      while (key(cur[0]) !== key(cur[cur.length - 1]) && guard++ < 5000) {
        var end = key(cur[cur.length - 1]), found = -1, rev = false;
        for (var i = 0; i < pool.length; i++) { if (key(pool[i][0]) === end) { found = i; break; } if (key(pool[i][pool[i].length - 1]) === end) { found = i; rev = true; break; } }
        if (found < 0) break; var nx = pool.splice(found, 1)[0]; if (rev) nx.reverse(); cur = cur.concat(nx.slice(1));
      }
      out.push(cur);
    }
    return out;
  }
  function classify(j) {
    var L = { farm: [], green: [], water: [], wline: [], bld: [], roads: [[], [], [], []], rail: [] };
    (j.elements || []).forEach(function (e) {
      var g = e.tags || {};
      if (e.type === 'relation') { if (g.natural === 'water') { var outer = [], inner = []; (e.members || []).forEach(function (m) { if (m.geometry) (m.role === 'inner' ? inner : outer).push(m.geometry.map(function (p) { return [p.lat, p.lon]; })); }); L.water.push({ rings: stitch(outer).concat(stitch(inner)) }); } return; }
      if (!e.geometry) return; var pts = e.geometry.map(function (p) { return [p.lat, p.lon]; });
      if (g.building) L.bld.push(pts);
      else if (g.highway) { var h = g.highway; if (/^(motorway|trunk|primary)(_link)?$/.test(h)) L.roads[0].push(pts); else if (/^(secondary|tertiary)(_link)?$/.test(h)) L.roads[1].push(pts); else if (/^(residential|unclassified|living_street|service|road)$/.test(h)) L.roads[2].push(pts); else if (/^(track|footway|path|pedestrian|cycleway|steps)$/.test(h)) L.roads[3].push(pts); }
      else if (g.railway) L.rail.push(pts);
      else if (g.waterway) L.wline.push({ p: pts, w: /river/.test(g.waterway) ? 3 : /canal/.test(g.waterway) ? 2 : 1 });
      else if (g.natural === 'water') L.water.push({ rings: [pts] });
      else if (/^(farmland|orchard|meadow)$/.test(g.landuse)) L.farm.push(pts);
      else if (g.landuse || g.leisure || g.natural) { if (!/^(residential|commercial|industrial)$/.test(g.landuse)) L.green.push(pts); }
    });
    return L;
  }

  /* ------------------------------------------------------------ drawing */
  AM.draw = function (cv, j, o) {
    var th = AM.THEMES[o.theme] || AM.THEMES.shandal, W = cv.width, H = cv.height, g = cv.getContext('2d'), u = Math.min(W, H) / 1000;
    var band = o.format === 'sq' ? 0.2 : o.format === 'wide' ? 0.17 : 0.2, mg = Math.round(40 * u), mapX = mg, mapY = mg, mapW = W - 2 * mg, mapH = Math.round(H * (1 - band)) - mg;
    var b = o.bbox, k = Math.cos(b.c[0] * Math.PI / 180), mpx = Math.max((b.e - b.w) * 111320 * k / mapW, (b.n - b.s) * 110574 / mapH);
    var P = function (p) { return [mapX + mapW / 2 + (p[1] - b.c[1]) * 111320 * k / mpx, mapY + mapH / 2 - (p[0] - b.c[0]) * 110574 / mpx]; };
    var L = classify(j);
    g.direction = 'ltr'; g.textAlign = 'left'; g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(mapX, mapY, mapW, mapH); g.clip();
    if (th.grid) { g.strokeStyle = th.grid; g.lineWidth = 1 * u; for (var gx = mapX; gx < mapX + mapW; gx += 40 * u) { g.beginPath(); g.moveTo(gx, mapY); g.lineTo(gx, mapY + mapH); g.stroke(); } for (var gy = mapY; gy < mapY + mapH; gy += 40 * u) { g.beginPath(); g.moveTo(mapX, gy); g.lineTo(mapX + mapW, gy); g.stroke(); } }
    var poly = function (rings, fill, stroke, lw) { g.beginPath(); rings.forEach(function (r) { r.forEach(function (p, i) { var q = P(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); }); if (fill) { g.fillStyle = fill; g.fill('evenodd'); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
    var line = function (pts, col, lw) { g.beginPath(); pts.forEach(function (p, i) { var q = P(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
    var px = function (m) { return Math.max(0.6 * u, m / mpx); }; /* metres → pixels */
    if (th.farm) L.farm.forEach(function (r) { poly([r], th.farm); });
    L.green.forEach(function (r) { poly([r], th.green); });
    L.water.forEach(function (w) { poly(w.rings, th.water); });
    L.wline.forEach(function (w) { line(w.p, th.wline, px(w.w === 3 ? 30 : w.w === 2 ? 8 : 3)); });
    L.bld.forEach(function (r) { poly([r], th.bld, th.bldS, 0.8 * u); });
    L.rail.forEach(function (r) { line(r, th.rail, px(3)); });
    var rw = [16, 11, 6, 2.5], rc = [th.road, th.road2, th.road3, th.road3];
    for (var lv = 3; lv >= 0; lv--) { if (th.roadC && lv < 3) L.roads[lv].forEach(function (r) { line(r, th.roadC, px(rw[lv]) + 2 * u); }); L.roads[lv].forEach(function (r) { line(r, rc[lv], px(rw[lv])); }); }
    /* the plot */
    var pr = o.ring; g.save(); g.shadowColor = th.plot; g.shadowBlur = 18 * u; poly([pr], th.plotF, th.plot, Math.max(3 * u, px(1.5))); g.restore();
    var cc = P(b.c), rad = Math.max(26 * u, px(Math.sqrt(o.area || 400) * 0.9));
    g.beginPath(); g.arc(cc[0], cc[1], rad, 0, 7); g.strokeStyle = th.plot; g.globalAlpha = 0.55; g.lineWidth = 2 * u; g.setLineDash([8 * u, 6 * u]); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    g.restore();
    /* frame, north arrow, scale bar */
    g.strokeStyle = th.ink2; g.lineWidth = 2 * u; g.strokeRect(mapX, mapY, mapW, mapH);
    var nx = mapX + mapW - 44 * u, ny = mapY + 50 * u; g.fillStyle = th.ink; g.beginPath(); g.moveTo(nx, ny - 26 * u); g.lineTo(nx + 11 * u, ny + 8 * u); g.lineTo(nx, ny); g.lineTo(nx - 11 * u, ny + 8 * u); g.closePath(); g.fill();
    g.font = '700 ' + Math.round(18 * u) + 'px Manrope, sans-serif'; g.textAlign = 'center'; g.fillText('N', nx, ny + 30 * u);
    var nice = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].filter(function (v) { return v / mpx <= mapW * 0.22; }).pop() || 10, sb = nice / mpx, sx = mapX + 30 * u, sy = mapY + mapH - 30 * u;
    g.fillStyle = th.ink; g.fillRect(sx, sy, sb, 5 * u); g.fillRect(sx, sy - 6 * u, 2 * u, 11 * u); g.fillRect(sx + sb - 2 * u, sy - 6 * u, 2 * u, 11 * u);
    g.font = '600 ' + Math.round(17 * u) + 'px Manrope, sans-serif'; g.textAlign = 'left'; g.fillText(nice >= 1000 ? nice / 1000 + ' km' : nice + ' m', sx, sy - 12 * u);
    /* text band */
    var tx = W - mg, ty = mapY + mapH + Math.round(H * band * 0.36);
    g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = th.ink;
    g.font = '700 ' + Math.round(54 * u) + 'px "Plex Arabic", sans-serif'; g.fillText(o.title || t('موقع القطعة', 'Plot location'), tx, ty);
    g.font = '500 ' + Math.round(27 * u) + 'px "Plex Arabic", sans-serif'; g.fillStyle = th.ink2; if (o.subtitle) g.fillText(o.subtitle, tx, ty + 46 * u);
    g.direction = 'ltr'; g.textAlign = 'left'; g.font = '600 ' + Math.round(22 * u) + 'px Manrope, sans-serif'; g.fillStyle = th.ink2;
    var lines = o.lines || []; lines.forEach(function (s, i) { g.fillText(s, mg, ty - 8 * u + i * 32 * u); });
    g.font = '500 ' + Math.round(15 * u) + 'px Manrope, sans-serif'; g.fillStyle = th.ink2; g.fillText('© OpenStreetMap contributors (ODbL)', mg, H - mg * 0.6);
    g.direction = 'rtl'; g.textAlign = 'right'; g.font = '600 ' + Math.round(17 * u) + 'px "Plex Arabic", sans-serif'; g.fillText(t('افحص أرضي · نظام شندل للمسح الميداني الجيولوجي', 'Ifhas Ardhi · Shandal Geological Field Survey System'), W - mg, H - mg * 0.6);
    g.direction = 'ltr';
    return { buildings: L.bld.length, roads: L.roads.reduce(function (s, a) { return s + a.length; }, 0), water: L.water.length + L.wline.length };
  };
  AM.ready = function () { return document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 40px "Plex Arabic"'), document.fonts.load('500 20px "Plex Arabic"'), document.fonts.load('600 20px Manrope')]).catch(function () {}) : Promise.resolve(); };
  AM.dms = function (v, pos, neg) { var s = v < 0 ? neg : pos; v = Math.abs(v); var d = Math.floor(v), m = Math.floor((v - d) * 60), sc = ((v - d) * 60 - m) * 60; return d + '°' + String(m).padStart(2, '0') + "'" + sc.toFixed(1).padStart(4, '0') + '"' + s; };
})();
