/**
 * افحص أرضي — Ifhas Ardhi backend (Google Apps Script bound to the project's Google Sheet).
 *
 * Install:
 *  1. Open the Google Sheet → Extensions → Apps Script. Delete the sample code and paste this whole file.
 *  2. Choose the function «setup» in the toolbar and press Run. Accept the permissions.
 *     It creates every tab with its columns and the first admin account «ali».
 *     The admin password is written in the «Settings» tab (initial_admin_password). Change it after the first sign-in.
 *  3. Deploy → New deployment → type «Web app» · Execute as «Me» · Who has access «Anyone» → Deploy.
 *     Copy the Web app URL (ends in /exec) into assets/js/common.js → IA.cfg.api.
 *  4. After any change to this code: Deploy → Manage deployments → edit → Version «New version» → Deploy (the URL stays the same).
 */

var SESSION_HOURS = 12;
var MAX_FAILS = 5, LOCK_MINUTES = 15;

var SCHEMA = {
  Users: ['username', 'salt', 'hash', 'role', 'name', 'phone', 'active', 'created', 'lastLogin'],
  Sessions: ['token', 'username', 'expires', 'created'],
  Plots: ['id', 'owner', 'name', 'ring', 'area', 'lat', 'lon', 'radiusKm', 'created', 'updated', 'reportId', 'score'],
  Reports: ['id', 'plotId', 'owner', 'by', 'score', 'results', 'notes', 'radiusKm', 'created'],
  Labs: ['id', 'plotId', 'owner', 'sample', 'depth', 'lab', 'date', 'values', 'evaluation', 'level', 'created'],
  FieldRequests: ['id', 'username', 'plotId', 'service', 'phone', 'address', 'notes', 'status', 'created', 'updated'],
  Wells: ['id', 'lat', 'lon', 'depth_m', 'water_level_m', 'quality', 'source', 'date', 'addedBy', 'verified', 'created'],
  Visits: ['id', 'plotId', 'date', 'visitor', 'data', 'created'],
  Monitor: ['plotId', 'owner', 'n', 's', 'e', 'w', 'on', 'lastDate', 'newCount', 'checked', 'created'],
  Imagery: ['id', 'plotId', 'source', 'date', 'n', 's', 'e', 'w', 'fileId', 'note', 'status', 'addedBy', 'created', 'reviewedBy'],
  Settings: ['key', 'value'],
  Log: ['time', 'username', 'action', 'detail']
};

/* ------------------------------------------------------------------ setup (run once by hand) */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Baghdad');
  Object.keys(SCHEMA).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name), head = SCHEMA[name];
    var cur = sh.getRange(1, 1, 1, head.length).getValues()[0];
    if (cur.join('') === '') sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#0B3D2E').setFontColor('#FFFFFF');
  });
  var first = ss.getSheetByName('Sheet1') || ss.getSheetByName('الورقة1') || ss.getSheetByName('ورقة1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  if (rows_('Users').length === 0) {
    var pw = randomPassword_();
    createUser_('ali', 'علي شندل', 'admin', pw, '');
    setSetting_('initial_admin_password', pw);
    Logger.log('Admin account: ali  ·  password: ' + pw);
  }
  imageryFolder_();
  monitorTrigger_();
  setSetting_('installed', new Date().toISOString());
}

/* ------------------------------------------------------------------ HTTP */
function doGet() { return json_({ ok: true, service: 'Ifhas Ardhi API', time: new Date().toISOString() }); }

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return json_(err_('bad', 'طلب غير صالح.', 'Invalid request.')); }
  var a = String(req.action || ''), d = req.data || {};
  try {
    if (a === 'login') return json_(login_(d));
    if (a === 'reports.verify') return json_(ok_(verifyReport_(d)));
    var u = auth_(req.token);
    if (!u) return json_(err_('auth', 'انتهت الجلسة. سجّل الدخول من جديد.', 'Your session has ended. Please sign in again.'));
    var H = {
      'verify': function () { return publicUser_(u); },
      'logout': function () { return logout_(req.token); },
      'plots.list': function () { return plotsList_(u); },
      'plots.save': function () { return plotsSave_(u, d); },
      'reports.save': function () { return reportsSave_(u, d); },
      'reports.get': function () { return reportsGet_(u, d); },
      'labs.save': function () { return labsSave_(u, d); },
      'labs.list': function () { return labsList_(u); },
      'field.request': function () { return fieldRequest_(u, d); },
      'field.list': function () { return fieldList_(u); },
      'field.update': function () { need_(u, 'staff'); return update_('FieldRequests', 'id', d.id, { status: oneOf_(d.status, ['new', 'scheduled', 'done', 'cancelled']), updated: now_() }); },
      'wells.near': function () { return wellsNear_(d); },
      'wells.list': function () { return rows_('Wells').sort(function (a, b) { return a.created < b.created ? 1 : -1; }).slice(0, 500); },
      'wells.add': function () { return wellsAdd_(u, d); },
      'visit.save': function () { need_(u, 'staff'); return visitSave_(u, d); },
      'visit.list': function () { return visitList_(u, d); },
      'monitor.set': function () { return monitorSet_(u, d); },
      'monitor.list': function () { return monitorList_(u); },
      'monitor.seen': function () { return monitorSeen_(u, d); },
      'imagery.list': function () { return imageryList_(u, d); },
      'imagery.add': function () { need_(u, 'staff'); return imageryAdd_(u, d); },
      'imagery.review': function () { need_(u, 'staff'); return update_('Imagery', 'id', d.id, { status: d.status === 'reviewed' ? 'reviewed' : 'pending', reviewedBy: u.username }); },
      'imagery.delete': function () { need_(u, 'staff'); return imageryDelete_(d); },
      'users.list': function () { need_(u, 'admin'); return rows_('Users').map(publicUser_); },
      'users.create': function () { need_(u, 'admin'); return usersCreate_(d); },
      'users.setActive': function () { need_(u, 'admin'); if (d.username === u.username) throw msg_('لا يمكنك إيقاف حسابك.', 'You cannot disable your own account.'); update_('Users', 'username', d.username, { active: !!d.active }); if (!d.active) dropSessions_(d.username); return true; },
      'users.setPassword': function () { if (d.username !== u.username) need_(u, 'admin'); return setPassword_(d.username, d.password); }
    };
    if (!H[a]) return json_(err_('bad', 'إجراء غير معروف.', 'Unknown action.'));
    var out = H[a]();
    if (a.indexOf('.list') < 0 && a !== 'verify' && a !== 'reports.get' && a !== 'wells.near') log_(u.username, a, d.id || d.plotId || d.username || '');
    return json_(ok_(out));
  } catch (x) {
    if (x && x.userMsg) return json_(err_('bad', x.ar, x.en));
    return json_(err_('server', 'حدث خطأ في الخادم: ' + x, 'Server error: ' + x));
  }
}

/* ------------------------------------------------------------------ auth */
function login_(d) {
  var name = String(d.username || '').trim().toLowerCase(), pw = String(d.password || ''), cache = CacheService.getScriptCache(), fk = 'fail_' + name;
  var fails = +(cache.get(fk) || 0);
  if (fails >= MAX_FAILS) return err_('locked', 'محاولات كثيرة خاطئة. حاول بعد ' + LOCK_MINUTES + ' دقيقة.', 'Too many failed attempts. Try again in ' + LOCK_MINUTES + ' minutes.');
  var u = find_('Users', 'username', name);
  var good = u && isTrue_(u.active) && hash_(u.salt, pw) === u.hash;
  if (!good) { cache.put(fk, String(fails + 1), LOCK_MINUTES * 60); Utilities.sleep(600); return err_('login', 'اسم المستخدم أو كلمة المرور غير صحيحة.', 'Wrong username or password.'); }
  cache.remove(fk);
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''), exp = Date.now() + SESSION_HOURS * 3600e3;
  withLock_(function () {
    append_('Sessions', { token: token, username: name, expires: exp, created: now_() });
    update_('Users', 'username', name, { lastLogin: now_() });
  });
  cache.put('tok_' + token, name, 600);
  log_(name, 'login', '');
  return ok_({ token: token, expires: exp, user: publicUser_(u) });
}
function auth_(token) {
  if (!token || String(token).length < 40) return null;
  var cache = CacheService.getScriptCache(), name = cache.get('tok_' + token);
  if (!name) {
    var s = find_('Sessions', 'token', token);
    if (!s || +s.expires < Date.now()) return null;
    name = s.username; cache.put('tok_' + token, name, 600);
  }
  var u = find_('Users', 'username', name);
  return u && isTrue_(u.active) ? u : null;
}
function logout_(token) { CacheService.getScriptCache().remove('tok_' + token); withLock_(function () { deleteWhere_('Sessions', function (r) { return r.token === token || +r.expires < Date.now(); }); }); return true; }
function dropSessions_(name) { withLock_(function () { deleteWhere_('Sessions', function (r) { return r.username === name; }); }); }
function publicUser_(u) { return { username: u.username, name: u.name, role: u.role, phone: u.phone, active: isTrue_(u.active), lastLogin: u.lastLogin, created: u.created }; }
function need_(u, role) { var rank = { office: 1, staff: 2, admin: 3 }; if ((rank[u.role] || 0) < rank[role]) throw msg_('ليست لديك صلاحية لهذا الإجراء.', 'You do not have permission for this action.'); }
function isStaff_(u) { return u.role === 'admin' || u.role === 'staff'; }
function hash_(salt, pw) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pw, Utilities.Charset.UTF_8);
  for (var i = 0; i < 2000; i++) b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b.concat(Utilities.newBlob(salt).getBytes()));
  return Utilities.base64Encode(b);
}
function createUser_(username, name, role, pw, phone) {
  var salt = Utilities.getUuid();
  append_('Users', { username: username, salt: salt, hash: hash_(salt, pw), role: role, name: name, phone: phone || '', active: true, created: now_(), lastLogin: '' });
}
function usersCreate_(d) {
  var name = String(d.username || '').trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,24}$/.test(name)) throw msg_('اسم المستخدم من 3 إلى 24 حرفًا إنجليزيًا صغيرًا أو أرقامًا أو _ .', 'Username: 3–24 lower-case Latin letters, digits, _ or .');
  if (String(d.password || '').length < 8) throw msg_('كلمة المرور 8 أحرف على الأقل.', 'The password needs at least 8 characters.');
  if (find_('Users', 'username', name)) throw msg_('اسم المستخدم مستخدم.', 'That username is taken.');
  withLock_(function () { createUser_(name, String(d.name || name).slice(0, 80), oneOf_(d.role, ['office', 'staff', 'admin']), String(d.password), String(d.phone || '').slice(0, 30)); });
  return true;
}
function setPassword_(name, pw) {
  if (String(pw || '').length < 8) throw msg_('كلمة المرور 8 أحرف على الأقل.', 'The password needs at least 8 characters.');
  var salt = Utilities.getUuid(); update_('Users', 'username', name, { salt: salt, hash: hash_(salt, String(pw)) }); dropSessions_(name);
  if (name === 'ali') setSetting_('initial_admin_password', '(changed)');
  return true;
}

/* ------------------------------------------------------------------ plots and reports */
function plotsList_(u) {
  return rows_('Plots').filter(function (p) { return isStaff_(u) || p.owner === u.username; })
    .sort(function (a, b) { return String(a.updated) < String(b.updated) ? 1 : -1; }).slice(0, 300);
}
function plotsSave_(u, d) {
  var ring = d.ring; if (!ring || ring.length < 3 || ring.length > 200) throw msg_('حدود القطعة غير صالحة.', 'Invalid plot boundary.');
  var rec = { owner: u.username, name: String(d.name || '').slice(0, 120), ring: JSON.stringify(ring), area: +d.area || 0, lat: +d.lat, lon: +d.lon, radiusKm: +d.radiusKm || 5, updated: now_() };
  return withLock_(function () {
    if (d.id) { var p = find_('Plots', 'id', d.id); if (p && (p.owner === u.username || isStaff_(u))) { delete rec.owner; update_('Plots', 'id', d.id, rec); return { id: d.id }; } }
    rec.id = 'P-' + id_(); rec.created = now_(); append_('Plots', rec); return { id: rec.id };
  });
}
function reportsSave_(u, d) {
  var p = find_('Plots', 'id', d.plotId); if (!p || (p.owner !== u.username && !isStaff_(u))) throw msg_('القطعة غير موجودة.', 'Plot not found.');
  var res = d.results || {}, txt = JSON.stringify(res);
  while (txt.length > 45000 && res.services && res.services.items && res.services.items.length) { res.services.items = res.services.items.slice(0, Math.floor(res.services.items.length * 0.7)); txt = JSON.stringify(res); }
  if (txt.length > 49000) throw msg_('التقرير أكبر من سعة خلية الجدول.', 'The report is larger than a sheet cell can hold.');
  var id = 'R-' + id_();
  withLock_(function () {
    append_('Reports', { id: id, plotId: d.plotId, owner: p.owner, by: u.name || u.username, score: d.score == null ? '' : +d.score, results: txt, notes: String(d.notes || '').slice(0, 4000), radiusKm: +d.radiusKm || '', created: now_() });
    update_('Plots', 'id', d.plotId, { reportId: id, score: d.score == null ? '' : +d.score, updated: now_() });
  });
  return { id: id };
}
function reportsGet_(u, d) {
  var r = find_('Reports', 'id', d.id); if (!r || (r.owner !== u.username && !isStaff_(u))) throw msg_('التقرير غير موجود.', 'Report not found.');
  var p = find_('Plots', 'id', r.plotId) || {};
  return { id: r.id, plotId: r.plotId, by: r.by, score: r.score === '' ? null : +r.score, results: JSON.parse(r.results || '{}'), notes: r.notes, created: r.created,
    plot: { id: p.id, name: p.name, ring: p.ring, area: p.area, lat: p.lat, lon: p.lon, radiusKm: r.radiusKm || p.radiusKm } };
}
function verifyReport_(d) {
  var r = find_('Reports', 'id', String(d.id || '').trim()); if (!r) throw msg_('لا يوجد تقرير بهذا الرقم في سجلات افحص أرضي.', 'There is no report with this number in the Ifhas Ardhi records.');
  var p = find_('Plots', 'id', r.plotId) || {};
  return { id: r.id, plotName: p.name || '', area: p.area || '', score: r.score, created: r.created };
}

/* ------------------------------------------------------------------ lab, field, wells */
function labsSave_(u, d) {
  var id = 'L-' + id_();
  withLock_(function () { append_('Labs', { id: id, plotId: d.plotId || '', owner: u.username, sample: String(d.sample || '').slice(0, 60), depth: d.depth || '', lab: String(d.lab || '').slice(0, 120), date: d.date || '', values: JSON.stringify(d.values || {}), evaluation: JSON.stringify(d.evaluation || []), level: oneOf_(d.level, ['ok', 'warn', 'bad', 'idle']), created: now_() }); });
  return { id: id };
}
function labsList_(u) {
  var names = {}; rows_('Plots').forEach(function (p) { names[p.id] = p.name; });
  return rows_('Labs').filter(function (x) { return isStaff_(u) || x.owner === u.username; }).map(function (x) { x.plotName = names[x.plotId] || ''; return x; })
    .sort(function (a, b) { return String(a.created) < String(b.created) ? 1 : -1; }).slice(0, 200);
}
function fieldRequest_(u, d) {
  var id = 'F-' + id_();
  withLock_(function () { append_('FieldRequests', { id: id, username: u.username, plotId: d.plotId || '', service: oneOf_(d.service, ['gps', 'visit', 'sample', 'resistivity', 'full', 'archive', 'insar', 'tasking']), phone: String(d.phone || '').slice(0, 30), address: String(d.address || '').slice(0, 200), notes: String(d.notes || '').slice(0, 2000), status: 'new', created: now_(), updated: now_() }); });
  return { id: id };
}
function fieldList_(u) { return rows_('FieldRequests').filter(function (x) { return isStaff_(u) || x.username === u.username; }).sort(function (a, b) { return String(a.created) < String(b.created) ? 1 : -1; }).slice(0, 300); }
function wellsAdd_(u, d) {
  var la = +d.lat, lo = +d.lon; if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180) || (la === 0 && lo === 0)) throw msg_('إحداثيات البئر غير صالحة.', 'Invalid well coordinates.');
  var id = 'W-' + id_();
  withLock_(function () { append_('Wells', { id: id, lat: la, lon: lo, depth_m: d.depth_m === '' ? '' : +d.depth_m, water_level_m: d.water_level_m === '' ? '' : +d.water_level_m, quality: String(d.quality || '').slice(0, 80), source: String(d.source || '').slice(0, 160), date: d.date || '', addedBy: u.username, verified: isStaff_(u), created: now_() }); });
  return { id: id };
}
function wellsNear_(d) {
  var la = +d.lat, lo = +d.lon, km = Math.min(50, +d.km || 5);
  return rows_('Wells').filter(function (w) { return dist_(la, lo, +w.lat, +w.lon) <= km * 1000; }).slice(0, 100);
}

/* ------------------------------------------------------------------ field visit form */
function visitSave_(u, d) {
  var p = find_('Plots', 'id', d.plotId); if (!p) throw msg_('احفظ القطعة أولًا.', 'Save the plot first.');
  var id = 'V-' + id_(), txt = JSON.stringify(d.data || {}); if (txt.length > 40000) throw msg_('النموذج أطول من المسموح.', 'The form is too long.');
  withLock_(function () { append_('Visits', { id: id, plotId: d.plotId, date: String(d.date || '').slice(0, 10), visitor: u.name || u.username, data: txt, created: now_() }); });
  return { id: id };
}
function visitList_(u, d) {
  var p = find_('Plots', 'id', d.plotId); if (!p || (p.owner !== u.username && !isStaff_(u))) return [];
  return rows_('Visits').filter(function (x) { return x.plotId === d.plotId; }).map(function (x) { x.data = JSON.parse(x.data || '{}'); return x; }).sort(function (a, b) { return String(a.date) < String(b.date) ? 1 : -1; });
}

/* ------------------------------------------------------------------ historical imagery georeferenced by the team (stored in Google Drive) */
function imageryFolder_() {
  var id = find_('Settings', 'key', 'imagery_folder');
  if (id && id.value) { try { return DriveApp.getFolderById(id.value); } catch (e) {} }
  var f = DriveApp.createFolder('Ifhas Ardhi — historical imagery');
  setSetting_('imagery_folder', f.getId()); return f;
}
function imageryAdd_(u, d) {
  var p = find_('Plots', 'id', d.plotId); if (!p) throw msg_('احفظ القطعة أولًا.', 'Save the plot first.');
  var n = +d.n, s = +d.s, e = +d.e, w = +d.w;
  if (!(n > s && e > w && Math.abs(n) <= 90 && Math.abs(w) <= 180 && n - s < 2 && e - w < 2)) throw msg_('حدود الصورة غير صالحة.', 'Invalid image bounds.');
  var m = /^data:(image\/(jpeg|png));base64,(.+)$/.exec(String(d.image || ''));
  if (!m) throw msg_('الصورة يجب أن تكون JPEG أو PNG.', 'The image must be JPEG or PNG.');
  var bytes = Utilities.base64Decode(m[3]); if (bytes.length > 9 * 1024 * 1024) throw msg_('الصورة أكبر من 9 ميغابايت.', 'The image is larger than 9 MB.');
  var id = 'I-' + id_();
  var file = imageryFolder_().createFile(Utilities.newBlob(bytes, m[1], id + (m[2] === 'png' ? '.png' : '.jpg')));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  withLock_(function () { append_('Imagery', { id: id, plotId: d.plotId, source: String(d.source || '').slice(0, 60), date: String(d.date || '').slice(0, 10), n: n, s: s, e: e, w: w, fileId: file.getId(), note: String(d.note || '').slice(0, 600), status: 'pending', addedBy: u.username, created: now_(), reviewedBy: '' }); });
  return { id: id, fileId: file.getId() };
}
function imageryList_(u, d) {
  var p = find_('Plots', 'id', d.plotId); if (!p || (p.owner !== u.username && !isStaff_(u))) return [];
  return rows_('Imagery').filter(function (x) { return x.plotId === d.plotId; }).sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; });
}
function imageryDelete_(d) {
  var x = find_('Imagery', 'id', d.id); if (!x) return true;
  try { DriveApp.getFileById(x.fileId).setTrashed(true); } catch (e) {}
  withLock_(function () { deleteWhere_('Imagery', function (r) { return r.id === d.id; }); });
  return true;
}

/* ------------------------------------------------------------------ sheet helpers */
function sh_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(name);
  if (!s && SCHEMA[name]) { s = ss.insertSheet(name); s.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]).setFontWeight('bold').setBackground('#0B3D2E').setFontColor('#FFFFFF'); s.setFrozenRows(1); }
  if (!s) throw msg_('الجدول ' + name + ' غير موجود. شغّل setup.', 'Tab ' + name + ' is missing. Run setup.');
  return s;
}
function rows_(name) {
  var s = sh_(name), n = s.getLastRow(); if (n < 2) return [];
  var head = SCHEMA[name], v = s.getRange(2, 1, n - 1, head.length).getValues();
  return v.map(function (r) { var o = {}; head.forEach(function (h, i) { var x = r[i]; o[h] = x instanceof Date ? Utilities.formatDate(x, 'Asia/Baghdad', "yyyy-MM-dd'T'HH:mm:ss") : x; }); return o; });
}
function find_(name, key, val) { if (val == null || val === '') return null; var r = rows_(name); for (var i = 0; i < r.length; i++) if (String(r[i][key]) === String(val)) return r[i]; return null; }
function append_(name, obj) { var head = SCHEMA[name]; sh_(name).appendRow(head.map(function (h) { return obj[h] == null ? '' : obj[h]; })); }
function update_(name, key, val, patch) {
  var s = sh_(name), head = SCHEMA[name], n = s.getLastRow(); if (n < 2) return false;
  var col = head.indexOf(key) + 1, keys = s.getRange(2, col, n - 1, 1).getValues();
  for (var i = 0; i < keys.length; i++) if (String(keys[i][0]) === String(val)) {
    Object.keys(patch).forEach(function (k) { var c = head.indexOf(k); if (c >= 0) s.getRange(i + 2, c + 1).setValue(patch[k]); });
    return true;
  }
  throw msg_('السجل غير موجود.', 'Record not found.');
}
function deleteWhere_(name, fn) { var s = sh_(name), r = rows_(name); for (var i = r.length - 1; i >= 0; i--) if (fn(r[i])) s.deleteRow(i + 2); }
function setSetting_(k, v) { var s = sh_('Settings'), r = rows_('Settings'); for (var i = 0; i < r.length; i++) if (r[i].key === k) { s.getRange(i + 2, 2).setValue(v); return; } s.appendRow([k, v]); }
function log_(user, action, detail) { try { sh_('Log').appendRow([now_(), user, action, String(detail).slice(0, 200)]); } catch (e) {} }
function withLock_(fn) { var l = LockService.getScriptLock(); l.waitLock(20000); try { return fn(); } finally { l.releaseLock(); } }

/* ------------------------------------------------------------------ small helpers */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ok_(data) { return { ok: true, data: data }; }
function err_(code, ar, en) { return { ok: false, code: code, msg_ar: ar, msg_en: en }; }
function msg_(ar, en) { var e = new Error(en); e.userMsg = true; e.ar = ar; e.en = en; return e; }
function now_() { return Utilities.formatDate(new Date(), 'Asia/Baghdad', "yyyy-MM-dd'T'HH:mm:ss"); }
function id_() { return Utilities.formatDate(new Date(), 'Asia/Baghdad', 'yyMMddHHmmss') + Utilities.getUuid().slice(0, 4).toUpperCase(); }
function isTrue_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function oneOf_(v, list) { return list.indexOf(v) >= 0 ? v : list[0]; }
function randomPassword_() { var c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', s = ''; for (var i = 0; i < 12; i++) s += c.charAt(Math.floor(Math.random() * c.length)); return s; }
function dist_(a, b, c, d) { var R = 6371000, r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2), h = x * x + Math.cos(a * r) * Math.cos(c * r) * y * y; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); }

/* ------------------------------------------------------------------ plot monitoring: a daily check for new clear Sentinel-2 images */
function monitorTrigger_() {
  var has = ScriptApp.getProjectTriggers().some(function (tr) { return tr.getHandlerFunction() === 'monitorTick'; });
  if (!has) ScriptApp.newTrigger('monitorTick').timeBased().everyDays(1).atHour(6).create();
}
function monitorSet_(u, d) {
  var p = find_('Plots', 'id', String(d.plotId || ''));
  if (!p) throw msg_('احفظ القطعة أولًا.', 'Save the plot first.');
  if (!isStaff_(u) && p.owner !== u.username) throw msg_('ليست لديك صلاحية لهذه القطعة.', 'You do not have access to this plot.');
  var box = { n: +d.n, s: +d.s, e: +d.e, w: +d.w };
  if (!(box.n > box.s && box.e > box.w && box.n - box.s < 1 && box.e - box.w < 1)) throw msg_('حدود القطعة غير صالحة.', 'Invalid plot bounds.');
  withLock_(function () {
    var cur = find_('Monitor', 'plotId', p.id);
    if (cur) update_('Monitor', 'plotId', p.id, { on: d.on !== false, n: box.n, s: box.s, e: box.e, w: box.w, lastDate: dstr_(cur.lastDate) || String(d.last || '').slice(0, 10) });
    else append_('Monitor', { plotId: p.id, owner: p.owner, n: box.n, s: box.s, e: box.e, w: box.w, on: d.on !== false, lastDate: String(d.last || '').slice(0, 10), newCount: 0, checked: '', created: now_() });
  });
  return true;
}
function dstr_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd') : String(v || '').slice(0, 10); }
function monitorList_(u) { return rows_('Monitor').filter(function (r) { return isStaff_(u) || r.owner === u.username; }).map(function (r) { r.lastDate = dstr_(r.lastDate); return r; }); }
function monitorSeen_(u, d) {
  var r = find_('Monitor', 'plotId', String(d.plotId || '')); if (!r) return false;
  if (!isStaff_(u) && r.owner !== u.username) return false;
  withLock_(function () { update_('Monitor', 'plotId', r.plotId, { newCount: 0 }); });
  return true;
}
/* runs daily (installed by setup): asks the open STAC catalogue for clear Sentinel-2 scenes newer than the last one seen */
function monitorTick() {
  var list = rows_('Monitor').filter(function (r) { return isTrue_(r.on); }), today = new Date();
  list.forEach(function (r) {
    try {
      var since = r.lastDate ? dstr_(r.lastDate) : Utilities.formatDate(new Date(today.getTime() - 30 * 864e5), 'GMT', 'yyyy-MM-dd');
      var body = { collections: ['sentinel-2-l2a'], intersects: { type: 'Polygon', coordinates: [[[+r.w, +r.s], [+r.e, +r.s], [+r.e, +r.n], [+r.w, +r.n], [+r.w, +r.s]]] }, datetime: since + 'T23:59:59Z/' + Utilities.formatDate(today, 'GMT', "yyyy-MM-dd'T'HH:mm:ss'Z'"), limit: 50 };
      var res = UrlFetchApp.fetch('https://planetarycomputer.microsoft.com/api/stac/v1/search', { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) return;
      var f = (JSON.parse(res.getContentText()).features || []).filter(function (it) { return (it.properties['eo:cloud_cover'] || 0) <= 20; });
      var dates = {}; f.forEach(function (it) { dates[String(it.properties.datetime).slice(0, 10)] = 1; });
      var ds = Object.keys(dates).filter(function (x) { return x > since; }).sort();
      var patch = { checked: now_() };
      if (ds.length) { patch.lastDate = ds[ds.length - 1]; patch.newCount = (+r.newCount || 0) + ds.length; }
      withLock_(function () { update_('Monitor', 'plotId', r.plotId, patch); });
    } catch (e) { log_('system', 'monitor', r.plotId + ' ' + e); }
  });
}
