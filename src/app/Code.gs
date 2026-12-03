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
const GEAR = 'Gear';
const DIVERS = 'Divers';
const GEAR_HEADERS = ['ID', 'Diver', 'Category', 'Item', 'Make', 'Model', 'Size', 'Serial', 'Owner', 'Issued', 'Last Service', 'Service Every (months)', 'Status', 'Notes', 'Last Updated', 'Updated By'];
const GCOL = GEAR_HEADERS.length; // 16; column Q is a formula column (Next Service)
const DIVER_HEADERS = ['Name', 'Notes'];
const DIVES = 'Dives';
// one row per person per dive; the dive's own fields repeat on each of its rows
const DIVE_HEADERS = ['Dive ID', 'Date', 'Type', 'Incident #', 'Site', 'Water', 'Water Temp (F)', 'Visibility (ft)', 'Current', 'Notes',
  'Person', 'Role', 'Max Depth (ft)', 'Bottom Time (min)', 'Cylinder', 'Start PSI', 'End PSI', 'Logged By', 'Last Updated', 'Updated By'];
const DCOL = DIVE_HEADERS.length; // 20
const SEED_DIVERS = ['Chad Lobo', 'Chris Savage', 'David Hanley', 'Ethan Woods', 'James Maloney', 'Kevin Pool', 'Ryan Howlett'];
const CYL_HEADERS = ['ID', 'Name', 'Type', 'Color', 'Capacity', 'Mfr', 'Model', 'DOT Spec', 'Service PSI', 'Serial',
  'Last Hydro', 'Last Visual', 'Visual Inspector', 'Inspector #', 'Status', 'Location', 'Notes', 'Assigned To', 'Last Updated', 'Updated By'];
const NCOL = CYL_HEADERS.length; // 20; columns U and V are formula columns (Next Hydro, Next Visual)
const LOG_HEADERS = ['Timestamp', 'Action', 'Item ID', 'Item', 'Serial', 'Result', 'Date Done', 'Done By / Inspector', 'Name', 'Unit', 'Notes'];
const CREW_HEADERS = ['Shift', 'Unit', 'Position', 'Name'];
const ADMIN_HEADERS = ['Name', 'PIN'];
const SEED_ADMINS = ['Chris Savage'];
const API_VERSION = 3;


/* ---------- setup (Run ▸ setup – it is the first function in the Run list) ---------- */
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
  let gear = ss.getSheetByName(GEAR);
  if (!gear) gear = ss.insertSheet(GEAR);
  if (gear.getLastRow() === 0) {
    gear.getRange(1, 1, 1, GCOL).setValues([GEAR_HEADERS]);
    gear.getRange(1, GCOL + 1).setFormula(nextSvcFormula_());
    gear.getRange('J:K').setNumberFormat('@');
    gear.getRange('H:H').setNumberFormat('@');
    styleHead_(gear, GCOL + 1);
  }
  let dv = ss.getSheetByName(DIVERS);
  if (!dv) dv = ss.insertSheet(DIVERS);
  if (dv.getLastRow() === 0) {
    dv.getRange(1, 1, 1, 2).setValues([DIVER_HEADERS]);
    dv.getRange(2, 1, SEED_DIVERS.length, 2).setValues(SEED_DIVERS.map(n => [n, '']));
    styleHead_(dv, 2);
  }
  let dives = ss.getSheetByName(DIVES);
  if (!dives) dives = ss.insertSheet(DIVES);
  if (dives.getLastRow() === 0) {
    dives.getRange(1, 1, 1, DCOL).setValues([DIVE_HEADERS]);
    dives.getRange('B:B').setNumberFormat('@');
    dives.getRange('D:D').setNumberFormat('@');
    styleHead_(dives, DCOL);
  }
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
function nextSvcFormula_() {
  const r = 'K2:K';
  const d = 'IF(ISNUMBER(' + r + '),' + r + ',DATE(VALUE(REGEXEXTRACT(' + r + '&"","\\d{4}$")),VALUE(REGEXEXTRACT(' + r + '&"","^\\d{1,2}")),1))';
  return '={"Next Service";ARRAYFORMULA(IF((K2:K="")+(L2:L="")+(M2:M="Retired"),"",IFERROR(TEXT(EDATE(' + d + ',L2:L),"MM/yyyy"),"check date")))}';
}
function nextFormula_(col, months, title) {
  const r = col + '2:' + col;
  const d = 'IF(ISNUMBER(' + r + '),' + r + ',DATE(VALUE(REGEXEXTRACT(' + r + '&"","\\d{4}$")),VALUE(REGEXEXTRACT(' + r + '&"","^\\d{1,2}")),1))';
  return '={"' + title + '";ARRAYFORMULA(IF(' + r + '="","",IFERROR(TEXT(EDATE(' + d + ',' + months + '),"MM/yyyy"),"check date")))}';
}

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
  deleteCyl: (auth, id) => deleteCyl(auth, id),
  gearEntry: (entry) => gearEntry(entry),
  deleteGear: (auth, id) => deleteGear(auth, id),
  saveDiver: (auth, x) => saveDiver(auth, x),
  saveDive: (entry) => saveDive(entry),
  deleteDive: (auth, id) => deleteDive(auth, id)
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
    c.diver = String(c.diver || '').trim();
    c.updated = r[NCOL - 2] instanceof Date ? r[NCOL - 2].toISOString() : String(r[NCOL - 2] || '');
    c.updatedBy = String(r[NCOL - 1] || '');
    return c;
  });
}
function readGear_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(GEAR);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, GCOL).getValues().filter(r => String(r[0]).trim()).map(r => {
    const g = {};
    GEAR_FIELDS.forEach((f, i) => { g[f] = r[i] === null || r[i] === undefined ? '' : String(r[i]).trim(); });
    g.issued = monthText_(r[9]); g.lastSvc = monthText_(r[10]); g.every = r[11] === '' ? '' : Number(r[11]) || '';
    if (GEAR_STATUSES.indexOf(g.status) < 0) g.status = g.diver ? 'In Use' : 'In Stock';
    g.updated = r[GCOL - 2] instanceof Date ? r[GCOL - 2].toISOString() : String(r[GCOL - 2] || '');
    g.updatedBy = String(r[GCOL - 1] || '');
    return g;
  });
}
function readDivers_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(DIVERS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]).trim()).filter(Boolean).sort();
}
function dayText_(v) {
  if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
  return String(v || '').trim();
}
function readDives_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(DIVES);
  if (!sh || sh.getLastRow() < 2) return [];
  const byId = {}, order = [];
  sh.getRange(2, 1, sh.getLastRow() - 1, DCOL).getValues().forEach(r => {
    const id = String(r[0]).trim(); if (!id) return;
    if (!byId[id]) {
      const d = { id: id, date: dayText_(r[1]), type: String(r[2]), incident: String(r[3]), site: String(r[4]), water: String(r[5]),
        temp: r[6] === '' ? '' : Number(r[6]), vis: r[7] === '' ? '' : Number(r[7]), current: String(r[8]), notes: String(r[9]), people: [],
        loggedBy: String(r[17]), updated: r[18] instanceof Date ? r[18].toISOString() : String(r[18] || ''), updatedBy: String(r[19]) };
      byId[id] = d; order.push(id);
    }
    if (String(r[10]).trim()) byId[id].people.push({ diver: String(r[10]).trim(), role: String(r[11]), depth: r[12] === '' ? '' : Number(r[12]),
      bottom: r[13] === '' ? '' : Number(r[13]), cyl: String(r[14]), psiStart: r[15] === '' ? '' : Number(r[15]), psiEnd: r[16] === '' ? '' : Number(r[16]) });
  });
  return order.map(id => byId[id]).reverse();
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
  return { cyls: readCyls_(), gear: readGear_(), divers: readDivers_(), dives: readDives_(), log: readLog_(500), crew: readCrew_(), admins: readAdmins_().map(a => a.name),
    serverTime: new Date().toISOString(), apiVersion: API_VERSION };
}

/* ---------- writing ---------- */
function clean_(s, max) { return String(s == null ? '' : s).replace(/^[=+\-@]/, "'$&").slice(0, max || 200); }
function cylRow_(c, now, who) {
  return CYL_FIELDS.map(f => f === 'psi' ? c.psi : clean_(c[f], f === 'notes' ? 500 : 120)).concat([now, who]);
}
function gearRow_(g, now, who) {
  return GEAR_FIELDS.map(f => f === 'every' ? g.every : clean_(g[f], f === 'notes' ? 500 : 120)).concat([now, who]);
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
    if (entry.action === 'ASSIGN' && entry.diver && readDivers_().indexOf(String(entry.diver)) < 0) throw new Error('Unknown diver');
    const e = Object.assign({}, entry, { name: clean_(entry.name, 60), unit: clean_(entry.unit, 40) });
    const now = new Date();
    const row = applyEntry(c, e, now.toISOString());
    const r = findRow_(sh, c.id);
    sh.getRange(r, 1, 1, NCOL).setValues([cylRow_(c, now, c.updatedBy)]);
    appendLog_([row]);
  });
  return getData();
}

/* ---------- issued gear ---------- */
/** entry = {action:'GADD'|'GEDIT'|'GSVC'|'TURNIN'|'GOOS'|'GRIS'|'GRETIRE'|'GNOTE', id, gear:{…}, name, unit, notes, date, by, result} – same rules as the page (applyGear). */
function gearEntry(entry) {
  if (!entry || String(entry.action || '').charAt(0) !== 'G' && entry.action !== 'TURNIN') throw new Error('Unknown action');
  if (!String(entry.name || '').trim()) throw new Error('Sign in first');
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(GEAR);
    const divers = readDivers_(), now = new Date();
    const e = Object.assign({}, entry, { name: clean_(entry.name, 60), unit: clean_(entry.unit, 40) });
    if (e.action === 'GADD') {
      const g = cleanGear(e.gear || {}, divers);
      g.id = nextGearId(readGear_().map(x => x.id));
      const row = applyGear(g, e, now.toISOString(), divers);
      sh.getRange(sh.getLastRow() + 1, 1, 1, GCOL).setValues([gearRow_(g, now, g.updatedBy)]);
      appendLog_([row]);
    } else {
      const g = readGear_().find(x => x.id === String(e.id));
      if (!g) throw new Error('Item not found');
      const row = applyGear(g, e, now.toISOString(), divers);
      sh.getRange(findRow_(sh, g.id), 1, 1, GCOL).setValues([gearRow_(g, now, g.updatedBy)]);
      appendLog_([row]);
    }
  });
  return getData();
}
/** Admin only – for records entered by mistake. Normal path is Remove (status Retired), which keeps the record. */
function deleteGear(a, id) {
  const who = auth_(a);
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(GEAR);
    const g = readGear_().find(x => x.id === String(id));
    if (!g) throw new Error('Item not found');
    sh.deleteRow(findRow_(sh, g.id));
    appendLog_([{ ts: new Date().toISOString(), action: 'ADMIN', id: g.id, cyl: gearLabel(g), serial: g.serial, result: '', date: '', by: '', name: who, unit: 'Admin', notes: 'Deleted gear record' }]);
  });
  return getData();
}
/** Admin: add a diver ({name}) or take one off the roster ({name, remove:true}). */
function saveDiver(a, x) {
  auth_(a);
  const n = String((x && x.name) || '').trim();
  if (!n) throw new Error('Enter a name');
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(DIVERS), list = readDivers_();
    if (x.remove) {
      if (readGear_().some(g => g.diver === n && g.status !== 'Retired') || readCyls_().some(c => c.diver === n)) throw new Error('Turn in or move their gear and pony first');
      const r = findRow_(sh, n); if (r < 0) throw new Error('Not on the roster');
      sh.deleteRow(r);
    } else {
      if (list.indexOf(n) >= 0) throw new Error('Already on the team');
      sh.getRange(sh.getLastRow() + 1, 1, 1, 2).setValues([[clean_(n, 60), '']]);
    }
  });
  return getData();
}

/* ---------- team dive log ---------- */
function diveRows_(d, now) {
  const head = [d.id, d.date, d.type, clean_(d.incident, 40), clean_(d.site, 120), d.water, d.temp, d.vis, d.current, clean_(d.notes, 1000)];
  return d.people.map(p => head.concat([clean_(p.diver, 60), p.role, p.depth, p.bottom, p.cyl, p.psiStart, p.psiEnd, clean_(d.loggedBy, 100), now, clean_(d.updatedBy, 100)]));
}
/** entry = {dive:{id?, date:'YYYY-MM-DD', type, site, …, people:[…]}, name, unit} – new when dive.id is empty, else replaces that dive's rows. */
function saveDive(entry) {
  if (!entry || !String(entry.name || '').trim()) throw new Error('Sign in first');
  const name = clean_(entry.name, 60), unit = clean_(entry.unit, 40), who = name + (unit ? ' – ' + unit : '');
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(DIVES);
    const all = readDives_(), now = new Date();
    const d = cleanDive(entry.dive || {}, readCyls_().map(c => c.id));
    const id = String((entry.dive && entry.dive.id) || '');
    if (id) {
      const old = all.find(x => x.id === id);
      if (!old) throw new Error('Dive not found');
      d.id = id; d.loggedBy = old.loggedBy; d.updatedBy = who;
      const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
      for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]).trim() === id) sh.deleteRow(i + 2);
      appendLog_([diveLogRow(d, 'DIVEEDIT', name, unit, now.toISOString())]);
    } else {
      d.id = nextDiveId(all.map(x => x.id)); d.loggedBy = who; d.updatedBy = who;
      appendLog_([diveLogRow(d, 'DIVE', name, unit, now.toISOString())]);
    }
    const rows = diveRows_(d, now);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, DCOL).setValues(rows);
  });
  return getData();
}
/** Admin only – for dives entered by mistake. */
function deleteDive(a, id) {
  const who = auth_(a);
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(DIVES);
    const d = readDives_().find(x => x.id === String(id));
    if (!d) throw new Error('Dive not found');
    const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]).trim() === d.id) sh.deleteRow(i + 2);
    appendLog_([diveLogRow(d, 'ADMIN', who, 'Admin', new Date().toISOString(), 'Deleted dive record')]);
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

/* ---------- rules shared with the page (copied in by build.py) ---------- */
const HYDRO_MONTHS = 60;   // DOT-3AL: hydrostatic requalification every 5 years
const VISUAL_MONTHS = 12;  // visual inspection every 12 months (dive-industry / team practice)
const SOON_DAYS = 60;      // "due soon" window
const STATUSES = ['In Service', 'Out of Service', 'Condemned', 'Pending'];  // Pending = held for future inventory, not on the OSHA forms yet
const ACT = {FILL:'Filled', VISUAL:'Visual inspection', HYDRO:'Hydro test', OOS:'Out of service', RIS:'Back in service', NOTE:'Note', ADMIN:'Admin change', ASSIGN:'Assigned',
  GADD:'Gear added', GISSUE:'Gear issued', GEDIT:'Gear edited', GSVC:'Service / inspection', TURNIN:'Turned in', GOOS:'Gear out of service', GRIS:'Gear back in service', GRETIRE:'Gear removed', GNOTE:'Gear note', DIVE:'Dive logged', DIVEEDIT:'Dive edited'};
const ACT_IC = {FILL:'🫧', VISUAL:'🔍', HYDRO:'💧', OOS:'⛔', RIS:'✅', NOTE:'📝', ADMIN:'🛠', ASSIGN:'👤', GADD:'➕', GISSUE:'🎽', GEDIT:'✏️', GSVC:'🔧', TURNIN:'↩️', GOOS:'⛔', GRIS:'✅', GRETIRE:'🗑', GNOTE:'📝', DIVE:'🌊', DIVEEDIT:'✏️'};
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/* ---------- month math: dates are kept as "MM/YYYY" like the tags on the cylinders ---------- */
function pm(s){ const m=/^\s*(\d{1,2})\/(\d{4})\s*$/.exec(String(s||'')); if(!m) return null; const o={m:+m[1], y:+m[2]}; return o.m>=1&&o.m<=12? o : null; }
const fm = o => o? String(o.m).padStart(2,'0')+'/'+o.y : '';
const nice = o => o? MON[o.m-1]+' '+o.y : '—';
function addM(o,n){ const t=o.y*12+(o.m-1)+n; return {y:Math.floor(t/12), m:t%12+1}; }
const endOf = o => new Date(o.y, o.m, 0, 23, 59, 59);            // last day of that month
function today(){ return (typeof S!=='undefined'&&S.now)? new Date(S.now) : new Date(); }
function thisMonth(){ const d=today(); return {m:d.getMonth()+1, y:d.getFullYear()}; }
/* due date = end of the month, N months after the last test */
function due(last, months){ const p=pm(last); if(!p) return {st:'none', next:null, days:null};
  const next=addM(p,months), days=Math.ceil((endOf(next)-today())/864e5);
  return {next, days, st: days<0? 'over' : days<=SOON_DAYS? 'soon' : 'ok'}; }
function cylState(c){ const h=due(c.hydro,HYDRO_MONTHS), v=due(c.visual,VISUAL_MONTHS);
  const st = c.status==='Pending'? 'pend' : c.status!=='In Service'? 'oos' : (h.st==='over'||v.st==='over')? 'over' : (h.st==='soon'||v.st==='soon')? 'soon' : (h.st==='none'||v.st==='none')? 'unk' : 'ok';
  return {h, v, st}; }
const ST_LABEL = {ok:'Current', soon:'Due soon', over:'Overdue', oos:'Out of service', unk:'Dates missing', pend:'Pending'};
function stLabel(c,s){ return s.st==='oos'? c.status : ST_LABEL[s.st]; }
function daysTxt(d){ if(d==null) return ''; if(d<0) return Math.abs(d)+' day'+(Math.abs(d)===1?'':'s')+' overdue'; if(d===0) return 'due today'; if(d<=62) return d+' day'+(d===1?'':'s')+' left'; const m=Math.round(d/30.4); return 'in '+m+' months'; }
/* fill rules: no fill when out of service or hydro out of date (DOT); visual out of date = warning */
function fillBlock(c){ if(c.status!=='In Service') return c.label+' is '+c.status.toLowerCase()+' – do not fill.'; const h=due(c.hydro,HYDRO_MONTHS);
  if(h.st==='over') return 'Hydro test is out of date (was due '+nice(h.next)+') – do not fill until it passes a hydro test.'; if(h.st==='none') return 'No hydro date on file – check the cylinder before filling.'; return ''; }

/* Shared rules for one log entry – same rules as logEntry() in Code.gs. Returns the log row; changes c in place. */
function applyEntry(c, e, now){
  const notes=String(e.notes||'').trim(), by=String(e.by||'').trim(), date=String(e.date||'').trim(), res=e.result==='Fail'?'Fail':'Pass';
  const row={ts:now, action:e.action, id:c.id, cyl:c.label, serial:c.serial, result:'', date:'', by:'', name:e.name, unit:e.unit||'', notes};
  const notFuture = ()=>{ const p=pm(date); if(!p) throw new Error('Pick the month and year it was done'); const t=thisMonth(); if(p.y*12+p.m > t.y*12+t.m) throw new Error('That date is in the future'); };
  if(e.action==='FILL'){ const b=fillBlock(c); if(b) throw new Error(b); row.result=e.psi? String(e.psi)+' psi' : ''; }
  else if(e.action==='VISUAL'){ notFuture(); if(!by) throw new Error('Enter the inspector'); row.result=res; row.date=date; row.by=by+(e.byNo?' #'+e.byNo:'');
    if(res==='Pass'){ c.visual=date; c.insp=by; c.inspNo=String(e.byNo||'').trim(); } else { if(!notes) throw new Error('Say why it failed'); c.status='Out of Service'; } }
  else if(e.action==='HYDRO'){ notFuture(); row.result=res; row.date=date; row.by=by;
    if(res==='Pass') c.hydro=date; else { if(!notes) throw new Error('Say why it failed'); c.status='Condemned'; } }
  else if((e.action==='OOS'||e.action==='RIS')&&c.status==='Pending') throw new Error('Pending cylinders aren’t in service yet – an admin activates them');
  else if(e.action==='OOS'){ if(!notes) throw new Error('Say why it is coming out of service'); if(c.status==='Condemned') throw new Error('Already condemned'); c.status='Out of Service'; }
  else if(e.action==='RIS'){ if(c.status==='Condemned') throw new Error('A condemned cylinder can’t go back in service'); if(due(c.hydro,HYDRO_MONTHS).st==='over') throw new Error('Hydro test is out of date – it needs a passing hydro test first'); c.status='In Service'; }
  else if(e.action==='NOTE'){ if(!notes) throw new Error('Type the note'); }
  else if(e.action==='ASSIGN'){ const to=String(e.diver||'').trim(), was=String(c.diver||''); if(to===was) throw new Error('No change');
    row.result=to? 'to '+to : 'to team pool'; row.notes=[was?'was '+was:'', notes].filter(Boolean).join(' – '); c.diver=to; }
  else throw new Error('Unknown action');
  c.updated=now; c.updatedBy=e.name+(e.unit?' – '+e.unit:'');
  return row;
}

const CYL_FIELDS = ['id','label','type','color','cap','mfr','model','spec','psi','serial','hydro','visual','insp','inspNo','status','loc','notes','diver'];
const CYL_NAMES = {id:'ID',label:'Name',type:'Type',color:'Color',cap:'Capacity',mfr:'Mfr',model:'Model',spec:'DOT spec',psi:'Service PSI',serial:'Serial',hydro:'Last hydro',visual:'Last visual',insp:'Inspector',inspNo:'Inspector #',status:'Status',loc:'Location',notes:'Notes',diver:'Assigned to'};
function cleanCyl(x){ const o={}; CYL_FIELDS.forEach(f=>o[f]=String(x[f]??'').trim()); o.psi=o.psi? Number(o.psi)||o.psi : '';
  if(!o.id) throw new Error('ID is required'); if(!/^[A-Za-z0-9-]{1,12}$/.test(o.id)) throw new Error('ID: letters, numbers and dashes only (e.g. 80-7)');
  if(!o.label) o.label=o.id; if(!STATUSES.includes(o.status)) o.status='In Service';
  ['hydro','visual'].forEach(f=>{ if(o[f]&&!pm(o[f])) throw new Error(CYL_NAMES[f]+': use MM/YYYY'); if(o[f]) o[f]=fm(pm(o[f])); });
  return o; }
function keepId(old, clean, taken){ if(clean.id===old.id) return; if(old.status!=='Pending'){ clean.id=old.id; return; }
  if(taken(clean.id)) throw new Error('That ID is already used'); }
function diffCyl(a,b){ return CYL_FIELDS.filter(f=>String(a[f]??'')!==String(b[f]??'')).map(f=>CYL_NAMES[f]+' '+(a[f]||'—')+' → '+(b[f]||'—')).join('; '); }

/* ---------- issued gear ---------- */
const GEAR_CATS = [['Full-face mask',12],['Regulator',12],['Pony regulator',12],['BCD / harness',12],['Drysuit',12],['Drysuit undergarment',0],['Wetsuit',0],
  ['Hood',0],['Gloves',0],['Boots',0],['Fins',0],['Mask (backup)',0],['Dive computer',0],['Comms unit',0],['Knife / cutting tool',0],['Light',0],
  ['Tether / tending line',0],['Weights / weight harness',0],['Gear bag',0],['Other',0]];   // [category, default service interval in months (0 = none)]
const GEAR_STATUSES = ['In Use','In Stock','Out of Service','Retired'];
const GEAR_FIELDS = ['id','diver','cat','item','make','model','size','serial','owner','issued','lastSvc','every','status','notes'];
const GEAR_NAMES = {id:'ID',diver:'Diver',cat:'Category',item:'Item',make:'Make',model:'Model',size:'Size',serial:'Serial',owner:'Owner',issued:'Issued',lastSvc:'Last service',every:'Service every (months)',status:'Status',notes:'Notes'};
function cleanGear(x, divers){ const o={}; GEAR_FIELDS.forEach(f=>o[f]=String(x[f]??'').trim());
  if(!o.cat) throw new Error('Pick a category'); if(!o.item) o.item=o.cat;
  if(o.diver && divers && divers.indexOf(o.diver)<0) throw new Error('Unknown diver: '+o.diver);
  o.owner = o.owner==='Personal'? 'Personal' : 'Team';
  if(o.owner==='Personal' && !o.diver) throw new Error('Personal gear needs the diver who owns it');
  ['issued','lastSvc'].forEach(f=>{ if(o[f]){ if(!pm(o[f])) throw new Error(GEAR_NAMES[f]+': use MM/YYYY'); o[f]=fm(pm(o[f])); } });
  if(o.every && !/^\d{1,3}$/.test(o.every)) throw new Error('Service every: number of months'); o.every = o.every? Number(o.every) : '';
  if(GEAR_STATUSES.indexOf(o.status)<0) o.status = o.diver? 'In Use' : 'In Stock';
  if(o.status==='In Use' && !o.diver) o.status='In Stock'; if(o.status==='In Stock' && o.diver) o.status='In Use';
  return o; }
function gearDue(g){ return g.every && g.status!=='Retired'? due(g.lastSvc, Number(g.every)) : {st:'na', next:null, days:null}; }
function nextGearId(ids){ let n=0; ids.forEach(i=>{ const m=/^G-(\d+)$/.exec(i); if(m) n=Math.max(n,+m[1]); }); return 'G-'+String(n+1).padStart(4,'0'); }
function gearLabel(g){ return g.item+(g.size?' ('+g.size+')':''); }
/* One gear action – same rules on the phone and in Code.gs. g changes in place (for GADD, g is the new item). Returns the log row. */
function applyGear(g, e, now, divers){
  const notes=String(e.notes||'').trim();
  const row={ts:now, action:e.action, id:g.id, cyl:gearLabel(g), serial:g.serial||'', result:'', date:'', by:'', name:e.name, unit:e.unit||'', notes};
  if(e.action!=='GADD' && e.action!=='GNOTE' && g.status==='Retired') throw new Error('This item was removed from the list');
  if(e.action==='GADD'){ if(g.diver&&g.owner==='Team') row.action='GISSUE'; row.result = g.diver? (g.owner==='Personal'?'Personal – ':'')+g.diver : 'Team stock'; }
  else if(e.action==='GEDIT'){ const n=cleanGear(Object.assign({}, g, e.gear||{}, {id:g.id, status:g.status}), divers);
    const ch=GEAR_FIELDS.filter(f=>String(g[f]??'')!==String(n[f]??'')).map(f=>GEAR_NAMES[f]+' '+(g[f]||'—')+' → '+(n[f]||'—')).join('; ');
    if(!ch) throw new Error('No changes');
    if(n.diver!==g.diver){ row.action = n.diver&&n.owner==='Team'? 'GISSUE' : 'GEDIT'; row.result = n.diver||'Team stock'; }
    Object.assign(g,n); row.cyl=gearLabel(g); row.serial=g.serial; row.notes=[ch,notes].filter(Boolean).join(' – '); }
  else if(e.action==='GSVC'){ const date=String(e.date||'').trim(), p=pm(date); if(!p) throw new Error('Pick the month and year it was done');
    const t=thisMonth(); if(p.y*12+p.m > t.y*12+t.m) throw new Error('That date is in the future');
    const res=e.result==='Fail'?'Fail':'Pass'; row.result=res; row.date=fm(p); row.by=String(e.by||'').trim();
    if(res==='Pass') g.lastSvc=fm(p); else { if(!notes) throw new Error('Say why it failed'); g.status='Out of Service'; } }
  else if(e.action==='TURNIN'){ if(g.owner==='Personal') throw new Error('Personal gear isn’t turned in – use Remove instead'); if(!g.diver) throw new Error('Already in team stock');
    row.result='from '+g.diver; g.diver=''; if(g.status==='In Use') g.status='In Stock'; }
  else if(e.action==='GOOS'){ if(!notes) throw new Error('Say what’s wrong with it'); g.status='Out of Service'; }
  else if(e.action==='GRIS'){ if(g.status!=='Out of Service') throw new Error('It isn’t out of service'); g.status = g.diver? 'In Use' : 'In Stock'; }
  else if(e.action==='GRETIRE'){ if(!notes) throw new Error('Say why (worn out, lost, diver left the team…)'); g.status='Retired'; }
  else if(e.action==='GNOTE'){ if(!notes) throw new Error('Type the note'); }
  else throw new Error('Unknown action');
  g.updated=now; g.updatedBy=e.name+(e.unit?' – '+e.unit:'');
  return row; }

/* ---------- team dive log: one dive = date/site/conditions + a line per person ---------- */
const DIVE_TYPES = ['Training','Call','Recovery','Search','Check-out / skills','Other'];
const DIVE_ROLES = ['Primary diver','Backup diver','90% diver','Tender','Dive supervisor','Safety / EMS','Other'];
const WATER_TYPES = ['Pond / lake','River / creek','Harbor / marsh','Ocean','Pool','Quarry','Other'];
const CURRENTS = ['None','Light','Moderate','Strong'];
const DIVE_FIELDS = ['id','date','type','incident','site','water','temp','vis','current','notes'];
const PERSON_FIELDS = ['diver','role','depth','bottom','cyl','psiStart','psiEnd'];
const inWater = p => p.depth!=='' || p.bottom!=='';
function isoDay(s){ const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s||'').trim()); if(!m) return null; const d=new Date(+m[1], +m[2]-1, +m[3]); return d.getMonth()===+m[2]-1? d : null; }
function numIn(v, lo, hi, name){ const t=String(v??'').trim(); if(t==='') return ''; const n=Number(t); if(!isFinite(n)||n<lo||n>hi) throw new Error(name+': '+lo+'–'+hi); return Math.round(n*10)/10; }
/* checks one dive (on the phone and in Code.gs); cylIds = the cylinder IDs that exist. Returns a clean copy. */
function cleanDive(x, cylIds){
  const o={}; DIVE_FIELDS.forEach(f=>o[f]=String(x[f]??'').trim());
  const d=isoDay(o.date); if(!d) throw new Error('Pick the dive date');
  if(d > today()) throw new Error('That date is in the future');
  if(DIVE_TYPES.indexOf(o.type)<0) throw new Error('Pick the dive type');
  if(!o.site) throw new Error('Enter the site / location');
  if(o.water && WATER_TYPES.indexOf(o.water)<0) o.water='Other';
  if(o.current && CURRENTS.indexOf(o.current)<0) o.current='';
  o.temp=numIn(o.temp,28,110,'Water temp (°F)'); o.vis=numIn(o.vis,0,200,'Visibility (ft)');
  const seen={}; o.people=(x.people||[]).map(p=>{ const q={}; PERSON_FIELDS.forEach(f=>q[f]=String(p[f]??'').trim()); return q; }).filter(q=>q.diver);
  if(!o.people.length) throw new Error('Add at least one person');
  o.people.forEach(q=>{ const k=q.diver.toLowerCase(); if(seen[k]) throw new Error(q.diver+' is listed twice'); seen[k]=1;
    if(DIVE_ROLES.indexOf(q.role)<0) q.role='Other';
    q.depth=numIn(q.depth,0,300,q.diver+' – max depth (ft)'); q.bottom=numIn(q.bottom,0,600,q.diver+' – bottom time (min)');
    q.psiStart=numIn(q.psiStart,0,4500,q.diver+' – start psi'); q.psiEnd=numIn(q.psiEnd,0,4500,q.diver+' – end psi');
    if(q.psiStart!==''&&q.psiEnd!==''&&q.psiEnd>q.psiStart) throw new Error(q.diver+' – end psi is higher than start');
    if(q.cyl && cylIds && cylIds.indexOf(q.cyl)<0) throw new Error(q.diver+' – unknown cylinder '+q.cyl); });
  return o; }
function nextDiveId(ids){ let n=0; ids.forEach(i=>{ const m=/^DV-(\d+)$/.exec(i); if(m) n=Math.max(n,+m[1]); }); return 'DV-'+String(n+1).padStart(4,'0'); }
const diveLabel = d => d.type+' – '+d.site;
function diveSummary(d){ const w=d.people.filter(inWater); return d.people.length+' on scene'+(w.length?', '+w.length+' in the water, max '+Math.max(...w.map(p=>Number(p.depth)||0))+' ft':''); }
function diveLogRow(d, action, name, unit, now, notes){ return {ts:now, action, id:d.id, cyl:diveLabel(d), serial:'', result:d.type, date:'', by:'', name, unit:unit||'', notes:notes||diveSummary(d)}; }


const SEED_CREW = [{"shift":"Staff","unit":"Fire Chief","pos":"Chief","name":"Brent Melcher"},{"shift":"Staff","unit":"Deputy Chief of Operations","pos":"DC","name":"Richie Evangelista"},{"shift":"Staff","unit":"Deputy Chief of Administration","pos":"DC","name":"Tony Failla"},{"shift":"Staff","unit":"Deputy Chief of Training","pos":"DC","name":"Christopher Tennyson"},{"shift":"Staff","unit":"Battalion Chief of EMS","pos":"BC","name":"Jen Jaggers"},{"shift":"Staff","unit":"Special Operations","pos":"Chief","name":"Chris Savage"},{"shift":"Staff","unit":"Training Captain","pos":"CAPT","name":"Johnathan Knapp"},{"shift":"A","unit":"Battalion Chief","pos":"BC","name":"John Kahler"},{"shift":"A","unit":"Eng. 301","pos":"CAPT","name":"Brett Medlock"},{"shift":"A","unit":"Eng. 301","pos":"ENG","name":"Marion Gibbs"},{"shift":"A","unit":"Eng. 301","pos":"FF","name":"William Porter"},{"shift":"A","unit":"Eng. 301","pos":"PFF","name":"Moses Rathbun"},{"shift":"A","unit":"Eng. 302","pos":"CAPT","name":"David Hanley"},{"shift":"A","unit":"Eng. 302","pos":"ENG","name":"Ethen Woods"},{"shift":"A","unit":"Eng. 302","pos":"PFF","name":"Alex (Tommy) Thompson"},{"shift":"A","unit":"Eng. 302","pos":"PFF","name":"Jonathan Marrero"},{"shift":"A","unit":"Eng. 303","pos":"CAPT","name":"Beau Archambeau"},{"shift":"A","unit":"Eng. 303","pos":"ENG","name":"Dusty McLendon"},{"shift":"A","unit":"Eng. 303","pos":"FF","name":"Eric McGee"},{"shift":"A","unit":"Eng. 303","pos":"PFF","name":"Tyler Harp"},{"shift":"A","unit":"Eng. 304","pos":"CAPT","name":"David Fuseler"},{"shift":"A","unit":"Eng. 304","pos":"ENG-TDA","name":"David Bruce"},{"shift":"A","unit":"Eng. 304","pos":"PFF","name":"Alexander Pabrezis"},{"shift":"A","unit":"Eng. 304","pos":"PFF","name":"Nick Quattlebaum"},{"shift":"A","unit":"Eng. 305","pos":"CAPT","name":"Brandon Browder"},{"shift":"A","unit":"Eng. 305","pos":"ENG","name":"Joseph DeRocker"},{"shift":"A","unit":"Eng. 305","pos":"FF","name":"Andi Zuniga"},{"shift":"A","unit":"Eng. 305","pos":"PFF","name":"Luke Gerber"},{"shift":"A","unit":"Eng. 306","pos":"CAPT","name":"Caleb Martin"},{"shift":"A","unit":"Eng. 306","pos":"ENG","name":"Zach Thomas"},{"shift":"A","unit":"Eng. 306","pos":"FF","name":"Logan Brudzinski"},{"shift":"A","unit":"Eng. 306","pos":"PFF","name":"Brandon Smith"},{"shift":"A","unit":"Lad. 301","pos":"CAPT","name":"Jonathan Amrhein"},{"shift":"A","unit":"Lad. 301","pos":"ENG-TDA","name":"Aaron Parry"},{"shift":"A","unit":"Lad. 301","pos":"TD-ETDA","name":"Chris Becker"},{"shift":"A","unit":"Lad. 301","pos":"TD-ENG","name":"Alec Rowe"},{"shift":"A","unit":"Lad. 302","pos":"CAPT","name":"Chad Lobo"},{"shift":"A","unit":"Lad. 302","pos":"ENG-TDA","name":"Trey Burdette"},{"shift":"A","unit":"Lad. 302","pos":"TD-TDA","name":"Parker Warder"},{"shift":"A","unit":"Lad. 302","pos":"TD-E","name":"Alex Brooks"},{"shift":"B","unit":"Battalion Chief","pos":"BC","name":"Andrew Quattlebaum"},{"shift":"B","unit":"Eng. 301","pos":"CAPT","name":"Glen McLendon"},{"shift":"B","unit":"Eng. 301","pos":"ENG","name":"Jalin Strickland"},{"shift":"B","unit":"Eng. 301","pos":"PFF","name":"Carson Hedrick"},{"shift":"B","unit":"Eng. 301","pos":"PFF","name":"Brandon Zuvala"},{"shift":"B","unit":"Eng. 302","pos":"CAPT","name":"Tom Harrell"},{"shift":"B","unit":"Eng. 302","pos":"ENG","name":"Ben Doss"},{"shift":"B","unit":"Eng. 302","pos":"FF","name":"Chandler Ward"},{"shift":"B","unit":"Eng. 302","pos":"FF","name":"AJ Kovacs"},{"shift":"B","unit":"Eng. 303","pos":"CAPT","name":"Ryan Howlett"},{"shift":"B","unit":"Eng. 303","pos":"ENG-TDA","name":"Brandon Bangsund"},{"shift":"B","unit":"Eng. 303","pos":"FF","name":"Sean Doyle"},{"shift":"B","unit":"Eng. 303","pos":"PFF","name":"Devon Johnson"},{"shift":"B","unit":"Eng. 304","pos":"CAPT","name":"Jason Lindner"},{"shift":"B","unit":"Eng. 304","pos":"ENG","name":"Matthew Cavall"},{"shift":"B","unit":"Eng. 304","pos":"TD-E","name":"Alex Baum"},{"shift":"B","unit":"Eng. 304","pos":"PFF","name":"Lucas Smith"},{"shift":"B","unit":"Eng. 305","pos":"CAPT","name":"Michael Hunt"},{"shift":"B","unit":"Eng. 305","pos":"ENG","name":"Michael Garofolo"},{"shift":"B","unit":"Eng. 305","pos":"FF","name":"Shawn Kemp"},{"shift":"B","unit":"Eng. 305","pos":"PFF","name":"Jordan Oliver"},{"shift":"B","unit":"Eng. 306","pos":"CAPT","name":"Connor Warren"},{"shift":"B","unit":"Eng. 306","pos":"TD-E","name":"Eliezer Velez"},{"shift":"B","unit":"Eng. 306","pos":"TD-E","name":"Christian Woods"},{"shift":"B","unit":"Eng. 306","pos":"FF","name":"Richard Rea"},{"shift":"B","unit":"Lad. 301","pos":"CAPT","name":"Kevin Pool"},{"shift":"B","unit":"Lad. 301","pos":"ENG-TDA","name":"Joey Walsh"},{"shift":"B","unit":"Lad. 301","pos":"TD-TDA","name":"Brandon Webber"},{"shift":"B","unit":"Lad. 301","pos":"TM","name":"Jamie Rowe"},{"shift":"B","unit":"Lad. 302","pos":"CAPT","name":"James Chappell"},{"shift":"B","unit":"Lad. 302","pos":"TD-TDAE","name":"Garrett Black"},{"shift":"B","unit":"Lad. 302","pos":"TD-TDA","name":"Wyatt Rowland"},{"shift":"B","unit":"Lad. 302","pos":"PFF","name":"David Bailey"},{"shift":"C","unit":"Battalion Chief","pos":"BC","name":"Phillip Judge"},{"shift":"C","unit":"Eng. 301","pos":"CAPT","name":"Travis Long"},{"shift":"C","unit":"Eng. 301","pos":"ENG","name":"Jason Varella"},{"shift":"C","unit":"Eng. 301","pos":"FF","name":"Ryan Freeland"},{"shift":"C","unit":"Eng. 301","pos":"PFF","name":"Stephen Brandt"},{"shift":"C","unit":"Eng. 302","pos":"CAPT","name":"Cory Merritt"},{"shift":"C","unit":"Eng. 302","pos":"ENG","name":"Oliver McNeil"},{"shift":"C","unit":"Eng. 302","pos":"TD-E","name":"Cecilio Ojeda"},{"shift":"C","unit":"Eng. 302","pos":"PFF","name":"Connor Button"},{"shift":"C","unit":"Eng. 303","pos":"CAPT","name":"Alex Mitchum"},{"shift":"C","unit":"Eng. 303","pos":"ENG","name":"James Kerr-Simmons"},{"shift":"C","unit":"Eng. 303","pos":"PFF","name":"Korvic Giddings"},{"shift":"C","unit":"Eng. 303","pos":"PFF","name":"Michael Sabo"},{"shift":"C","unit":"Eng. 304","pos":"CAPT","name":"Brian McLendon"},{"shift":"C","unit":"Eng. 304","pos":"ENG","name":"Aaron Johnston"},{"shift":"C","unit":"Eng. 304","pos":"PFF","name":"John Kahler IV"},{"shift":"C","unit":"Eng. 304","pos":"PFF","name":"Dillion Johnson"},{"shift":"C","unit":"Eng. 305","pos":"CAPT","name":"TJ Carroll"},{"shift":"C","unit":"Eng. 305","pos":"TD-E","name":"Jerrell Lawrence"},{"shift":"C","unit":"Eng. 305","pos":"PFF","name":"Jackson Callaghan"},{"shift":"C","unit":"Eng. 306","pos":"CAPT","name":"Joey Fougerousse"},{"shift":"C","unit":"Eng. 306","pos":"FF","name":"James Boshell"},{"shift":"C","unit":"Eng. 306","pos":"PFF","name":"Mia Rogers"},{"shift":"C","unit":"Eng. 306","pos":"PFF","name":"Jacquel Winfield"},{"shift":"C","unit":"Lad. 301","pos":"CAPT","name":"James Maloney"},{"shift":"C","unit":"Lad. 301","pos":"ENG-TDA","name":"Henry Black"},{"shift":"C","unit":"Lad. 301","pos":"TD-ETDA","name":"Brock Patterson"},{"shift":"C","unit":"Lad. 301","pos":"FF","name":"Joshua Glick"},{"shift":"C","unit":"Lad. 302","pos":"CAPT","name":"Wesley Specht"},{"shift":"C","unit":"Lad. 302","pos":"ENG-TDA","name":"Joseph Ferraro"},{"shift":"C","unit":"Lad. 302","pos":"TD-ETM","name":"Brandon Banks"},{"shift":"C","unit":"Lad. 302","pos":"FF","name":"Logan Gilder"}];
