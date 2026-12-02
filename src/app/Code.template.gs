/**
 * SFR Dive Team Gear – Summerville Fire & Rescue Special Operations
 * Google Apps Script backend. Data lives in the Google Sheet this script is attached to.
 * BUILT FILE – edit src/app/Code.template.gs, then run build.py (the cylinder rules are shared with the page).
 *
 * One-time setup: run setup() from the editor (Run ▸ setup), then Deploy ▸ New deployment ▸ Web app.
 * The real cylinder list (with serial numbers) is imported into the Cylinders tab – it is not kept in the public code.
 */

const CYL = 'Cylinders';
const LOG = 'Log';
const CREW = 'Crew';
const ADMINS = 'Admins';
const CYL_HEADERS = ['ID', 'Name', 'Type', 'Color', 'Capacity', 'Mfr', 'Model', 'DOT Spec', 'Service PSI', 'Serial',
  'Last Hydro', 'Last Visual', 'Visual Inspector', 'Inspector #', 'Status', 'Location / Assigned', 'Notes', 'Last Updated', 'Updated By'];
const NCOL = CYL_HEADERS.length; // 19; columns T and U are formula columns (Next Hydro, Next Visual)
const LOG_HEADERS = ['Timestamp', 'Action', 'Cylinder ID', 'Cylinder', 'Serial', 'Result', 'Date Done', 'Done By / Inspector', 'Name', 'Unit', 'Notes'];
const CREW_HEADERS = ['Shift', 'Unit', 'Position', 'Name'];
const ADMIN_HEADERS = ['Name', 'PIN'];
const SEED_ADMINS = ['Chris Savage'];
const API_VERSION = 1;

/* ---------- rules shared with the page (copied in by build.py) ---------- */
/*__SHARED__*/

/* ---------- web app entry ---------- */
function doGet(e) {
  if (e && e.parameter && e.parameter.api) {
    let args = [];
    try { args = JSON.parse(e.parameter.args || '[]'); } catch (x) {}
    return api_(e.parameter.api, args);
  }
  // Opening the script link itself just points to the app (the app lives on GitHub Pages)
  return HtmlService.createHtmlOutput('<p style="font:16px sans-serif">SFR Dive Team app: <a href="https://usar301-sfr.github.io/sfr-dive/" target="_top">usar301-sfr.github.io/sfr-dive</a></p>')
    .setTitle('SFR Dive Team');
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) {}
  return api_(body.fn, Array.isArray(body.args) ? body.args : []);
}
/** Only these server functions can be called from the GitHub page. */
const API_FNS = {
  getData: () => getData(),
  logEntry: (entry) => logEntry(entry),
  adminLogin: (auth) => adminLogin(auth),
  saveCyl: (auth, cyl) => saveCyl(auth, cyl),
  deleteCyl: (auth, id) => deleteCyl(auth, id)
};
function api_(fn, args) {
  let out;
  try {
    if (!Object.prototype.hasOwnProperty.call(API_FNS, fn)) throw new Error('Unknown request');
    out = { result: API_FNS[fn].apply(null, args || []) };
  } catch (err) {
    out = { error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- setup ---------- */
function styleHead_(sh, n) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#21409a').setFontColor('#ffffff');
}
/** Creates the tabs the first time. Safe to run again – it only adds what's missing. */
function setup() {
  const ss = SpreadsheetApp.getActive();
  let cyl = ss.getSheetByName(CYL);
  if (!cyl) cyl = ss.insertSheet(CYL);
  if (cyl.getLastRow() === 0) {
    cyl.getRange(1, 1, 1, NCOL).setValues([CYL_HEADERS]);
    // Next Hydro / Next Visual: worked out by the Sheet from Last Hydro (+5 years) and Last Visual (+12 months)
    cyl.getRange(1, NCOL + 1).setFormula(nextFormula_('K', HYDRO_MONTHS, 'Next Hydro'));
    cyl.getRange(1, NCOL + 2).setFormula(nextFormula_('L', VISUAL_MONTHS, 'Next Visual'));
    cyl.getRange('K:L').setNumberFormat('@');
    cyl.getRange('N:N').setNumberFormat('@');
    styleHead_(cyl, NCOL + 2);
  }
  let log = ss.getSheetByName(LOG);
  if (!log) log = ss.insertSheet(LOG);
  if (log.getLastRow() === 0) { log.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]); log.getRange('G:G').setNumberFormat('@'); styleHead_(log, LOG_HEADERS.length); }
  let crew = ss.getSheetByName(CREW);
  if (!crew) crew = ss.insertSheet(CREW);
  if (crew.getLastRow() === 0) {
    crew.getRange(1, 1, 1, 4).setValues([CREW_HEADERS]);
    const rows = SEED_CREW.map(c => [c.shift, c.unit, c.pos, c.name]);
    crew.getRange(2, 1, rows.length, 4).setValues(rows);
    styleHead_(crew, 4);
  }
  let adm = ss.getSheetByName(ADMINS);
  if (!adm) {
    adm = ss.insertSheet(ADMINS);
    adm.getRange(1, 1, 1, 2).setValues([ADMIN_HEADERS]);
    adm.getRange(2, 1, SEED_ADMINS.length, 2).setValues(SEED_ADMINS.map(n => [n, '']));
    adm.getRange('B:B').setNumberFormat('@');
    styleHead_(adm, 2);
  }
  const first = ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
}
function nextFormula_(col, months, title) {
  const r = col + '2:' + col;
  const d = 'IF(ISNUMBER(' + r + '),' + r + ',DATE(VALUE(REGEXEXTRACT(' + r + '&"","\\d{4}$")),VALUE(REGEXEXTRACT(' + r + '&"","^\\d{1,2}")),1))';
  return '={"' + title + '";ARRAYFORMULA(IF(' + r + '="","",IFERROR(TEXT(EDATE(' + d + ',' + months + '),"MM/yyyy"),"check date")))}';
}

/* ---------- reading ---------- */
function monthText_(v) {
  if (v instanceof Date) return fm({ m: v.getMonth() + 1, y: v.getFullYear() });   // the Sheet turned "06/2024" into a date
  const p = pm(v); return p ? fm(p) : String(v || '').trim();
}
function readCyls_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(CYL);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, NCOL).getValues().filter(r => String(r[0]).trim()).map(r => {
    const c = {};
    CYL_FIELDS.forEach((f, i) => { c[f] = r[i] === null || r[i] === undefined ? '' : r[i]; });
    c.id = String(c.id).trim(); c.label = String(c.label || c.id); c.serial = String(c.serial);
    c.hydro = monthText_(c.hydro); c.visual = monthText_(c.visual); c.inspNo = String(c.inspNo);
    c.status = STATUSES.indexOf(String(c.status).trim()) >= 0 ? String(c.status).trim() : 'In Service';
    c.updated = r[17] instanceof Date ? r[17].toISOString() : String(r[17] || '');
    c.updatedBy = String(r[18] || '');
    return c;
  });
}
function readLog_(limit) {
  const sh = SpreadsheetApp.getActive().getSheetByName(LOG);
  if (!sh) return [];
  const last = sh.getLastRow();
  if (last < 2) return [];
  const n = Math.min(limit || 500, last - 1);
  return sh.getRange(last - n + 1, 1, n, LOG_HEADERS.length).getValues().reverse().map(r => ({
    ts: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), action: String(r[1]), id: String(r[2]), cyl: String(r[3]), serial: String(r[4]),
    result: String(r[5]), date: monthText_(r[6]), by: String(r[7]), name: String(r[8]), unit: String(r[9]), notes: String(r[10])
  }));
}
function readCrew_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(CREW);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().filter(r => String(r[3]).trim())
    .map(r => ({ shift: String(r[0]).trim(), unit: String(r[1]).trim(), pos: String(r[2]).trim(), name: String(r[3]).trim() }));
}
function readAdmins_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(ADMINS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues()
    .filter(r => String(r[0]).trim()).map(r => ({ name: String(r[0]).trim(), pin: String(r[1]).trim() }));
}
/** Everything the page needs in one call. */
function getData() {
  return { cyls: readCyls_(), log: readLog_(500), crew: readCrew_(), admins: readAdmins_().map(a => a.name),
    serverTime: new Date().toISOString(), apiVersion: API_VERSION };
}

/* ---------- writing ---------- */
function clean_(s, max) { return String(s == null ? '' : s).replace(/^[=+\-@]/, "'$&").slice(0, max || 200); }
function cylRow_(c, now, who) {
  return CYL_FIELDS.map(f => f === 'psi' ? c.psi : clean_(c[f], f === 'notes' ? 500 : 120)).concat([now, who]);
}
function logRow_(l) {
  return [new Date(l.ts), l.action, l.id, clean_(l.cyl, 60), clean_(l.serial, 40), clean_(l.result, 40), l.date, clean_(l.by, 80),
    clean_(l.name, 60), clean_(l.unit, 40), clean_(l.notes, 500)];
}
function appendLog_(rows) {
  const sh = SpreadsheetApp.getActive().getSheetByName(LOG);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, LOG_HEADERS.length).setValues(rows.map(logRow_));
}
function findRow_(sh, id) {
  const ids = sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === String(id)) return i + 2;
  return -1;
}
/** History follows a pending cylinder when it gets its permanent ID. */
function renameInLog_(from, to) {
  const sh = SpreadsheetApp.getActive().getSheetByName(LOG);
  if (sh.getLastRow() < 2) return;
  const r = sh.getRange(2, 3, sh.getLastRow() - 1, 1), v = r.getValues();
  if (v.some(x => String(x[0]) === from)) r.setValues(v.map(x => [String(x[0]) === from ? to : x[0]]));
}
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
/** entry = {action, id, name, unit, notes, date:'MM/YYYY', by, byNo, result:'Pass'|'Fail', psi} – same rules as the page (applyEntry). */
function logEntry(entry) {
  if (!entry || !ACT[entry.action] || entry.action === 'ADMIN') throw new Error('Unknown action');
  if (!String(entry.name || '').trim()) throw new Error('Sign in first');
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(CYL);
    const c = readCyls_().find(x => x.id === String(entry.id));
    if (!c) throw new Error('Cylinder not found');
    const e = Object.assign({}, entry, { name: clean_(entry.name, 60), unit: clean_(entry.unit, 40) });
    const now = new Date();
    const row = applyEntry(c, e, now.toISOString());
    const r = findRow_(sh, c.id);
    sh.getRange(r, 1, 1, NCOL).setValues([cylRow_(c, now, c.updatedBy)]);
    appendLog_([row]);
  });
  return getData();
}

/* ---------- admins (PIN in the Admins tab) ---------- */
/** Checks an admin's name + PIN. Locks that name for 15 minutes after 5 wrong tries. */
function auth_(a) {
  const name = String((a && a.name) || '').trim(), pin = String((a && a.pin) || '').trim();
  const cache = CacheService.getScriptCache(), key = 'pinfail_' + name.toLowerCase();
  const fails = Number(cache.get(key) || 0);
  if (fails >= 5) throw new Error('Too many wrong PINs – try again in 15 minutes');
  const ok = readAdmins_().some(r => r.pin && r.name.toLowerCase() === name.toLowerCase() && r.pin === pin);
  if (!ok) { cache.put(key, String(fails + 1), 900); throw new Error('Wrong PIN, or not an admin'); }
  cache.remove(key);
  return name;
}
function adminLogin(a) { auth_(a); return true; }
function saveCyl(a, x) {
  const who = auth_(a);
  const clean = cleanCyl(x || {});
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(CYL);
    const now = new Date(), by = who + ' – Admin';
    const old = x.origId ? readCyls_().find(c => c.id === String(x.origId)) : null;
    if (x.origId && !old) throw new Error('Cylinder not found');
    if (old) {
      keepId(old, clean, id => findRow_(sh, id) > 0);   // the ID can change only while Pending
      const ch = diffCyl(old, clean);
      sh.getRange(findRow_(sh, old.id), 1, 1, NCOL).setValues([cylRow_(clean, now, by)]);
      if (clean.id !== old.id) renameInLog_(old.id, clean.id);
      appendLog_([{ ts: now.toISOString(), action: 'ADMIN', id: clean.id, cyl: clean.label, serial: clean.serial, result: '', date: '', by: '', name: who, unit: 'Admin', notes: 'Edited: ' + (ch || 'no changes') }]);
    } else {
      if (findRow_(sh, clean.id) > 0) throw new Error('That ID is already used');
      sh.getRange(sh.getLastRow() + 1, 1, 1, NCOL).setValues([cylRow_(clean, now, by)]);
      appendLog_([{ ts: now.toISOString(), action: 'ADMIN', id: clean.id, cyl: clean.label, serial: clean.serial, result: '', date: '', by: '', name: who, unit: 'Admin', notes: 'Added cylinder' }]);
    }
  });
  return getData();
}
function deleteCyl(a, id) {
  const who = auth_(a);
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(CYL);
    const c = readCyls_().find(x => x.id === String(id));
    if (!c) throw new Error('Cylinder not found');
    sh.deleteRow(findRow_(sh, c.id));
    appendLog_([{ ts: new Date().toISOString(), action: 'ADMIN', id: c.id, cyl: c.label, serial: c.serial, result: '', date: '', by: '', name: who, unit: 'Admin', notes: 'Removed from the list' }]);
  });
  return getData();
}

const SEED_CREW = /*__CREW__*/;
