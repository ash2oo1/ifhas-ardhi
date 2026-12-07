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
    so4: 'ACI 318-19 Table 19.3.1.1 — sulfate exposure classes (as tabulated by NRMCA)',
    salt: 'University of Delaware Cooperative Extension — Salt Measurements and Soil Classifications',
    uscs: 'ASTM D2487 — Unified Soil Classification System (USCS)',
    cp: 'Caltrans Geotechnical Manual, Collapsible Soil (2024), Table 3 — degree of collapse (ASTM D4546)',
    ccme: 'CCME — Canadian Soil Quality Guidelines for the Protection of Environmental and Human Health',
    fao29: 'FAO Irrigation and Drainage Paper 29 — Water quality for agriculture, Table 1',
    who: 'WHO Guidelines for drinking-water quality, 4th ed. (2022), chemical fact sheets'
  };

  /* fields of the lab form: key, Arabic, English, unit, step */
  /* fields: key, Arabic, English, unit, step, section */
  L.SECTIONS = [
    ['build', 'تربة للبناء', 'Soil for building'],
    ['agri', 'تربة للزراعة', 'Soil for farming'],
    ['tox', 'تلوث التربة', 'Soil contamination'],
    ['water', 'ماء البئر', 'Well water']
  ];
  L.FIELDS = [
    ['gyp', 'محتوى الجبس', 'Gypsum content', '%', '0.1', 'build'],
    ['so3', 'الكبريتات بصيغة SO₃ (إن أعطاها المختبر هكذا)', 'Sulphate as SO₃ (if the lab reports it this way)', '% by mass', '0.01', 'build'],
    ['so4', 'الكبريتات الذائبة بالماء بصيغة SO₄', 'Water-soluble sulphate as SO₄', '% by mass', '0.01', 'build'],
    ['cl', 'الكلوريدات Cl⁻', 'Chloride Cl⁻', '%', '0.01', 'build'],
    ['p200', 'المار من منخل 0.075 مم (رقم 200)', 'Passing 0.075 mm sieve (No. 200)', '%', '0.1', 'build'],
    ['p4', 'المار من منخل 4.75 مم (رقم 4)', 'Passing 4.75 mm sieve (No. 4)', '%', '0.1', 'build'],
    ['cu', 'معامل التجانس Cu', 'Coefficient of uniformity Cu', '', '0.01', 'build'],
    ['cc', 'معامل التدرج Cc', 'Coefficient of curvature Cc', '', '0.01', 'build'],
    ['ll', 'حد السيولة LL', 'Liquid limit LL', '%', '0.1', 'build'],
    ['pl', 'حد اللدونة PL', 'Plastic limit PL', '%', '0.1', 'build'],
    ['cp', 'جهد الانهيار عند الترطيب (فحص الأودوميتر)', 'Collapse potential on wetting (oedometer)', '%', '0.1', 'build'],
    ['spt', 'عدد ضربات الاختراق القياسي SPT', 'Standard penetration blow count SPT', 'N', '1', 'build'],
    ['ec', 'الإيصالية الكهربائية لمستخلص العجينة المشبعة (ECe)', 'Electrical conductivity of the saturation extract (ECe)', 'dS/m', '0.01', 'agri'],
    ['ph', 'درجة الحموضة pH', 'pH', '', '0.01', 'agri'],
    ['sar', 'نسبة امتزاز الصوديوم SAR', 'Sodium adsorption ratio SAR', '', '0.1', 'agri'],
    ['esp', 'نسبة الصوديوم المتبادل ESP', 'Exchangeable sodium percentage ESP', '%', '0.1', 'agri'],
    ['caco3', 'الكلس CaCO₃', 'Lime CaCO₃', '%', '0.1', 'agri'],
    ['om', 'المادة العضوية', 'Organic matter', '%', '0.01', 'agri'],
    ['tss', 'الأملاح الذائبة الكلية (TSS)', 'Total soluble salts (TSS)', '%', '0.01', 'agri'],
    ['clay', 'الطين', 'Clay', '%', '0.1', 'agri'],
    ['silt', 'الغرين', 'Silt', '%', '0.1', 'agri'],
    ['sand', 'الرمل', 'Sand', '%', '0.1', 'agri'],
    ['n', 'النتروجين الكلي', 'Total nitrogen', '%', '0.001', 'agri'],
    ['pav', 'الفسفور الجاهز', 'Available phosphorus', 'mg/kg', '0.1', 'agri'],
    ['kav', 'البوتاسيوم الجاهز', 'Available potassium', 'mg/kg', '0.1', 'agri'],
    ['as', 'الزرنيخ As', 'Arsenic As', 'mg/kg', '0.01', 'tox'],
    ['cd', 'الكادميوم Cd', 'Cadmium Cd', 'mg/kg', '0.01', 'tox'],
    ['cr', 'الكروم الكلي Cr', 'Total chromium Cr', 'mg/kg', '0.1', 'tox'],
    ['cuS', 'النحاس Cu', 'Copper Cu', 'mg/kg', '0.1', 'tox'],
    ['ni', 'النيكل Ni', 'Nickel Ni', 'mg/kg', '0.1', 'tox'],
    ['zn', 'الزنك Zn', 'Zinc Zn', 'mg/kg', '0.1', 'tox'],
    ['co', 'الكوبالت Co', 'Cobalt Co', 'mg/kg', '0.1', 'tox'],
    ['pb', 'الرصاص Pb', 'Lead Pb', 'mg/kg', '0.1', 'tox'],
    ['hg', 'الزئبق Hg', 'Mercury Hg', 'mg/kg', '0.01', 'tox'],
    ['tph', 'الهيدروكربونات النفطية الكلية TPH', 'Total petroleum hydrocarbons TPH', 'mg/kg', '1', 'tox'],
    ['wec', 'إيصالية الماء ECw', 'Water conductivity ECw', 'dS/m', '0.01', 'water'],
    ['wtds', 'الأملاح الذائبة الكلية في الماء TDS', 'Total dissolved solids TDS', 'mg/L', '1', 'water'],
    ['wsar', 'نسبة امتزاز الصوديوم في الماء SAR', 'Water SAR', '', '0.1', 'water'],
    ['wcl', 'الكلوريد في الماء', 'Chloride in water', 'me/L', '0.1', 'water'],
    ['wb', 'البورون في الماء', 'Boron in water', 'mg/L', '0.01', 'water'],
    ['wno3n', 'النترات بصيغة نتروجين NO₃-N', 'Nitrate as nitrogen NO₃-N', 'mg/L', '0.1', 'water'],
    ['wno3', 'النترات بصيغة NO₃⁻', 'Nitrate as NO₃⁻', 'mg/L', '0.1', 'water'],
    ['wno2', 'النتريت بصيغة NO₂⁻', 'Nitrite as NO₂⁻', 'mg/L', '0.01', 'water'],
    ['was', 'الزرنيخ في الماء', 'Arsenic in water', 'mg/L', '0.001', 'water'],
    ['wpb', 'الرصاص في الماء', 'Lead in water', 'mg/L', '0.001', 'water'],
    ['wcd', 'الكادميوم في الماء', 'Cadmium in water', 'mg/L', '0.001', 'water'],
    ['wf', 'الفلوريد في الماء', 'Fluoride in water', 'mg/L', '0.01', 'water'],
    ['wse', 'السيلينيوم في الماء', 'Selenium in water', 'mg/L', '0.001', 'water'],
    ['wph', 'حموضة الماء pH', 'Water pH', '', '0.01', 'water']
  ];

  function row(key, value, cls, level, meaning, src) { return { key: key, value: value, cls: cls, level: level, meaning: meaning, src: src }; }

  L.evaluate = function (v, opts) {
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
    /* salt-affected soil class from EC, ESP (or SAR) and pH */
    var esp = n('esp'), sar = n('sar');
    if (ec != null && (esp != null || sar != null)) {
      var sod = esp != null ? esp > 15 : sar > 13, sal = ec > 4;
      var k2 = sal && sod ? [t('ملحية صودية', 'Saline-sodic'), 'bad', t('أملاح وصوديوم معًا؛ الغسل وحده يحوّلها إلى صودية، فتحتاج جبسًا زراعيًا قبل الغسل.', 'Salts and sodium together; leaching alone turns it sodic, so it needs gypsum before leaching.')] : sod ? [t('صودية', 'Sodic'), 'bad', t('الصوديوم يفكك بناء التربة ويغلق مساماتها، فتضعف النفاذية والتهوية.', 'Sodium breaks down soil structure and seals its pores, so permeability and aeration fall.')] : sal ? [t('ملحية', 'Saline'), 'warn', t('الأملاح الذائبة تضر بالنبات، وتُغسل بماء جيد مع صرف فعّال.', 'Dissolved salts harm plants; they are leached with good water and working drainage.')] : [t('طبيعية (غير متأثرة بالأملاح)', 'Normal (not salt-affected)'), 'ok', t('لا قيد من الملوحة أو الصوديوم.', 'No salinity or sodium limit.')];
      out.push(row('salt', 'ECe ' + F(ec, 2) + (esp != null ? ' · ESP ' + F(esp, 1) : ' · SAR ' + F(sar, 1)) + (ph != null ? ' · pH ' + F(ph, 2) : ''), k2[0], k2[1], k2[2], L.SOURCES.salt));
    }
    /* USCS from sieve analysis and Atterberg limits */
    var p200 = n('p200'), p4 = n('p4'), LLv = n('ll'), PLv = n('pl'), Cu = n('cu'), Cc = n('cc');
    if (p200 != null) {
      var u = L.uscs(p200, p4, LLv, PLv, Cu, Cc);
      if (u) out.push(row('uscs', (LLv != null && PLv != null ? 'LL ' + F(LLv, 0) + ' · PI ' + F(LLv - PLv, 0) + ' · ' : '') + t('ناعم ', 'fines ') + F(p200, 0) + ' %', u.sym + ' — ' + u.name, u.lv, u.meaning, L.SOURCES.uscs));
    }
    var cpv = n('cp');
    if (cpv != null) {
      var cc2 = cpv <= 0 ? [t('لا انهيار', 'None'), 'ok'] : cpv <= 2 ? [t('طفيف', 'Slight'), 'ok'] : cpv <= 6 ? [t('متوسط', 'Moderate'), 'warn'] : cpv <= 10 ? [t('متوسط إلى شديد', 'Moderately severe'), 'bad'] : [t('شديد', 'Severe'), 'bad'];
      out.push(row('cp', F(cpv, 1) + ' %', t('درجة الانهيار: ', 'Degree of collapse: ') + cc2[0], cc2[1], cpv > 2 ? t('التربة تهبط فجأة إذا ابتلت تحت الحمل؛ يلزم منع وصول الماء إلى الأساس أو معالجة التربة.', 'The soil settles suddenly if wetted under load; keep water away from the foundation or treat the soil.') : t('هبوط محدود عند الترطيب.', 'Limited settlement on wetting.'), L.SOURCES.cp));
    }
    /* soil contamination against CCME (agricultural and residential/parkland) */
    var CC = { as: [12, 12], cd: [1.4, 10], cr: [64, 64], cuS: [63, 63], ni: [45, 45], zn: [250, 250], co: [40, 50] };
    var use = (opts && opts.use) === 'agri' ? 0 : 1;
    Object.keys(CC).forEach(function (k) {
      var x = n(k); if (x == null) return; var lim = CC[k][use];
      out.push(row(k, F(x, 2) + ' mg/kg', x > lim ? t('أعلى من الحد الإرشادي', 'Above the guideline') : t('ضمن الحد الإرشادي', 'Within the guideline'), x > lim ? 'bad' : 'ok', t('الحد الإرشادي ', 'Guideline ') + lim + ' mg/kg ' + (use ? t('للاستخدام السكني', 'for residential use') : t('للاستخدام الزراعي', 'for agricultural use')) + (x > lim ? t('؛ يلزم تقييم بيئي قبل الاستخدام.', '; an environmental assessment is needed before use.') : '.'), L.SOURCES.ccme));
    });
    /* well water for irrigation (FAO 29) */
    var wec = n('wec');
    if (wec != null) { var c3 = wec < 0.7 ? [t('لا قيد', 'None'), 'ok'] : wec <= 3 ? [t('قيد طفيف إلى متوسط', 'Slight to moderate'), 'warn'] : [t('قيد شديد', 'Severe'), 'bad']; out.push(row('wec', F(wec, 2) + ' dS/m', t('ملوحة ماء الري: ', 'Irrigation salinity: ') + c3[0], c3[1], t('درجة القيد على استخدام الماء للري بسبب الملوحة.', 'Degree of restriction on irrigation use due to salinity.'), L.SOURCES.fao29)); }
    var wsar = n('wsar');
    if (wsar != null && wec != null) {
      var IT = [[3, 0.7, 0.2], [6, 1.2, 0.3], [12, 1.9, 0.5], [20, 2.9, 1.3], [40, 5.0, 2.9]], it = IT.filter(function (r) { return wsar <= r[0]; })[0];
      if (it) { var c4 = wec > it[1] ? [t('لا قيد', 'None'), 'ok'] : wec >= it[2] ? [t('قيد طفيف إلى متوسط', 'Slight to moderate'), 'warn'] : [t('قيد شديد', 'Severe'), 'bad']; out.push(row('winf', 'SAR ' + F(wsar, 1) + ' · ECw ' + F(wec, 2), t('أثر الماء على نفاذية التربة: ', 'Effect on soil infiltration: ') + c4[0], c4[1], t('الماء قليل الأملاح مع صوديوم مرتفع يغلق مسامات التربة السطحية.', 'Low-salt water with high sodium seals the surface soil pores.'), L.SOURCES.fao29)); }
    }
    if (wsar != null) { var c5 = wsar < 3 ? [t('لا قيد', 'None'), 'ok'] : wsar <= 9 ? [t('قيد طفيف إلى متوسط', 'Slight to moderate'), 'warn'] : [t('قيد شديد', 'Severe'), 'bad']; out.push(row('wsar', 'SAR ' + F(wsar, 1), t('سمّية الصوديوم (ري سطحي): ', 'Sodium toxicity (surface irrigation): ') + c5[0], c5[1], t('للمحاصيل الحساسة للصوديوم.', 'For sodium-sensitive crops.'), L.SOURCES.fao29)); }
    [['wcl', 4, 10, 'me/L', t('سمّية الكلوريد (ري سطحي)', 'Chloride toxicity (surface irrigation)')], ['wb', 0.7, 3, 'mg/L', t('سمّية البورون', 'Boron toxicity')], ['wno3n', 5, 30, 'mg/L', t('النترات للمحاصيل الحساسة', 'Nitrate for sensitive crops')]].forEach(function (q) {
      var x = n(q[0]); if (x == null) return; var c6 = x < q[1] ? [t('لا قيد', 'None'), 'ok'] : x <= q[2] ? [t('قيد طفيف إلى متوسط', 'Slight to moderate'), 'warn'] : [t('قيد شديد', 'Severe'), 'bad'];
      out.push(row(q[0], F(x, 2) + ' ' + q[3], q[4] + ': ' + c6[0], c6[1], t('للري وفق دليل FAO.', 'For irrigation, per the FAO guide.'), L.SOURCES.fao29));
    });
    var wph = n('wph'); if (wph != null) out.push(row('wph', F(wph, 2), wph >= 6.5 && wph <= 8.4 ? t('ضمن المدى الطبيعي لماء الري', 'Within the normal range for irrigation water') : t('خارج المدى الطبيعي لماء الري (6.5–8.4)', 'Outside the normal range for irrigation water (6.5–8.4)'), wph >= 6.5 && wph <= 8.4 ? 'ok' : 'warn', '', L.SOURCES.fao29));
    /* well water for drinking (WHO) */
    [['was', 0.01], ['wpb', 0.01], ['wcd', 0.003], ['wf', 1.5], ['wse', 0.04], ['wno3', 50], ['wno2', 3]].forEach(function (q) {
      var x = n(q[0]); if (x == null) return;
      out.push(row(q[0] + 'D', F(x, 3) + ' mg/L', x > q[1] ? t('أعلى من حد الشرب', 'Above the drinking limit') : t('ضمن حد الشرب', 'Within the drinking limit'), x > q[1] ? 'bad' : 'ok', t('القيمة الإرشادية لمياه الشرب ', 'Drinking-water guideline value ') + q[1] + ' mg/L' + (x > q[1] ? t('؛ الماء غير صالح للشرب دون معالجة.', '; the water is not fit to drink without treatment.') : '.'), L.SOURCES.who));
    });
    var n3 = n('wno3'), n2 = n('wno2'); if (n3 != null && n2 != null) { var su = n3 / 50 + n2 / 3; out.push(row('wno', F(su, 2), su > 1 ? t('مجموع النترات والنتريت يتجاوز الحد', 'Nitrate plus nitrite exceeds the limit') : t('مجموع النترات والنتريت ضمن الحد', 'Nitrate plus nitrite within the limit'), su > 1 ? 'bad' : 'ok', t('مجموع (النترات ÷ 50) + (النتريت ÷ 3) يجب ألا يتجاوز 1.', 'The sum (nitrate ÷ 50) + (nitrite ÷ 3) must not exceed 1.'), L.SOURCES.who)); }
    ['cl', 'caco3', 'om', 'tss', 'spt', 'n', 'pav', 'kav', 'pb', 'hg', 'tph', 'wtds'].forEach(function (k) {
      var x = n(k); if (x == null) return; var f = L.FIELDS.filter(function (q) { return q[0] === k; })[0];
      out.push(row(k, F(x, 2) + (f && f[3] ? ' ' + f[3] : ''), t('مُسجَّل للمراجعة', 'Recorded for review'), 'idle', t('يقرؤه مختص افحص أرضي مع بقية النتائج؛ لا يُصنَّف آليًا هنا.', 'An Ifhas Ardhi specialist reads it with the other results; it is not classified automatically here.'), '—'));
    });
    var worst = out.some(function (r) { return r.level === 'bad'; }) ? 'bad' : out.some(function (r) { return r.level === 'warn'; }) ? 'warn' : out.length ? 'ok' : 'idle';
    return { rows: out, level: worst };
  };

  /* ASTM D2487 group symbol from fines %, gravel/sand split, grading and plasticity (A-line PI = 0.73 (LL − 20)) */
  L.uscs = function (f, p4, LL, PL, Cu, Cc) {
    var PI = LL != null && PL != null ? Math.max(0, LL - PL) : null, A = LL != null ? 0.73 * (LL - 20) : null;
    var plast = function () { if (PI == null) return null; if (PI > 7 && PI >= A) return 'C'; if (PI < 4 || PI < A) return 'M'; return 'CM'; };
    var NAME = { GW: ['حصى جيد التدرج', 'Well-graded gravel'], GP: ['حصى رديء التدرج', 'Poorly graded gravel'], GM: ['حصى غريني', 'Silty gravel'], GC: ['حصى طيني', 'Clayey gravel'], SW: ['رمل جيد التدرج', 'Well-graded sand'], SP: ['رمل رديء التدرج', 'Poorly graded sand'], SM: ['رمل غريني', 'Silty sand'], SC: ['رمل طيني', 'Clayey sand'], CL: ['طين قليل اللدونة', 'Lean clay'], CH: ['طين عالي اللدونة', 'Fat clay'], ML: ['غرين', 'Silt'], MH: ['غرين مرن', 'Elastic silt'], 'CL-ML': ['طين غريني', 'Silty clay'] };
    var nm = function (sym) { var k = sym.split('-')[0] === 'CL' && sym === 'CL-ML' ? 'CL-ML' : sym.split('-')[0]; var q = NAME[k] || ['', '']; return t(q[0], q[1]); };
    var sym, lv = 'ok', meaning;
    if (f >= 50) {
      var pl = plast(); if (pl == null || LL == null) return null;
      if (LL < 50) sym = pl === 'C' ? 'CL' : pl === 'CM' ? 'CL-ML' : 'ML'; else sym = PI >= A ? 'CH' : 'MH';
      lv = sym === 'CH' || sym === 'MH' ? 'warn' : 'info';
      meaning = sym === 'CH' ? t('طين عالي اللدونة: يحتمل الانتفاخ والانكماش مع الرطوبة؛ يلزم تقييم الانتفاخ قبل تصميم الأساس.', 'High-plasticity clay: may swell and shrink with moisture; assess swelling before designing the foundation.') : t('تربة ناعمة؛ قدرة التحمل والهبوط يحددهما مهندس التربة.', 'Fine-grained soil; bearing capacity and settlement are set by the geotechnical engineer.');
    } else {
      if (p4 == null) return null;
      var coarse = 100 - f, gravel = 100 - p4, G = gravel > coarse / 2, pre = G ? 'G' : 'S';
      var wg = Cu != null && Cc != null && Cu >= (G ? 4 : 6) && Cc >= 1 && Cc <= 3, pl2 = plast();
      if (f < 5) { if (Cu == null || Cc == null) return null; sym = pre + (wg ? 'W' : 'P'); }
      else if (f > 12) { if (pl2 == null) return null; sym = pre + (pl2 === 'C' ? 'C' : 'M'); if (pl2 === 'CM') sym = pre + 'C-' + pre + 'M'; }
      else { if (Cu == null || Cc == null || pl2 == null) return null; sym = pre + (wg ? 'W' : 'P') + '-' + pre + (pl2 === 'C' ? 'C' : 'M'); }
      meaning = t('تربة خشنة؛ تصرّف الماء فيها أفضل من الطين، وكثافتها تحددها فحوص الحقل.', 'Coarse-grained soil; it drains better than clay, and its density is set by field tests.');
    }
    return { sym: sym, name: nm(sym), lv: lv, meaning: meaning };
  };
  L.label = function (k) {
    var X = { tex: ['قوام التربة', 'Soil texture'], salt: ['تصنيف الترب المتأثرة بالأملاح', 'Salt-affected soil class'], uscs: ['التصنيف الهندسي للتربة (USCS)', 'Engineering soil class (USCS)'], winf: ['ماء البئر ونفاذية التربة', 'Well water and soil infiltration'], wno: ['النترات والنتريت معًا', 'Nitrate and nitrite together'] };
    if (X[k]) return t(X[k][0], X[k][1]);
    if (/D$/.test(k)) k = k.slice(0, -1);
    var f = L.FIELDS.filter(function (q) { return q[0] === k; })[0]; return f ? t(f[1], f[2]) : k;
  };
  L.labelOld = function (k) { var f = L.FIELDS.filter(function (q) { return q[0] === k; })[0]; if (k === 'tex') return t('قوام التربة', 'Soil texture'); return f ? t(f[1], f[2]) : k; };
})(window);
