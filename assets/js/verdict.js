/* افحص أرضي — the one-line verdict at the top of the results and the report: a clear call, the reasons behind it,
   what is good, the next steps, and what this report does not cover. Built only from the checks that ran. */
(function (w) {
  'use strict';
  var IA = w.IA, C = w.CHECKS, t = function (a, e) { return IA.t(a, e); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  /* checks that can stop a purchase on their own when they come out «bad» */
  var CRIT = ['flood', 'drainage', 'terrain', 'nuisance', 'quake', 'soil', 'water', 'dunes'];
  function first(s) { s = String(s || '').trim(); var m = s.match(/^.+?[.!؟?](\s|$)/); s = (m ? m[0] : s).trim(); if (s.length > 170) s = s.slice(0, 165).replace(/\s+\S*$/, '') + '…'; return s; }

  C.verdict = function (results, area) {
    var ids = C.LIST.map(function (c) { return c.id; }).filter(function (id) { return results[id] && !results[id].error; });
    if (!ids.length) return null;
    var bad = [], warn = [], good = [];
    ids.forEach(function (id) {
      var r = results[id], it = { id: id, name: C.name(id), why: first(r.summary) };
      if (r.level === 'bad') bad.push(it);
      else if (r.level === 'warn') warn.push(it);
      else if (r.level === 'ok' && r.score != null && r.score >= 85 && C.weight(id) >= 7) good.push(it);
    });
    var sc = C.overall(results), critBad = bad.filter(function (x) { return CRIT.indexOf(x.id) >= 0; });
    var key = critBad.length || (sc != null && sc < 50) ? 'bad' : (bad.length || warn.length >= 2 || (sc != null && sc < 75)) ? 'warn' : 'ok';
    var T = {
      ok: [t('مناسبة مبدئيًا', 'Suitable at first look'), t('لم تظهر مخاطر طبيعية واضحة في الفحوص المنفذة. أكمل التحقق القانوني قبل الدفع.', 'No clear natural hazard showed in the checks that ran. Complete the legal checks before you pay.')],
      warn: [t('مقبولة مع الانتباه لنقاط محددة', 'Acceptable, with specific points to watch'), t('لا يوجد ما يمنع الشراء وحده، لكن النقاط أدناه تحتاج تحققًا أو تؤثر في السعر وطريقة البناء.', 'Nothing here stops the purchase on its own, but the points below need checking or affect the price and how you build.')],
      bad: [t('مخاطر جدية: لا تشترِ قبل التحقق', 'Serious risks: do not buy before checking'), t('ظهر خطر قد يكلف كثيرًا أو يمنع الاستعمال. تحقق منه ميدانيًا وراجع مختصًا قبل أي دفعة.', 'A risk showed that could cost a lot or prevent use. Check it on site and consult a specialist before any payment.')]
    };
    var steps = [], has = function (id) { return bad.concat(warn).some(function (x) { return x.id === id; }); };
    if (has('flood') || has('drainage') || has('terrain')) steps.push(t('زيارة ميدانية بعد مطر أو سؤال الجيران عن الغرق، وقياس منسوب الأرض مقارنة بالشارع.', 'A site visit after rain or asking neighbours about flooding, and measuring the land level against the street.'));
    if (results.soil) steps.push(t('تحليل عينة تربة (جبس، كبريتات، ملوحة) قبل تصميم الأساس.', 'A soil sample test (gypsum, sulphate, salinity) before designing the foundation.'));
    if (has('nuisance')) steps.push(t('زيارة الأرض في أوقات مختلفة من اليوم للتأكد من الروائح والضوضاء والدخان.', 'Visit the land at different times of day to check odours, noise and smoke.'));
    if (has('latest')) steps.push(t('مقارنة أحدث صورة بالواقع: قد يكون أحدٌ بنى أو حفر في الأرض.', 'Compare the latest image with the ground: someone may have built or dug on the land.'));
    steps.push(t('التحقق من السند وجنس الأرض والإفراز وخلوها من النزاعات في دائرة التسجيل العقاري.', 'Check the title deed, land class, subdivision and freedom from disputes at the real-estate registry.'));
    var caveats = [t('لا يغطي هذا التقرير الوضع القانوني للأرض (الملكية، الجنس، الإفراز، النزاعات).', 'This report does not cover the legal status of the land (ownership, land class, subdivision, disputes).')];
    if (area && area < 1500) caveats.push(t('القطعة صغيرة: الفحوص المبنية على صور بدقة 10–30 م تصف المنطقة حول القطعة أكثر مما تصف القطعة نفسها.', 'The plot is small: checks built on 10–30 m images describe the area around the plot more than the plot itself.'));
    return { key: key, title: T[key][0], line: T[key][1], score: sc, bad: bad, warn: warn, good: good.slice(0, 3), steps: steps.slice(0, 4), caveats: caveats };
  };

  C.verdictHtml = function (v) {
    if (!v) return '';
    var li = function (x, cls) { return '<li><span class="vd-dot ' + cls + '"></span><span><b>' + esc(x.name) + ':</b> ' + esc(x.why) + '</span></li>'; };
    var issues = v.bad.map(function (x) { return li(x, 'bad'); }).concat(v.warn.map(function (x) { return li(x, 'warn'); }));
    return '<div class="vd vd-' + v.key + '">' +
      '<div class="vd-top"><div class="vd-ring" style="--v:' + (v.score || 0) + '"><div>' + (v.score == null ? '—' : v.score) + '</div></div><div><div class="vd-k">' + t('الخلاصة', 'Verdict') + '</div><h2>' + esc(v.title) + '</h2><p>' + esc(v.line) + '</p></div></div>' +
      (issues.length ? '<h3>' + t('ما يحتاج انتباهك', 'What needs your attention') + '</h3><ul>' + issues.slice(0, 6).join('') + '</ul>' : '') +
      (v.good.length ? '<h3>' + t('نقاط إيجابية', 'Good points') + '</h3><ul>' + v.good.map(function (x) { return li(x, 'ok'); }).join('') + '</ul>' : '') +
      '<h3>' + t('الخطوات التالية قبل الدفع', 'Next steps before you pay') + '</h3><ol>' + v.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="vd-c">' + v.caveats.map(esc).join(' ') + '</p>' +
      '<p class="vd-c">' + t('التفاصيل الكاملة لكل فحص أدناه.', 'Full details of each check are below.') + '</p></div>';
  };

  if (!document.getElementById('vd-css')) {
    var st = document.createElement('style'); st.id = 'vd-css';
    st.textContent = '.vd{border-radius:14px;padding:18px 18px 12px;margin-bottom:16px;border:2px solid;background:#fff;color:#1b2a24;break-inside:avoid}' +
      '.vd-ok{border-color:#1F8A64;background:#F1F8F4}.vd-warn{border-color:#C27A12;background:#FFF8EC}.vd-bad{border-color:#B23A2E;background:#FDF1EF}' +
      '.vd-top{display:flex;gap:16px;align-items:center}.vd h2{margin:2px 0 4px;font-size:21px;line-height:1.35}.vd p{margin:0;font-size:14.5px;line-height:1.7}' +
      '.vd-k{font-size:12.5px;font-weight:700;letter-spacing:.02em;opacity:.7}.vd h3{font-size:14.5px;margin:14px 0 6px}' +
      '.vd ul,.vd ol{margin:0;padding-inline-start:20px;display:grid;gap:5px;font-size:14px;line-height:1.65}.vd ul{list-style:none;padding:0}.vd ul li{display:flex;gap:8px;align-items:flex-start}' +
      '.vd-dot{flex:none;width:10px;height:10px;border-radius:50%;margin-top:7px}.vd-dot.bad{background:#B23A2E}.vd-dot.warn{background:#C27A12}.vd-dot.ok{background:#1F8A64}' +
      '.vd-ring{--v:0;flex:none;width:74px;height:74px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(currentColor calc(var(--v)*1%),rgba(0,0,0,.08) 0)}' +
      '.vd-ok .vd-ring{color:#1F8A64}.vd-warn .vd-ring{color:#C27A12}.vd-bad .vd-ring{color:#B23A2E}' +
      '.vd-ring div{width:58px;height:58px;border-radius:50%;background:#fff;display:grid;place-items:center;font:700 21px/1 Manrope,sans-serif;color:#1b2a24}' +
      '.vd-c{font-size:12.5px!important;opacity:.75;margin-top:10px!important}';
    document.head.appendChild(st);
  }
})(window);
