/* افحص أرضي — reading soil laboratory results against published classification standards. window.LAB
   Every class boundary below is quoted from its source; values without a published scale are recorded, not judged. */
(function (w) {
  'use strict';
  var IA = w.IA, t = function (a, e) { return IA.t(a, e); }, F = function (v, d) { return IA.fmt(v, d); };
  var L = w.LAB = {};

  L.SOURCES = {
    ec: 'USDA NRCS — Soil Electrical Conductivity (Soil Health guide), Table 1',
    ph: 'USDA NRCS — Soil pH (Soil Health guide), reaction classes',
    gyp: 'FAO Soils Bulletin 62, Management of Gypsiferous Soils (1990) — Barzanji (1973), Iraq; Gibb et al. (1967), Euphrates basin',
    so4: 'ACI 318-19 Table 19.3.1.1 — sulfate exposure classes (as tabulated by NRMCA)'
  };

  /* fields of the lab form: key, Arabic, English, unit, step */
  L.FIELDS = [
    ['ec', 'الإيصالية الكهربائية لمستخلص العجينة المشبعة (ECe)', 'Electrical conductivity of the saturation extract (ECe)', 'dS/m', '0.01'],
    ['ph', 'درجة الحموضة pH', 'pH', '', '0.01'],
    ['gyp', 'محتوى الجبس', 'Gypsum content', '%', '0.1'],
    ['so3', 'الكبريتات بصيغة SO₃ (إن أعطاها المختبر هكذا)', 'Sulphate as SO₃ (if the lab reports it this way)', '% by mass', '0.01'],
    ['so4', 'الكبريتات الذائبة بالماء بصيغة SO₄', 'Water-soluble sulphate as SO₄', '% by mass', '0.01'],
    ['cl', 'الكلوريدات Cl⁻', 'Chloride Cl⁻', '%', '0.01'],
    ['caco3', 'الكلس CaCO₃', 'Lime CaCO₃', '%', '0.1'],
    ['om', 'المادة العضوية', 'Organic matter', '%', '0.01'],
    ['tss', 'الأملاح الذائبة الكلية (TSS)', 'Total soluble salts (TSS)', '%', '0.01'],
    ['clay', 'الطين', 'Clay', '%', '0.1'],
    ['silt', 'الغرين', 'Silt', '%', '0.1'],
    ['sand', 'الرمل', 'Sand', '%', '0.1']
  ];

  function row(key, value, cls, level, meaning, src) { return { key: key, value: value, cls: cls, level: level, meaning: meaning, src: src }; }

  L.evaluate = function (v) {
    var out = [], n = function (k) { var x = v[k]; return x === '' || x == null || isNaN(+x) ? null : +x; };
    var ec = n('ec');
    if (ec != null) {
      var c = ec < 2 ? [t('غير مالحة', 'Non-saline'), 'ok'] : ec < 4 ? [t('مالحة جدًا قليلًا', 'Very slightly saline'), 'ok'] : ec < 8 ? [t('مالحة قليلًا', 'Slightly saline'), 'warn'] : ec < 16 ? [t('مالحة بدرجة متوسطة', 'Moderately saline'), 'bad'] : [t('مالحة بشدة', 'Strongly saline'), 'bad'];
      out.push(row('ec', F(ec, 2) + ' dS/m', c[0], c[1], ec < 4 ? t('لا قيد يُذكر بسبب الملوحة.', 'No notable salinity limit.') : t('الأملاح تضر بالنبات وقد تهاجم الخرسانة والطابوق؛ يلزم عزل الأساس عن الرطوبة.', 'Salts harm plants and can attack concrete and brick; the foundation needs damp-proofing.'), L.SOURCES.ec));
    }
    var ph = n('ph');
    if (ph != null) {
      var P = [[3.5, 'شديدة الحموضة جدًا', 'Ultra acid', 'bad'], [4.5, 'حامضية للغاية', 'Extremely acid', 'bad'], [5.1, 'حامضية بشدة جدًا', 'Very strongly acid', 'bad'], [5.6, 'حامضية بشدة', 'Strongly acid', 'warn'], [6.1, 'حامضية بدرجة متوسطة', 'Moderately acid', 'warn'], [6.6, 'حامضية قليلًا', 'Slightly acid', 'ok'], [7.4, 'متعادلة', 'Neutral', 'ok'], [7.9, 'قاعدية قليلًا', 'Slightly alkaline', 'ok'], [8.5, 'قاعدية بدرجة متوسطة', 'Moderately alkaline', 'ok'], [9.05, 'قاعدية بشدة', 'Strongly alkaline', 'warn'], [99, 'قاعدية بشدة جدًا', 'Very strongly alkaline', 'bad']];
      var p = P.filter(function (x) { return ph < x[0]; })[0];
      out.push(row('ph', F(ph, 2), t(p[1], p[2]), p[3], ph > 9 ? t('قلوية عالية جدًا، غالبًا بسبب الصوديوم؛ تضر بنفاذية التربة.', 'Very high alkalinity, usually from sodium; it damages soil permeability.') : ph >= 8.5 ? t('قلوية عالية؛ يُنصح بفحص الصوديوم.', 'High alkalinity; a sodium test is advised.') : t('ضمن المدى المعتاد.', 'Within the usual range.'), L.SOURCES.ph));
    }
    var g = n('gyp');
    if (g != null) {
      var gc = g < 0.3 ? [t('غير جبسية', 'Non-gypsiferous'), 'ok'] : g < 10 ? [t('جبسية قليلًا', 'Slightly gypsiferous'), 'ok'] : g < 15 ? [t('جبسية بدرجة متوسطة', 'Moderately gypsiferous'), 'warn'] : g < 25 ? [t('بين المتوسطة والعالية (لا صنف منشور لهذا المدى)', 'Between moderate and high (no published class for this range)'), 'warn'] : g <= 50 ? [t('جبسية بدرجة عالية', 'Highly gypsiferous'), 'bad'] : [t('أعلى من 50 %', 'Above 50 %'), 'bad'];
      var gm = g < 10 ? t('صالحة لكل المحاصيل حسب Gibb et al.', 'Suitable for all crops according to Gibb et al.') : g <= 50 ? t('تصلح لعدد محدود من المحاصيل، والجبس يذوب بالماء فقد تهبط الأرض تحت المبنى إذا وصلتها المياه: يلزم رأي مهندس تربة قبل البناء.', 'Suitable for a limited number of crops; gypsum dissolves in water, so the ground may settle under a building if water reaches it: a geotechnical engineer should review before building.') : t('لا تصلح للزراعة المروية، وخطر ذوبان الجبس وهبوط الأرض كبير.', 'Not suitable for irrigated agriculture, and the risk of gypsum dissolving and the ground settling is high.');
      out.push(row('gyp', F(g, 1) + ' %', gc[0], gc[1], gm, L.SOURCES.gyp));
    }
    var so4 = n('so4'), so3 = n('so3'), fromSo3 = false;
    if (so4 == null && so3 != null) { so4 = so3 * 96.06 / 80.06; fromSo3 = true; }
    if (so4 != null) {
      var sc = so4 < 0.1 ? ['S0', 'ok', t('لا قيد على نوع الإسمنت.', 'No restriction on cement type.')] : so4 < 0.2 ? ['S1', 'warn', t('إسمنت مقاوم متوسط (Type II أو MS)، ونسبة ماء/إسمنت لا تزيد على 0.50.', 'Moderate sulphate-resisting cement (Type II or MS), water/cement ratio at most 0.50.')] : so4 <= 2 ? ['S2', 'bad', t('إسمنت مقاوم للكبريتات (Type V أو HS)، ونسبة ماء/إسمنت لا تزيد على 0.45، وبلا كلوريد الكالسيوم.', 'Sulphate-resisting cement (Type V or HS), water/cement ratio at most 0.45, no calcium chloride.')] : ['S3', 'bad', t('Type V مع بوزولان أو خبث، ونسبة ماء/إسمنت لا تزيد على 0.45 (أو Type V بنسبة 0.40).', 'Type V with a pozzolan or slag, water/cement ratio at most 0.45 (or Type V at 0.40).')];
      out.push(row('so4', F(so4, 3) + ' % SO₄' + (fromSo3 ? t(' (محوّلة من SO₃ × 1.2)', ' (converted from SO₃ × 1.2)') : ''), t('صنف التعرض ', 'Exposure class ') + sc[0], sc[1], sc[2], L.SOURCES.so4));
    }
    var cl = n('clay'), si = n('silt'), sa = n('sand');
    if (cl != null && si != null && sa != null && Math.abs(cl + si + sa - 100) < 3) out.push(row('tex', t('طين ', 'clay ') + F(cl, 0) + ' · ' + t('غرين ', 'silt ') + F(si, 0) + ' · ' + t('رمل ', 'sand ') + F(sa, 0) + ' %', w.CHECKS.texture(sa, si, cl), 'info', t('صنف القوام وفق مثلث القوام الأمريكي (USDA).', 'Texture class on the USDA texture triangle.'), 'USDA soil texture triangle'));
    ['cl', 'caco3', 'om', 'tss'].forEach(function (k) {
      var x = n(k); if (x == null) return; var f = L.FIELDS.filter(function (q) { return q[0] === k; })[0];
      out.push(row(k, F(x, 2) + ' %', t('مُسجَّل للمراجعة', 'Recorded for review'), 'idle', t('يقرؤه مختص افحص أرضي مع بقية النتائج؛ لا يُصنَّف آليًا هنا.', 'An Ifhas Ardhi specialist reads it with the other results; it is not classified automatically here.'), '—'));
    });
    var worst = out.some(function (r) { return r.level === 'bad'; }) ? 'bad' : out.some(function (r) { return r.level === 'warn'; }) ? 'warn' : out.length ? 'ok' : 'idle';
    return { rows: out, level: worst };
  };

  L.label = function (k) { var f = L.FIELDS.filter(function (q) { return q[0] === k; })[0]; if (k === 'tex') return t('قوام التربة', 'Soil texture'); return f ? t(f[1], f[2]) : k; };
})(window);
