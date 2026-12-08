/* افحص أرضي — shared core: config, language, backend calls, session, helpers. */
(function (w) {
  'use strict';
  var d = document;
  var IA = w.IA = {};

  /* ------------------------------------------------------------ config
     api: the Google Apps Script web-app URL (Deploy → Web app → URL ending in /exec). */
  IA.cfg = {
    api: 'https://script.google.com/macros/s/AKfycbz0FIMkRU9J5aPCVQLqQ8vormuy3xBMCi93FzOA7cceazwx_LX5wiSAtwI2gEoDqNpY/exec',
    whatsapp: '9647739949727',
    /* ArcGIS Location Platform API key (free: 2 million basemap tiles a month). Needed for commercial use of the satellite basemap. */
    esriKey: '',
    email: 'alishandal12@gmail.com',
    sessionKey: 'ia_session',
    langKey: 'ia_lang'
  };

  /* ------------------------------------------------------------ helpers */
  IA.$ = function (s, c) { return (c || d).querySelector(s); };
  IA.$$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  IA.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  IA.store = {
    get: function (k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  IA.fmt = function (v, dec) {
    if (v == null || isNaN(v)) return '—';
    return Number(v).toLocaleString(IA.lang === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-US', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  };
  IA.uid = function (p) { return (p || 'X') + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase(); };
  IA.today = function () { var t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };

  /* ------------------------------------------------------------ language (Arabic by default) */
  IA.lang = IA.store.get(IA.cfg.langKey, 'ar') === 'en' ? 'en' : 'ar';
  IA.t = function (ar, en) { return IA.lang === 'ar' ? ar : (en == null ? ar : en); };
  IA.applyLang = function () {
    var h = d.documentElement; h.lang = IA.lang; h.dir = IA.lang === 'ar' ? 'rtl' : 'ltr';
    IA.$$('[data-en]').forEach(function (el) {
      if (el.dataset.ar == null) el.dataset.ar = el.innerHTML;
      el.innerHTML = IA.lang === 'ar' ? el.dataset.ar : el.dataset.en;
    });
    IA.$$('[data-en-ph]').forEach(function (el) {
      if (el.dataset.arPh == null) el.dataset.arPh = el.getAttribute('placeholder') || '';
      el.setAttribute('placeholder', IA.lang === 'ar' ? el.dataset.arPh : el.dataset.enPh);
    });
    IA.$$('[data-en-title]').forEach(function (el) {
      if (el.dataset.arTitle == null) el.dataset.arTitle = el.getAttribute('title') || '';
      el.setAttribute('title', IA.lang === 'ar' ? el.dataset.arTitle : el.dataset.enTitle);
    });
    if (d.body && d.body.dataset.titleEn) { if (!d.body.dataset.titleAr) d.body.dataset.titleAr = d.title; d.title = IA.lang === 'ar' ? d.body.dataset.titleAr : d.body.dataset.titleEn; }
    IA.$$('.lang-btn').forEach(function (b) { b.textContent = IA.lang === 'ar' ? 'EN' : 'ع'; b.setAttribute('aria-label', IA.lang === 'ar' ? 'English' : 'العربية'); });
  };
  IA.setLang = function (l) { IA.lang = l; IA.store.set(IA.cfg.langKey, l); IA.applyLang(); d.dispatchEvent(new CustomEvent('ia:lang')); };
  d.addEventListener('click', function (e) { var b = e.target.closest('.lang-btn'); if (b) IA.setLang(IA.lang === 'ar' ? 'en' : 'ar'); });

  /* ------------------------------------------------------------ toast */
  var tb;
  IA.toast = function (msg, type, ms) {
    if (!tb) { tb = d.createElement('div'); tb.className = 'toasts'; tb.setAttribute('role', 'status'); tb.setAttribute('aria-live', 'polite'); d.body.appendChild(tb); }
    var t = d.createElement('div'); t.className = 'toast ' + (type || ''); t.textContent = msg; tb.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 320); }, ms || 4200);
  };

  /* ------------------------------------------------------------ network */
  IA.getJSON = function (url, opt) {
    opt = opt || {}; var ac = new AbortController(), tm = setTimeout(function () { ac.abort(); }, opt.timeout || 30000);
    return fetch(url, { method: opt.method || 'GET', body: opt.body, headers: opt.headers, signal: ac.signal })
      .then(function (r) { clearTimeout(tm); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function (e) { clearTimeout(tm); if (e.name === 'AbortError') throw new Error(IA.t('انتهت مهلة الاتصال بالخدمة.', 'The service took too long to answer.')); throw e; });
  };

  /* ------------------------------------------------------------ backend (Google Apps Script + Google Sheets)
     POST with a text/plain body so the browser sends no pre-flight request. Every call except login carries the token. */
  IA.session = function () { var s = IA.store.get(IA.cfg.sessionKey, null); if (!s || !s.token || !s.exp || s.exp < Date.now()) return null; return s; };
  IA.api = function (action, data) {
    if (!IA.cfg.api) return Promise.reject(new Error(IA.t('لم يُربط الموقع بعد بقاعدة البيانات (رابط Apps Script فارغ في الإعدادات).', 'The site is not linked to its database yet (the Apps Script URL is empty).')));
    var s = IA.session(), body = JSON.stringify({ action: action, token: s ? s.token : '', data: data || {} });
    return IA.getJSON(IA.cfg.api, { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, timeout: 45000 }).then(function (r) {
      if (!r || !r.ok) {
        if (r && r.code === 'auth') { IA.store.del(IA.cfg.sessionKey); if (!/login\.html$/.test(location.pathname)) location.replace('login.html'); }
        throw new Error((r && (IA.lang === 'ar' ? r.msg_ar : r.msg_en)) || (r && r.msg) || IA.t('تعذّر تنفيذ الطلب.', 'The request failed.'));
      }
      return r.data;
    });
  };
  IA.logout = function () { var p = IA.cfg.api && IA.session() ? IA.api('logout').catch(function () {}) : Promise.resolve(); return p.then(function () { IA.store.del(IA.cfg.sessionKey); location.replace('login.html'); }); };

  /* gate: pages that carry data-gate on <body> are shown only after the backend confirms the token */
  IA.gate = function () {
    var s = IA.session();
    if (!s) { location.replace('login.html'); return Promise.reject(new Error('no session')); }
    return IA.api('verify').then(function (u) { s.user = u; IA.store.set(IA.cfg.sessionKey, s); d.documentElement.classList.add('authed'); return u; });
  };

  IA.wa = function (text) { return 'https://wa.me/' + IA.cfg.whatsapp + '?text=' + encodeURIComponent(text || ''); };

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', IA.applyLang); else IA.applyLang();
})(window);
