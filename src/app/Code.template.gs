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
const FORMS = 'Forms', SETTINGS = 'Settings', FEEDBACK = 'Feedback';
const FB_HEADERS = ['ID', 'Date', 'Name', 'Agency', 'Type', 'Screen', 'Message', 'Device', 'App build', 'Practice copy', 'Status', 'Reply', 'Updated By', 'Updated'];
const FB_TYPES = ['Problem', 'Suggestion', 'Question'], FB_STATUS = ['New', 'Seen', 'Planned', 'Fixed', "Won't fix"];
const FORM_HEADERS = ['Board ID', 'Form ID', 'Kind', 'Updated', 'Updated By', 'Data – shared incident forms, deleted with the board (14 days)'];
const GEAR = 'Gear';
const DIVERS = 'Divers';
const GEAR_HEADERS = ['ID', 'Diver', 'Category', 'Item', 'Make', 'Model', 'Size', 'Serial', 'Owner', 'Issued', 'Last Service', 'Service Every (months)', 'Status', 'Notes', 'Last Updated', 'Updated By'];
const GCOL = GEAR_HEADERS.length; // 16; column Q is a formula column (Next Service)
const GEAR_AG_COL = GCOL + 2;      // R: owning agency (blank = Summerville) – added v13, kept after the formula column so older Sheets keep their columns
const GEAR_LOC_COL = GCOL + 3;     // S: location (not issued), T: last checked, U: checked by – added v26
const GCHECKS = 'Gear Checks';
const GCHECK_HEADERS = ['ID', 'When', 'Kind', 'Diver / Location', 'Checked By', 'Items', 'Here', 'Missing', 'Damaged', 'Details'];
const DIVER_HEADERS = ['Name', 'Notes'];
const PHOTOS = 'Photos';
const PHOTO_HEADERS = ['Photo ID', 'Dive ID', 'Caption', 'File Name', 'Thumbnail ID', 'Added By', 'Added At', 'Drive Link'];
const CARD_FOLDER = 'Certification cards';   // subfolder of PHOTO_FOLDER for cert card photos
const SCAN_PER_DAY = 60;                       // 📷 scans per person per day
const PHOTO_FOLDER = 'SFR Dive Team Photos';   // private to the Dive Team Google account; the app shows photos through this script
const DIVES = 'Dives';
// one row per person per dive (same questions as the SFR Dive Log Google Form); the dive's own fields repeat on each of its rows
const DIVE_HEADERS = ['Dive ID', 'Date', 'Start Time', 'Purpose', 'Goal / Skills', 'Incident #', 'Dive Location', 'Latitude', 'Longitude', 'Water Type', 'Entry',
  'Weather', 'Weather Source', 'Air Temp (F)', 'Water Temp (F)', 'Current (kts)', 'Visibility (ft)', 'Risks Present', 'Water Tested', 'Water Test Results',
  'Previous Water Quality Issues', 'Narrative', 'Certified By', 'Certified At',
  'Person', 'Role', 'Max Depth (ft)', 'Dive Time (min)', 'Surface Interval (min)', 'Primary Cylinder', 'Primary Gas Used (PSI)', 'EGS Cylinder', 'EGS Gas Used (PSI)',
  'Special Equipment', 'Exposure', 'How Exposure Occurred', 'Logged By', 'Last Updated', 'Updated By',
  'Tide', 'Water Temp Source'];   // added 12/3/2026 at the end so a Sheet with dives keeps its columns
const DCOL = DIVE_HEADERS.length; // 41 = 24 dive fields + 12 person fields + 3 + EXTRA_DIVE_FIELDS (2)
const SEED_DIVERS = ['Chad Lobo', 'Chris Savage', 'David Hanley', 'Ethen Woods', 'James Maloney', 'Kevin Pool', 'Ryan Howlett'];
const CYL_HEADERS = ['ID', 'Name', 'Type', 'Color', 'Capacity', 'Mfr', 'Model', 'DOT Spec', 'Service PSI', 'Serial',
  'Last Hydro', 'Last Visual', 'Visual Inspector', 'Inspector #', 'Status', 'Location', 'Notes', 'Assigned To', 'Last Updated', 'Updated By'];
const NCOL = CYL_HEADERS.length; // 20; columns U and V are formula columns (Next Hydro, Next Visual)
const CYL_AG_COL = NCOL + 3;       // W: owning agency (blank = Summerville) – added v13
const LOG_HEADERS = ['Timestamp', 'Action', 'Item ID', 'Item', 'Serial', 'Result', 'Date Done', 'Done By / Inspector', 'Name', 'Unit', 'Notes'];
const CREW_HEADERS = ['Shift', 'Unit', 'Position', 'Name'];
const ADMIN_HEADERS = ['Name', 'PIN'];
const SEED_ADMINS = ['Chris Savage'];
const API_VERSION = 26;   // 26: gear checks + quarterly inventory (saveGearCheck, Gear Checks tab), gear location / last checked (Gear S–U), missing and found gear. 25: team PIN is 6–8 digits and 20 wrong tries in an hour lock it for the whole team (it was per typed name, so a new name each time never locked). 24: testScan() + real error text in scan failures. 23: 23: authorize() for the one-time permission prompt; clearer scan permission message. 22: 22: divers enter their own medical clearance (status only). 21: 21: skills checks, medical clearance (status only), training days, certification verification, per-agency qualification requirements. 20: 20: no silent overwrites on shared boards (op.was), air checks merge, which phones are on a board and when each last synced (seen)
//   // 19: dive board – operational mode (op), supervisor on duty + handoff (sup, supAt, supPend), append-only history (events, timeLog)
//   // 18: ⏱ time corrections on shared boards (a 'fix' may replace or clear a Time In / Time Out stamp); empty boards left off the list and removed after 2 h
//    // 17: 📷 scan a cert card / gear label (scanText, Google Drive text reading) + card photos on cert records · 16: edit a swim test / certification (editQual) · 15: Help & suggestions (Feedback tab) · 14: shared witness/victim forms behind the team PIN (Forms + Settings tabs) · 8: shared dive boards · 9: 4-digit board codes · 10: rename a diver · 11: ERDI certs + swim tests (Quals tab) · 12: cert agency, facility, instructor · 13: owning agency on cylinders (W) and gear (R)
const QUALS = 'Quals';
const QUAL_HEADERS = ['ID', 'Diver', 'Type', 'Certification', 'Cert #', 'Date', 'Expires', 'Result', '500 m swim', '15-min tread', '800 m MSF swim', '100 m tow', 'Evaluator', 'Notes', 'Logged By', 'Logged At', 'Agency', 'Facility', 'Instructor', 'Verified By', 'Verified At', 'Details'];   // Verified By/At + Details added v21   // Agency/Facility/Instructor added v12 (last, so older tabs keep their columns)
const BOARDS = 'Boards';
const BOARD_HEADERS = ['Board ID', 'Updated', 'Rev', 'Type', 'Name', 'Date', 'Location', 'In Water', 'JSON', 'JSON 2', 'JSON 3', 'JSON 4', 'JSON 5', 'JSON 6', 'JSON 7', 'JSON 8', 'Code'];   // Code added in v9 (last, so older tabs keep their columns)
const BOARD_CHUNK = 45000;   // a Sheet cell holds 50,000 characters


/* ---------- setup (Run ▸ setup – it is the first function in the Run list) ---------- */
function styleHead_(sh, n) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#21409a').setFontColor('#ffffff');
}
/** Run ONCE from the Apps Script editor (pick "authorize" ▸ Run ▸ approve) so the web app may call Google services from the server:
    reading card / label photos (Drive text reading), weather and tides (NWS, NOAA). Changes nothing in the Sheet or Drive. */
function authorize() {
  const r = UrlFetchApp.fetch('https://api.weather.gov/', { muteHttpExceptions: true, headers: { 'User-Agent': 'SFR Dive Team app' } });
  DriveApp.getRootFolder().getName();
  try { DocumentApp.getActiveDocument(); } catch (e) {}   // asks for the Docs permission the scan needs
  Logger.log('Permissions OK – web requests answered ' + r.getResponseCode() + '. Now deploy a new version.');
  return 'ok';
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
  if (dives.getLastRow() <= 1) {   // new tab, or an older header with no dives yet
    dives.clear();
    dives.getRange(1, 1, 1, DCOL).setValues([DIVE_HEADERS]);
    dives.getRange('B:C').setNumberFormat('@');
    dives.getRange('F:F').setNumberFormat('@');
    styleHead_(dives, DCOL);
  }
  ensureDiveCols_(dives);
  ensureAgCol_(cyl, CYL_AG_COL); ensureAgCol_(gear, GEAR_AG_COL);
  let photos = ss.getSheetByName(PHOTOS);
  if (!photos) photos = ss.insertSheet(PHOTOS);
  if (photos.getLastRow() === 0) { photos.getRange(1, 1, 1, PHOTO_HEADERS.length).setValues([PHOTO_HEADERS]); styleHead_(photos, PHOTO_HEADERS.length); }
  photoRoot_();   // makes the private Drive folder (and asks for Drive permission) during setup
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
  saveGearCheck: (entry) => saveGearCheck(entry),
  deleteGear: (auth, id) => deleteGear(auth, id),
  saveDiver: (auth, x) => saveDiver(auth, x),
  saveQuals: (entry) => saveQuals(entry),
  deleteQual: (auth, id) => deleteQual(auth, id),
  editQual: (entry) => editQual(entry),
  verifyQual: (auth, id, undo) => verifyQual(auth, id, undo),
  setRequirements: (auth, m) => setRequirements(auth, m),
  saveDive: (entry) => saveDive(entry),
  deleteDive: (auth, id) => deleteDive(auth, id),
  lookupConditions: (lat, lng, whenIso) => lookupConditions(lat, lng, whenIso),
  savePhoto: (entry) => savePhoto(entry),
  getPhoto: (id) => getPhoto(id),
  scanText: (entry) => scanText(entry),
  deletePhoto: (auth, id) => deletePhoto(auth, id),
  boardSync: (id, ops, rev, who, dev) => boardSync(id, ops, rev, who, dev),
  listBoards: () => listBoards(),
  deleteBoard: (id, who) => deleteBoard(id, who),
  findBoard: (code) => findBoard(code),
  formsSync: (id, forms, pin, who) => formsSync(id, forms, pin, who),
  setTeamPin: (auth, pin) => setTeamPin(auth, pin),
  sendFeedback: (fb) => sendFeedback(fb),
  myFeedback: (name) => myFeedback(name),
  listFeedback: (auth) => listFeedback(auth),
  updateFeedback: (auth, id, status, reply) => updateFeedback(auth, id, status, reply)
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
/** Owning-agency column (added v13): makes it and its header if missing. */
function ensureAgCol_(sh, col) {
  if (!sh) return;
  if (sh.getMaxColumns() < col) sh.insertColumnsAfter(sh.getMaxColumns(), col - sh.getMaxColumns());
  const h = sh.getRange(1, col);
  if (String(h.getValue()) !== 'Agency') { h.setValue('Agency').setFontWeight('bold').setBackground('#21409a').setFontColor('#ffffff'); const L = String.fromCharCode(64 + col); sh.getRange(L + ':' + L).setNumberFormat('@'); }
}
function readAgs_(sh, col) {
  if (sh.getMaxColumns() < col || sh.getLastRow() < 2) return [];
  return sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0] || '').trim());
}
function putAg_(sh, row, col, ag) { ensureAgCol_(sh, col); sh.getRange(row, col).setValue(clean_(cleanAg(ag), 40)); }
/** Gear columns added in v26: S Location, T Last Checked, U Checked By (plain text). */
function ensureGearX_(sh) {
  if (sh.getMaxColumns() < GEAR_LOC_COL + 2) sh.insertColumnsAfter(sh.getMaxColumns(), GEAR_LOC_COL + 2 - sh.getMaxColumns());
  if (String(sh.getRange(1, GEAR_LOC_COL).getValue()) !== 'Location') { sh.getRange(1, GEAR_LOC_COL, 1, 3).setValues([['Location', 'Last Checked', 'Checked By']]).setFontWeight('bold').setBackground('#21409a').setFontColor('#ffffff'); sh.getRange('S:U').setNumberFormat('@'); }
}
function readGearX_(sh) { return sh.getMaxColumns() < GEAR_LOC_COL + 2 || sh.getLastRow() < 2 ? [] : sh.getRange(2, GEAR_LOC_COL, sh.getLastRow() - 1, 3).getValues(); }
function putGearLoc_(sh, row, loc) { ensureGearX_(sh); sh.getRange(row, GEAR_LOC_COL).setValue(clean_(loc, 40)); }
function readCyls_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(CYL);
  if (!sh || sh.getLastRow() < 2) return [];
  const ags = readAgs_(sh, CYL_AG_COL);
  return sh.getRange(2, 1, sh.getLastRow() - 1, NCOL).getValues().map((r, i) => [r, ags[i] || '']).filter(x => String(x[0][0]).trim()).map(([r, ag]) => {
    const c = { ag: ag };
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
  const ags = readAgs_(sh, GEAR_AG_COL), xs = readGearX_(sh);
  return sh.getRange(2, 1, sh.getLastRow() - 1, GCOL).getValues().map((r, i) => [r, ags[i] || '', xs[i] || ['', '', '']]).filter(x => String(x[0][0]).trim()).map(([r, ag, x]) => {
    const g = { ag: ag, loc: String(x[0] || '').trim(), seen: x[1] instanceof Date ? x[1].toISOString() : String(x[1] || ''), seenBy: String(x[2] || '') };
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
  const nd = DIVE_FIELDS.length, np = PERSON_FIELDS.length, byId = {}, order = [];
  const val = (f, v, lists) => lists.indexOf(f) >= 0 ? cleanList(v) : (v instanceof Date ? v.toISOString() : (v === null || v === undefined ? '' : v));
  ensureDiveCols_(sh);
  sh.getRange(2, 1, sh.getLastRow() - 1, DCOL).getValues().forEach(r => {
    const id = String(r[0]).trim(); if (!id) return;
    if (!byId[id]) {
      const d = { people: [] };
      DIVE_FIELDS.forEach((f, i) => { d[f] = val(f, r[i], DIVE_LISTS); });
      d.id = id; d.date = dayText_(r[1]); d.time = hmText_(r[2]);
      EXTRA_DIVE_FIELDS.forEach((f, i) => { d[f] = String(r[nd + np + 3 + i] || ''); });
      d.loggedBy = String(r[nd + np]); d.updated = r[nd + np + 1] instanceof Date ? r[nd + np + 1].toISOString() : String(r[nd + np + 1] || ''); d.updatedBy = String(r[nd + np + 2]);
      byId[id] = d; order.push(id);
    }
    if (String(r[nd]).trim()) {
      const p = {};
      PERSON_FIELDS.forEach((f, i) => { p[f] = val(f, r[nd + i], PERSON_LISTS); });
      p.diver = String(p.diver).trim();
      byId[id].people.push(p);
    }
  });
  return order.map(id => byId[id]).reverse();
}
/** Adds columns added since the Dives tab was made (keeps existing dives where they are). */
function ensureDiveCols_(sh) {
  if (sh.getMaxColumns() < DCOL) sh.insertColumnsAfter(sh.getMaxColumns(), DCOL - sh.getMaxColumns());
  const head = sh.getRange(1, 1, 1, DCOL).getValues()[0];
  if (String(head[DCOL - 1]) !== DIVE_HEADERS[DCOL - 1]) { sh.getRange(1, 1, 1, DCOL).setValues([DIVE_HEADERS]); styleHead_(sh, DCOL); }
}
function hmText_(v) {
  if (v instanceof Date) return String(v.getHours()).padStart(2, '0') + ':' + String(v.getMinutes()).padStart(2, '0');
  return String(v || '').trim();
}
function readPhotos_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(PHOTOS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, PHOTO_HEADERS.length).getValues().filter(r => String(r[0]).trim()).map(r => ({
    id: String(r[0]), dive: String(r[1]), caption: String(r[2]), file: String(r[3]), thumb: String(r[4]), by: String(r[5]),
    at: r[6] instanceof Date ? r[6].toISOString() : String(r[6] || '') }));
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
  return { cyls: readCyls_(), gear: readGear_(), divers: readDivers_(), dives: readDives_(), photos: readPhotos_(), quals: readQuals_(), checks: readChecks_(), log: readLog_(500), crew: readCrew_(), admins: readAdmins_().map(a => a.name), teamPinSet: !!teamPin_(), reqs: reqs_(),
    serverTime: new Date().toISOString(), apiVersion: API_VERSION, feedbackNew: feedbackNew_() };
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
    sh.getRange(r, 1, 1, NCOL).setValues([cylRow_(c, now, c.updatedBy)]);   // agency is untouched by log entries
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
      const r = sh.getLastRow() + 1;
      sh.getRange(r, 1, 1, GCOL).setValues([gearRow_(g, now, g.updatedBy)]); putAg_(sh, r, GEAR_AG_COL, g.ag); putGearLoc_(sh, r, g.loc);
      appendLog_([row]);
    } else {
      const g = readGear_().find(x => x.id === String(e.id));
      if (!g) throw new Error('Item not found');
      const row = applyGear(g, e, now.toISOString(), divers);
      const r = findRow_(sh, g.id);
      sh.getRange(r, 1, 1, GCOL).setValues([gearRow_(g, now, g.updatedBy)]); putAg_(sh, r, GEAR_AG_COL, g.ag); putGearLoc_(sh, r, g.loc);
      appendLog_([row]);
    }
  });
  return getData();
}
/** A gear check (weekly, or the quarterly inventory). entry = {cid, at, kind, target, items:[{id, st, note, loc, serial}], name, unit} – rules in applyCheck. */
function saveGearCheck(entry) {
  if (!entry || !String(entry.name || '').trim()) throw new Error('Sign in first');
  withLock_(() => {
    const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(GEAR), cs = ss.getSheetByName(CYL), cid = String(entry.cid || '').slice(0, 40);
    let kt = ss.getSheetByName(GCHECKS);
    if (!kt) { kt = ss.insertSheet(GCHECKS); kt.getRange(1, 1, 1, GCHECK_HEADERS.length).setValues([GCHECK_HEADERS]); kt.getRange('A:J').setNumberFormat('@'); styleHead_(kt, GCHECK_HEADERS.length); }
    if (cid && readChecks_(60).some(c => c.cid === cid)) return;   // the phone sent it twice (the first answer never got back to it)
    const gear = readGear_(), cyls = readCyls_(), now = new Date(), e = Object.assign({}, entry, { name: clean_(entry.name, 60), unit: clean_(entry.unit, 40) }), before = {};
    gear.forEach(g => { before[g.id] = JSON.stringify([GEAR_FIELDS.map(f => g[f]), g.loc]); });
    const r = applyCheck(gear, cyls, e, now.toISOString(), readDivers_()); ensureGearX_(sh);
    const ids = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), 1).getValues().map(x => String(x[0]).trim()), row = {}; ids.forEach((id, i) => { if (id) row[id] = i + 2; });
    const seen = sh.getRange(2, GEAR_LOC_COL, ids.length, 3).getValues();
    r.gear.forEach(id => { const g = gear.find(x => x.id === id), n = row[id]; if (!n) return; seen[n - 2] = [clean_(g.loc, 40), g.seen, clean_(g.seenBy, 60)];
      if (JSON.stringify([GEAR_FIELDS.map(f => g[f]), g.loc]) !== before[id]) sh.getRange(n, 1, 1, GCOL).setValues([gearRow_(g, now, g.updatedBy || e.name)]); });
    sh.getRange(2, GEAR_LOC_COL, ids.length, 3).setValues(seen);   // one write for the whole check
    r.cyls.forEach(id => { const c = cyls.find(x => x.id === id); cs.getRange(findRow_(cs, id), 1, 1, NCOL).setValues([cylRow_(c, now, c.updatedBy)]); });
    if (r.log.length) appendLog_(r.log);
    const k = r.rec, last = kt.getLastRow() > 1 ? kt.getRange(kt.getLastRow(), 1).getValue() : 'K-0', names = l => clean_(l.map(x => x.name + (x.note ? ' (' + x.note + ')' : '')).join('; '), 2000);
    kt.getRange(kt.getLastRow() + 1, 1, 1, GCHECK_HEADERS.length).setValues([['K-' + String((Number(String(last).replace(/\D/g, '')) || 0) + 1).padStart(4, '0'), k.at, k.kind, clean_(k.target, 80), k.by, k.items, k.here, names(k.missing), names(k.damaged), '~' + JSON.stringify({ cid: cid, missing: k.missing, damaged: k.damaged })]]);
  });
  return getData();
}
/** Newest first; about a year and a half of checks is sent to the phones, all of them stay in the Sheet. */
function readChecks_(limit) {
  const sh = SpreadsheetApp.getActive().getSheetByName(GCHECKS); if (!sh || sh.getLastRow() < 2) return [];
  const n = Math.min(limit || 800, sh.getLastRow() - 1);
  return sh.getRange(sh.getLastRow() - n + 1, 1, n, GCHECK_HEADERS.length).getValues().reverse().filter(r => String(r[0]).trim()).map(r => { let d = {}; try { d = JSON.parse(String(r[9]).replace(/^~/, '')); } catch (x) {}
    return { id: String(r[0]), at: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), kind: String(r[2]), target: String(r[3]), by: String(r[4]), items: Number(r[5]) || 0, here: Number(r[6]) || 0, missing: d.missing || [], damaged: d.damaged || [], cid: d.cid || '' }; });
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
    if (x.rename) {   // fix a name everywhere it is used (roster, pony/cylinder assignment, gear, team dive log)
      const to = clean_(String(x.rename).trim(), 60); if (!to) throw new Error('Enter the new name');
      if (list.indexOf(n) < 0) throw new Error('Not on the roster'); if (to !== n && list.indexOf(to) >= 0) throw new Error(to + ' is already on the roster');
      sh.getRange(findRow_(sh, n), 1).setValue(to);
      const fix = (tab, col) => { const t = SpreadsheetApp.getActive().getSheetByName(tab); if (!t || t.getLastRow() < 2) return 0;
        const rg = t.getRange(2, col, t.getLastRow() - 1, 1), v = rg.getValues(); let k = 0;
        const nv = v.map(row => { if (String(row[0]) === n) { k++; return [to]; } return row; }); if (k) rg.setValues(nv); return k; };
      const counts = [fix(CYL, CYL_FIELDS.indexOf('diver') + 1), fix(GEAR, 2), fix(DIVES, DIVE_HEADERS.indexOf('Person') + 1)]; fix(GCHECKS, 4);
      const lg = SpreadsheetApp.getActive().getSheetByName(LOG); lg.getRange(lg.getLastRow() + 1, 1, 1, LOG_HEADERS.length).setValues([logRow_({ ts: new Date().toISOString(), action: 'ADMIN', id: '', cyl: 'Dive Team roster', serial: '', result: '', date: '', by: '',
        name: clean_(a.name, 60), unit: 'Admin', notes: 'Renamed ' + n + ' to ' + to + ' (' + counts[0] + ' cylinder, ' + counts[1] + ' gear, ' + counts[2] + ' dive-log rows)' })]);
    } else if (x.remove) {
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

/* ---------- ERDI certifications & annual swim test ---------- */
function qualSheet_() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(QUALS);
  if (!sh) { sh = ss.insertSheet(QUALS); sh.getRange(1, 1, 1, QUAL_HEADERS.length).setValues([QUAL_HEADERS]); sh.getRange('F:G').setNumberFormat('@'); styleHead_(sh, QUAL_HEADERS.length); }
  else {
    if (String(sh.getRange(1, 17).getValue()) !== 'Agency') sh.getRange(1, 17, 1, 3).setValues([QUAL_HEADERS.slice(16)]).setFontWeight('bold');
    if (String(sh.getRange(1, 20).getValue()) !== 'Verified By') sh.getRange(1, 20, 1, 3).setValues([QUAL_HEADERS.slice(19)]).setFontWeight('bold');
  }
  return sh;
}
function readQuals_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(QUALS); if (!sh || sh.getLastRow() < 2) return [];
  const ev = (v) => { const t = String(v || ''); return { pass: /^pass/i.test(t), time: (t.split('·')[1] || '').trim() }; };
  const kindOf = t => Object.keys(QUAL_TYPES).find(k => QUAL_TYPES[k] === String(t)) || 'CERT';
  const w = Math.min(QUAL_HEADERS.length, sh.getLastColumn());
  return sh.getRange(2, 1, sh.getLastRow() - 1, w).getValues().filter(r => r[0]).map(r => Object.assign({
    id: String(r[0]), diver: String(r[1]), kind: kindOf(r[2]), level: String(r[3]), number: String(r[4]), date: dayText_(r[5]), expires: dayText_(r[6]), result: String(r[7]),
    events: r[2] === 'Swim test' ? { s500: ev(r[8]), tread: ev(r[9]), msf800: ev(r[10]), tow100: ev(r[11]) } : {}, evaluator: String(r[12]), notes: String(r[13]), by: String(r[14]), at: String(r[15]),
    agency: String(r[16] || (/^ERD/.test(String(r[3])) ? 'ERDI' : '')), facility: String(r[17] || ''), instructor: String(r[18] || ''),
    verifiedBy: String(r[19] || ''), verifiedAt: String(r[20] || '') }, details_(r[21])));
}
/* Details column: '~' + JSON (skills check items) – the '~' keeps Sheets from reading it as a formula */
function details_(v) { const t = String(v || ''); if (!t) return {}; try { const o = JSON.parse(t.replace(/^~/, '')); return o && Array.isArray(o.items) ? { items: o.items } : {}; } catch (e) { return {}; } }
function qualRow_(id, q, by, at, ver) {
  const ev = (k) => q.kind === 'SWIM' ? (q.events[k].pass ? 'Pass' : 'Fail') + (q.events[k].time ? ' · ' + q.events[k].time : '') : '';
  return [id, clean_(q.diver, 80), QUAL_TYPES[q.kind], clean_(q.level, 80), clean_(q.number, 40), q.date, q.expires, q.result,
    ev('s500'), ev('tread'), ev('msf800'), ev('tow100'), clean_(q.evaluator, 80), clean_(q.notes, 500), by, at,
    clean_(q.agency, 40), clean_(q.facility, 120), clean_(q.instructor, 120), (ver && ver.by) || '', (ver && ver.at) || '', q.items ? '~' + JSON.stringify({ items: q.items }) : ''];
}
/** entry = {name, unit, quals:[…]} – several divers at once (a swim test session) or one certification. Anyone signed in. */
function saveQuals(entry) {
  const who = clean_(entry && entry.name, 60); if (!who) throw new Error('Sign in first');
  const list = (entry.quals || []).slice(0, 60); if (!list.length) throw new Error('Nothing to save');
  const tz = Session.getScriptTimeZone ? Session.getScriptTimeZone() : 'America/New_York';
  const todayStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const clean = list.map(q => cleanQual(q, todayStr));
  const admin = entry.auth && entry.auth.pin ? auth_(entry.auth) : '';   // an admin's own entries count as verified
  if (!admin && clean.some(q => q.kind === 'MED' && String(q.diver).trim().toLowerCase() !== who.toLowerCase())) throw new Error('Medical clearance is entered by the diver or an admin');   // v22: divers enter their own
  withLock_(() => {
    const sh = qualSheet_(), ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(x => String(x[0])) : [];
    let n = 0; ids.forEach(i => { const m = /^Q-(\d+)$/.exec(i); if (m) n = Math.max(n, +m[1]); });
    const now = new Date().toISOString();
    const rows = clean.map(q => qualRow_('Q-' + String(++n).padStart(4, '0'), q, who, now, admin && q.kind === 'CERT' ? { by: admin, at: now } : null));
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, QUAL_HEADERS.length).setValues(rows);
  });
  return getData();
}
/** entry = {name, auth?, qual:{id, …}} – fix a saved swim test or certification in place (same ID). Admin, or whoever entered it. */
function editQual(entry) {
  const who = clean_(entry && entry.name, 60); if (!who) throw new Error('Sign in first');
  const q0 = (entry && entry.qual) || {}, id = String(q0.id || '');
  const tz = Session.getScriptTimeZone ? Session.getScriptTimeZone() : 'America/New_York';
  const q = cleanQual(q0, Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'));
  let admin = false; if (entry.auth && entry.auth.pin) { auth_(entry.auth); admin = true; }
  if (!admin && q.kind === 'MED' && String(q.diver).trim().toLowerCase() !== who.toLowerCase()) throw new Error('Medical clearance is changed by the diver or an admin');
  withLock_(() => {
    const sh = qualSheet_(), r = findRow_(sh, id); if (r < 0) throw new Error('Record not found – it may have been deleted');
    const row = sh.getRange(r, 1, 1, QUAL_HEADERS.length).getValues()[0], by = String(row[14] || '');
    if (!admin && String(row[2]) === QUAL_TYPES.MED && String(row[1]).trim().toLowerCase() !== who.toLowerCase()) throw new Error('Medical clearance is changed by the diver or an admin');
    const owner = by.replace(/ \(edited.*$/, '').split(' – ')[0].trim().toLowerCase();
    if (!admin && owner !== who.toLowerCase()) throw new Error('Only ' + (by.split(' (')[0] || 'the person who entered it') + ' or an admin can change this record');
    const stamp = Utilities.formatDate(new Date(), tz, 'M/d/yyyy');
    // a changed certification needs verifying again, unless an admin made the change
    const ver = q.kind === 'CERT' ? (admin ? { by: entry.auth.name, at: new Date().toISOString() } : null) : null;
    sh.getRange(r, 1, 1, QUAL_HEADERS.length).setValues([qualRow_(id, q, by.replace(/ \(edited.*$/, '') + ' (edited by ' + who + ' ' + stamp + ')', row[15], ver)]);
  });
  return getData();
}
/** Admin (supervisor) verifies a certification against the card; undo = true takes the verification off. */
function verifyQual(a, id, undo) {
  const who = auth_(a);
  withLock_(() => {
    const sh = qualSheet_(), r = findRow_(sh, String(id)); if (r < 0) throw new Error('Record not found');
    if (String(sh.getRange(r, 3).getValue()) !== QUAL_TYPES.CERT) throw new Error('Only certifications are verified');
    sh.getRange(r, 20, 1, 2).setValues([undo ? ['', ''] : [who, new Date().toISOString()]]);
  });
  return getData();
}
/* ---------- qualification requirements per agency (Settings tab, row "Qualification requirements", JSON) ---------- */
function reqs_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SETTINGS); if (!sh || sh.getLastRow() < 2) return {};
  const r = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues().find(x => String(x[0]).trim().toLowerCase() === 'qualification requirements');
  if (!r) return {}; try { return cleanReqs(JSON.parse(String(r[1]).replace(/^~/, ''))); } catch (e) { return {}; }
}
function setRequirements(a, m) {
  const who = auth_(a), clean = cleanReqs(m);
  withLock_(() => {
    const sh = settingsSheet_(), n = sh.getLastRow();
    const vals = n > 1 ? sh.getRange(2, 1, n - 1, 1).getDisplayValues() : [];
    const k = vals.findIndex(x => String(x[0]).trim().toLowerCase() === 'qualification requirements');
    sh.getRange(k >= 0 ? k + 2 : n + 1, 1, 1, 2).setNumberFormat('@').setValues([['Qualification requirements', '~' + JSON.stringify(clean)]]);
    appendLog_([{ ts: new Date().toISOString(), action: 'ADMIN', id: '', cyl: '', serial: '', result: '', date: '', by: '', name: who, unit: 'Admin', notes: 'Changed qualification requirements (' + (Object.keys(clean).join(', ') || 'defaults') + ')' }]);
  });
  return getData();
}
function deleteQual(a, id) {
  auth_(a);
  withLock_(() => { const sh = qualSheet_(), r = findRow_(sh, String(id)); if (r < 0) throw new Error('Record not found'); sh.deleteRow(r); dropQualPhotos_(String(id)); });
  return getData();
}

/* ---------- team dive log ---------- */
function diveRows_(d, now) {
  const cell = (f, v, lists, max) => lists.indexOf(f) >= 0 ? clean_(v.join(', '), 500) : (typeof v === 'number' ? v : clean_(v, max || 200));
  const head = DIVE_FIELDS.map(f => cell(f, d[f], DIVE_LISTS, f === 'notes' ? 5000 : 200));
  return d.people.map(p => head.concat(PERSON_FIELDS.map(f => cell(f, p[f], PERSON_LISTS, 80)), [clean_(d.loggedBy, 100), now, clean_(d.updatedBy, 100)], EXTRA_DIVE_FIELDS.map(f => clean_(d[f], 300))));
}
/** entry = {dive:{id?, date:'YYYY-MM-DD', type, site, …, people:[…]}, name, unit} – new when dive.id is empty, else replaces that dive's rows. */
function saveDive(entry) {
  if (!entry || !String(entry.name || '').trim()) throw new Error('Sign in first');
  const name = clean_(entry.name, 60), unit = clean_(entry.unit, 40), who = name + (unit ? ' – ' + unit : '');
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(DIVES);
    ensureDiveCols_(sh);
    const all = readDives_(), now = new Date();
    const d = cleanDive(entry.dive || {}, readCyls_().map(c => c.id));
    d.certBy = name; d.certAt = now.toISOString();   // whoever saves certifies it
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
/** Weather (National Weather Service, nearest station reading to the dive time) and a place name (OpenStreetMap) for a GPS point.
 *  Run here, not on the phone: the Weather Service asks for a User-Agent that names the app. whenIso is the dive start as an ISO time. */
const UA = '(SFR Dive Team gear app, https://usar301-sfr.github.io/sfr-dive/)';
function getJson_(url) {
  const r = UrlFetchApp.fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/geo+json, application/json' }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Lookup error ' + r.getResponseCode() + ' from ' + url.split('/')[2]);
  return JSON.parse(r.getContentText());
}
function lookupConditions(lat, lng, whenIso) {
  lat = Number(lat); lng = Number(lng);
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Bad GPS position');
  const out = {}, whenMs = Date.parse(whenIso);
  try {
    if (!isFinite(whenMs)) throw new Error('Set the date and start time first');
    if (Date.now() - whenMs > 7 * 864e5) throw new Error('The Weather Service only keeps 7 days – pick the weather by hand');
    const pt = getJson_('https://api.weather.gov/points/' + lat.toFixed(4) + ',' + lng.toFixed(4));
    const st = getJson_(pt.properties.observationStations);
    const feats = (st.features || []).slice(0, 3);
    for (let i = 0; i < feats.length; i++) {
      const id = feats[i].properties.stationIdentifier;
      const ob = getJson_('https://api.weather.gov/stations/' + id + '/observations?start=' + new Date(whenMs - 2 * 3600e3).toISOString() +
        '&end=' + new Date(Math.min(Date.now(), whenMs + 2 * 3600e3)).toISOString());
      const p = pickObs(ob.features, whenMs);
      if (p) { Object.assign(out, obsToConditions(p, feats[i].properties.name || id)); break; }
    }
    if (!out.wxSource) out.wxError = 'No weather station reading near that time – pick the weather by hand';
  } catch (e) { out.wxError = String((e && e.message) || e); }
  try { Object.assign(out, noaaConditions_(lat, lng, whenMs)); } catch (e) {}
  try {
    const key = 'place_' + lat.toFixed(3) + '_' + lng.toFixed(3), cache = CacheService.getScriptCache(), hit = cache.get(key);
    if (hit !== null) out.place = hit;
    else {
      const r = UrlFetchApp.fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=' + lat + '&lon=' + lng, { headers: { 'User-Agent': UA }, muteHttpExceptions: true });
      if (r.getResponseCode() === 200) { out.place = placeFromOsm(JSON.parse(r.getContentText())); cache.put(key, out.place, 21600); }
    }
  } catch (e) {}
  return out;
}

/* ---------- photos & diagrams ---------- */
function photoRoot_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('PHOTO_ROOT');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = DriveApp.getFoldersByName(PHOTO_FOLDER), f = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
  props.setProperty('PHOTO_ROOT', f.getId());
  return f;
}
function diveFolder_(d) {
  const root = photoRoot_(), it = root.getFolders();
  while (it.hasNext()) { const f = it.next(); if (f.getName().indexOf(d.id + ' ') === 0) return f; }
  return root.createFolder(d.id + ' – ' + d.date + ' – ' + String(d.site).replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60));
}
function jpeg_(b64, name, maxBytes) {
  const s = String(b64 || '').replace(/^data:image\/jpeg;base64,/, '');
  if (!s || s.length > maxBytes * 4 / 3 + 4 || !/^[A-Za-z0-9+/=]+$/.test(s)) throw new Error('That photo is too large or not a JPEG');
  return Utilities.newBlob(Utilities.base64Decode(s), 'image/jpeg', name);
}
/** entry = {dive, name, unit, caption, fileName, data: JPEG data URL (about 1600 px), thumb: JPEG data URL (about 320 px)} */
function savePhoto(entry) {
  if (!entry || !String(entry.name || '').trim()) throw new Error('Sign in first');
  if (entry.qual) return saveQualPhoto_(entry);
  const d = readDives_().find(x => x.id === String(entry.dive));
  if (!d) throw new Error('Dive not found');
  if (readPhotos_().filter(p => p.dive === d.id).length >= 40) throw new Error('This dive already has 40 photos');
  const name = clean_(entry.name, 60), unit = clean_(entry.unit, 40), caption = clean_(entry.caption, 200);
  const file = String(entry.fileName || 'photo.jpg').replace(/[^\w .()-]/g, '_').slice(0, 80);
  const full = jpeg_(entry.data, file, 4e6), thumb = jpeg_(entry.thumb, 'thumb_' + file, 2e5);
  withLock_(() => {
    const folder = diveFolder_(d), f = folder.createFile(full), t = folder.createFile(thumb), now = new Date();
    if (caption) f.setDescription(caption);
    const sh = SpreadsheetApp.getActive().getSheetByName(PHOTOS);
    sh.getRange(sh.getLastRow() + 1, 1, 1, PHOTO_HEADERS.length).setValues([[f.getId(), d.id, caption, file, t.getId(), name + (unit ? ' – ' + unit : ''), now, f.getUrl()]]);
    appendLog_([{ ts: now.toISOString(), action: 'PHOTO', id: d.id, cyl: diveLabel(d), serial: '', result: '', date: '', by: '', name: name, unit: unit, notes: caption || file }]);
  });
  return getData();
}
/** Photo of a certification card, kept with that Quals record (Photos tab, "Dive ID" column = the Q- ID). Anyone signed in. */
function saveQualPhoto_(entry) {
  const q = readQuals_().find(x => x.id === String(entry.qual)); if (!q) throw new Error('Record not found');
  if (readPhotos_().filter(p => p.dive === q.id).length >= 6) throw new Error('This record already has 6 photos');
  const name = clean_(entry.name, 60), unit = clean_(entry.unit, 40), caption = clean_(entry.caption, 200) || ('Card – ' + q.diver + ' – ' + (q.level || 'swim test'));
  const file = (q.id + ' ' + q.diver).replace(/[^\w .()-]/g, '_').slice(0, 70) + '.jpg';
  const full = jpeg_(entry.data, file, 4e6), thumb = jpeg_(entry.thumb, 'thumb_' + file, 2e5);
  withLock_(() => {
    const root = photoRoot_(), it = root.getFoldersByName(CARD_FOLDER), folder = it.hasNext() ? it.next() : root.createFolder(CARD_FOLDER);
    const f = folder.createFile(full), t = folder.createFile(thumb), now = new Date(); f.setDescription(caption);
    const sh = SpreadsheetApp.getActive().getSheetByName(PHOTOS);
    sh.getRange(sh.getLastRow() + 1, 1, 1, PHOTO_HEADERS.length).setValues([[f.getId(), q.id, caption, file, t.getId(), name + (unit ? ' – ' + unit : ''), now, f.getUrl()]]);
  });
  return getData();
}
function dropQualPhotos_(qid) {
  const sh = SpreadsheetApp.getActive().getSheetByName(PHOTOS); if (!sh) return;
  readPhotos_().filter(p => p.dive === qid).forEach(p => { [p.id, p.thumb].forEach(fid => { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {} }); const r = findRow_(sh, p.id); if (r > 0) sh.deleteRow(r); });
}
/** 📷 Scan: reads the words in a photo (cert card, gear label) with Google Drive's built-in text reading in the Dive Team account.
 *  The photo is turned into a temporary Google Doc, its text read, and the Doc deleted right away – nothing is kept and nothing goes outside Google.
 *  entry = {name, data: JPEG data URL}. Returns {text}. The phone picks the fields out of the text and the person checks them before saving. */
function scanText(entry) {
  const who = clean_(entry && entry.name, 60); if (!who) throw new Error('Sign in first');
  const cache = CacheService.getScriptCache(), key = 'scan_' + who.toLowerCase() + '_' + new Date().toISOString().slice(0, 10), n = Number(cache.get(key) || 0);
  if (n >= SCAN_PER_DAY) throw new Error('That’s ' + SCAN_PER_DAY + ' scans today – type the rest in, or try again tomorrow');
  cache.put(key, String(n + 1), 21600);
  return ocrBlob_(jpeg_(entry.data, 'scan.jpg', 4e6));
}
/** Run from the editor to check card scanning end to end: reads a tiny test image with Drive's text reader and logs the exact result. */
function testScan() {
  const png = Utilities.newBlob(Utilities.base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), 'image/png', 'test.png');
  try { ocrBlob_(png); Logger.log('Scan OK – Drive text reading works. Deploy a new version if you changed anything.'); return 'ok'; }
  catch (e) { Logger.log('Scan FAILED: ' + (e.message || e)); throw e; }
}
function ocrBlob_(blob) {
  let id = '', text = '';
  try {
    if (typeof Drive !== 'undefined' && Drive.Files && Drive.Files.create) {   // Drive API service added in the editor (Services ＋ ▸ Drive API, v3)
      id = Drive.Files.create({ name: 'SFR scan (temporary)', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'en', fields: 'id' }).id;
    } else if (typeof Drive !== 'undefined' && Drive.Files && Drive.Files.insert) {   // Drive API service added as v2
      id = Drive.Files.insert({ title: 'SFR scan (temporary)', mimeType: (blob.getContentType && blob.getContentType()) || 'image/jpeg' }, blob, { ocr: true, ocrLanguage: 'en' }).id;
    } else {
      const bd = 'sfrscan' + Date.now(), meta = JSON.stringify({ name: 'SFR scan (temporary)', mimeType: 'application/vnd.google-apps.document' });
      const head = '--' + bd + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + bd + '\r\nContent-Type: ' + ((blob.getContentType && blob.getContentType()) || 'image/jpeg') + '\r\n\r\n';
      const body = Utilities.newBlob(head).getBytes().concat(blob.getBytes(), Utilities.newBlob('\r\n--' + bd + '--').getBytes());
      const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ocrLanguage=en&fields=id', {
        method: 'post', contentType: 'multipart/related; boundary=' + bd, payload: body, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
      if (r.getResponseCode() !== 200) {
        const t = String(r.getContentText());
        if (/has not been used|is disabled|accessNotConfigured|SERVICE_DISABLED/i.test(t)) throw new Error('DRIVE_SERVICE_OFF');
        throw new Error('Drive said ' + r.getResponseCode() + ': ' + t.replace(/\s+/g, ' ').slice(0, 200));
      }
      id = JSON.parse(r.getContentText()).id;
    }
    text = DocumentApp.openById(id).getBody().getText();
  } catch (e) {
    const m = String(e.message || e);
    if (m === 'DRIVE_SERVICE_OFF') throw new Error('Scanning needs the Drive API turned on: in Apps Script click Services ＋ ▸ Drive API ▸ Add, then deploy a new version.');
    if (/You do not have permission to call|Required permissions/i.test(m)) throw new Error('The Apps Script needs a one-time permission: open it, pick authorize in the function list, tap Run and approve, then try again. (' + m.slice(0, 120) + ')');
    throw new Error('Couldn’t read that photo (' + m.slice(0, 200) + '). In Apps Script, run testScan to see more; if it mentions the Drive API, click Services ＋ ▸ Drive API ▸ Add, then deploy a new version.');
  } finally {
    if (id) {   // delete for good (not just the trash); fall back to the trash
      let gone = false; try { gone = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id, { method: 'delete', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getResponseCode() === 204; } catch (e) {}
      if (!gone) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} }
    }
  }
  return { text: String(text || '').slice(0, 8000) };
}
/** Only files listed on the Photos tab are served – never any other file in the account's Drive. */
function getPhoto(id) {
  id = String(id || '');
  if (!readPhotos_().some(p => p.id === id || p.thumb === id)) throw new Error('Photo not found');
  const cache = CacheService.getScriptCache(), hit = cache.get('ph_' + id);
  if (hit) return { mime: 'image/jpeg', data: hit };
  const data = Utilities.base64Encode(DriveApp.getFileById(id).getBlob().getBytes());
  if (data.length < 95000) cache.put('ph_' + id, data, 21600);   // thumbnails
  return { mime: 'image/jpeg', data: data };
}
/** Admin only. Moves the photo and its thumbnail to the Drive trash (Google keeps trash 30 days). */
function deletePhoto(a, id) {
  const who = auth_(a);
  withLock_(() => {
    const p = readPhotos_().find(x => x.id === String(id));
    if (!p) throw new Error('Photo not found');
    [p.id, p.thumb].forEach(fid => { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {} });
    const sh = SpreadsheetApp.getActive().getSheetByName(PHOTOS);
    sh.deleteRow(findRow_(sh, p.id));
    appendLog_([{ ts: new Date().toISOString(), action: 'ADMIN', id: p.dive, cyl: 'Photo', serial: '', result: '', date: '', by: '', name: who, unit: 'Admin', notes: 'Deleted photo ' + (p.caption || p.file) }]);
  });
  return getData();
}

/** NOAA CO-OPS: nearest water-temperature station and tide-prediction station within NOAA_MAX_MI. Station picks are cached per ~0.1° for 6 hours. */
function noaaConditions_(lat, lng, whenMs) {
  const out = {}, cache = CacheService.getScriptCache(), now = Date.now();
  if (!isFinite(whenMs)) return out;
  const near = (type) => {
    const key = 'noaa_' + type + '_' + lat.toFixed(1) + '_' + lng.toFixed(1), hit = cache.get(key);
    if (hit !== null) return hit ? JSON.parse(hit) : null;
    const st = nearestStation(getJson_('https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=' + type), lat, lng, NOAA_MAX_MI);
    cache.put(key, st ? JSON.stringify(st) : '', 21600); return st;
  };
  try {
    const st = near('watertemp');
    if (st) { const w = noaaWaterTemp(getJson_(noaaUrl(st.id, 'water_temperature', whenMs - 90 * 60e3, Math.min(now, whenMs + 90 * 60e3))), whenMs, st); if (w) Object.assign(out, w); }
  } catch (e) {}
  try {
    const st = near('tidepredictions');
    if (st) { const pj = getJson_(noaaUrl(st.id, 'predictions', whenMs - 14 * 3600e3, whenMs + 14 * 3600e3, '&interval=hilo&datum=MLLW')), t = noaaTide(pj, whenMs, st); if (t) out.tide = t; out.tideTimes = noaaTideTimes(pj, whenMs); }
  } catch (e) {}
  return out;
}

/** Admin only – for dives entered by mistake. */
function deleteDive(a, id) {
  const who = auth_(a);
  withLock_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(DIVES);
    const d = readDives_().find(x => x.id === String(id));
    if (!d) throw new Error('Dive not found');
    if (readPhotos_().some(p => p.dive === d.id)) throw new Error('Delete this dive’s photos first');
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
      const r = findRow_(sh, old.id);
      sh.getRange(r, 1, 1, NCOL).setValues([cylRow_(clean, now, by)]); putAg_(sh, r, CYL_AG_COL, clean.ag);
      if (clean.id !== old.id) renameInLog_(old.id, clean.id);
      appendLog_([{ ts: now.toISOString(), action: 'ADMIN', id: clean.id, cyl: clean.label, serial: clean.serial, result: '', date: '', by: '', name: who, unit: 'Admin', notes: 'Edited: ' + (ch || 'no changes') }]);
    } else {
      if (findRow_(sh, clean.id) > 0) throw new Error('That ID is already used');
      const r = sh.getLastRow() + 1;
      sh.getRange(r, 1, 1, NCOL).setValues([cylRow_(clean, now, by)]); putAg_(sh, r, CYL_AG_COL, clean.ag);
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
/* ---------- shared dive boards (on-scene / training dive board shared between phones) ----------
   Only the dive board syncs: divers, tanks, checks, times, PSI, depth, air checks, tags, supervisor.
   Witness/victim forms and divers' vitals never come here (the page strips them, and applyBoardOps refuses vitals). */
function boardSheet_() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(BOARDS);
  if (!sh) { sh = ss.insertSheet(BOARDS); sh.getRange(1, 1, 1, BOARD_HEADERS.length).setValues([BOARD_HEADERS]).setFontWeight('bold'); sh.setFrozenRows(1); }
  else if (String(sh.getRange(1, 17).getValue()) !== 'Code') sh.getRange(1, 17).setValue('Code').setFontWeight('bold');
  return sh;
}
function boardId_(id) { id = String(id || ''); if (!/^p[a-z0-9]{4,30}$/i.test(id)) throw new Error('Bad board'); return id; }
function boardRead_(id) {
  const cache = CacheService.getScriptCache(), hit = cache.get('brd_' + id);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const sh = boardSheet_(), n = sh.getLastRow(); if (n < 2) return null;
  const ids = sh.getRange(2, 1, n - 1, 1).getValues(), k = ids.findIndex(x => String(x[0]) === id); if (k < 0) return null;
  const row = sh.getRange(k + 2, 1, 1, BOARD_HEADERS.length).getValues()[0];
  let board = null; try { board = JSON.parse(row.slice(8, 16).map(x => String(x).replace(/^~/, '')).join('')); } catch (e) { return null; }
  const rec = { rev: Number(row[2]) || 0, board: board, row: k + 2 };
  try { cache.put('brd_' + id, JSON.stringify(rec), 21600); } catch (e) {}
  return rec;
}
function boardWrite_(rec) {
  const sh = boardSheet_(), b = rec.board, json = JSON.stringify(b);
  if (json.length > BOARD_CHUNK * 8) throw new Error('This board is too big to share – start a new one');
  const chunks = []; for (let i = 0; i < 8; i++) { const c = json.slice(i * BOARD_CHUNK, (i + 1) * BOARD_CHUNK); chunks.push(c ? '~' + c : ''); }   // ~ so a chunk never starts with =
  const inW = (b.items || []).filter(i => i.timeIn && !i.timeOut).length;
  const name = b.mode === 'training' ? 'Training' + (b.title ? ' – ' + b.title : '') : (b.caseNo ? 'Case ' + b.caseNo : 'Incident');
  const vals = [b.id, new Date(), rec.rev, b.mode === 'training' ? 'Training' : 'Incident', clean_(name, 120), clean_(b.date, 20), clean_(b.location, 200), inW].concat(chunks).concat([b.code || '']);
  if (!rec.row) { const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues() : []; const k = ids.findIndex(x => String(x[0]) === b.id); rec.row = k >= 0 ? k + 2 : sh.getLastRow() + 1; }
  sh.getRange(rec.row, 1, 1, vals.length).setNumberFormat('@').setValues([vals.map(v => v instanceof Date ? v.toISOString() : String(v))]);
  try { CacheService.getScriptCache().put('brd_' + b.id, JSON.stringify(rec), 21600); } catch (e) {}
}
/** Send this phone's changes (ops) and get the board back. No ops + same rev = nothing changed (fast, no lock). */
/** Which phones are on a board and when each last reached the server (v20) – kept in the script cache, never in the Sheet. */
function boardSeen_(id, who, dev) {
  const c = CacheService.getScriptCache(), k = 'seen_' + id; let m = {}; try { m = JSON.parse(c.get(k) || '{}'); } catch (e) {}
  const now = Date.now(); if (who) m[clean_(dev, 40) || who] = { who: who, t: now };
  Object.keys(m).forEach(x => { if (!(now - m[x].t < 2 * 36e5)) delete m[x]; });
  try { c.put(k, JSON.stringify(m), 21600); } catch (e) {}
  return Object.keys(m).map(d => ({ dev: d, who: m[d].who, t: m[d].t, age: Math.round((now - m[d].t) / 1000) }));   // age = seconds by the server's own clock
}
function boardSync(id, ops, rev, who, dev) {
  id = boardId_(id); ops = Array.isArray(ops) ? ops.slice(0, 400) : []; who = clean_(who, 60);
  const seen = boardSeen_(id, who, dev);
  if (!ops.length) { const cur = boardRead_(id); if (!cur) return { gone: true }; if (Number(rev) === cur.rev) return { rev: cur.rev, same: true, seen: seen }; return { rev: cur.rev, board: cur.board, seen: seen }; }
  if (!who) throw new Error('Sign in first');
  if (JSON.stringify(ops).length > 300000) throw new Error('Too much at once');
  return withLock_(() => {
    CacheService.getScriptCache().remove('brd_' + id);
    const rec = boardRead_(id) || { rev: 0, board: { id: id, items: [] }, row: 0 };
    if (!rec.rev && Number(rev) > 0) return { gone: true };   // it was ended on another phone
    const conflicts = applyBoardOps(rec.board, ops, who);
    if (!/^\d{4}$/.test(String(rec.board.code || ''))) rec.board.code = newBoardCode_();
    rec.rev += 1; rec.board.id = id; boardWrite_(rec);
    return { rev: rec.rev, board: rec.board, conflicts: conflicts, seen: seen };
  });
}
/** A random 4-digit code no other live board is using. */
function newBoardCode_() {
  const sh = boardSheet_(), n = sh.getLastRow(), used = {};
  if (n > 1) sh.getRange(2, 17, n - 1, 1).getValues().forEach(r => { used[String(r[0])] = 1; });
  for (let i = 0; i < 200; i++) { const c = String(1000 + Math.floor(Math.random() * 9000)); if (!used[c]) return c; }
  throw new Error('No free board codes – end some old boards');
}
/** Join with the 4-digit code read out on scene. */
function findBoard(code) {
  code = String(code || '').replace(/\D/g, ''); if (!/^\d{4}$/.test(code)) throw new Error('Enter the 4-digit code');
  const sh = boardSheet_(), n = sh.getLastRow(); if (n < 2) throw new Error('No dive board with that code');
  const rows = sh.getRange(2, 1, n - 1, 17).getValues(), cut = Date.now() - BOARD_DAYS * 864e5;
  const hit = rows.filter(r => String(r[16]) === code && Date.parse(r[1]) > cut).sort((a, b) => String(b[1]).localeCompare(String(a[1])))[0];
  if (!hit) throw new Error('No dive board with that code');
  return { id: String(hit[0]), name: String(hit[4]) };
}
/** Boards changed in the last BOARD_DAYS days, newest first. Older ones are removed. */
function listBoards() {
  const sh = boardSheet_(), n = sh.getLastRow(); if (n < 2) return [];
  const rows = sh.getRange(2, 1, n - 1, 17).getValues(), cut = Date.now() - BOARD_DAYS * 864e5, out = [], old = [];
  rows.forEach((r, i) => { const t = Date.parse(r[1]); if (!(t > cut)) { old.push(i + 2); return; }
    let b = null; try { b = JSON.parse(r.slice(8, 16).map(x => String(x).replace(/^~/, '')).join('')); } catch (e) {}
    const divers = b ? (b.items || []).filter(x => x.kind === 'dive').length : -1;
    // a board with nothing on it isn't a board yet (Chief 12/19/2026): not listed, and removed once it's 2 hours old
    if (b && !divers && !String(b.caseNo || '').trim() && !String(b.title || '').trim() && !String(b.location || '').trim()) { if (Date.now() - t > 2 * 36e5) old.push(i + 2); return; }
    out.push({ id: String(r[0]), code: '', updated: String(r[1]), rev: Number(r[2]) || 0, mode: r[3] === 'Training' ? 'training' : 'incident', name: String(r[4]), date: String(r[5]), location: String(r[6]), inWater: Number(r[7]) || 0, divers: divers }); });
  if (old.length) withLock_(() => { dropForms_(old.map(r => String(rows[r - 2][0]))); old.reverse().forEach(r => sh.deleteRow(r)); });
  return out.sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 30);
}
/** End a board for everyone (refused while a diver is in the water). */
function deleteBoard(id, who) {
  id = boardId_(id); if (!clean_(who, 60)) throw new Error('Sign in first');
  return withLock_(() => {
    CacheService.getScriptCache().remove('brd_' + id);
    const rec = boardRead_(id); if (!rec) return { ok: true };
    if ((rec.board.items || []).some(i => i.timeIn && !i.timeOut)) throw new Error('A diver is still in the water');
    boardSheet_().deleteRow(rec.row); CacheService.getScriptCache().remove('brd_' + id); dropForms_([id]);
    return { ok: true };
  });
}


/* ---------- Help & suggestions (Chief 12/17/2026: three agencies on one app need one place to report problems and suggest fixes) ----------
   Anyone signed in can send; they can see their own and the reply. Admins see them all, set a status and reply. Nothing is emailed. */
function fbSheet_() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(FEEDBACK);
  if (!sh) { sh = ss.insertSheet(FEEDBACK); sh.getRange(1, 1, 1, FB_HEADERS.length).setValues([FB_HEADERS]).setFontWeight('bold').setBackground('#21409a').setFontColor('#ffffff'); sh.setFrozenRows(1); sh.getRange('A:N').setNumberFormat('@'); }
  return sh;
}
function readFb_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(FEEDBACK); if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, FB_HEADERS.length).getDisplayValues().filter(r => String(r[0]).trim()).map(r => ({
    id: r[0], date: r[1], name: r[2], agency: r[3], type: r[4], screen: r[5], message: r[6], device: r[7], build: r[8], practice: r[9],
    status: r[10] || 'New', reply: r[11], updatedBy: r[12], updated: r[13] })).reverse();
}
function feedbackNew_() { try { return readFb_().filter(f => f.status === 'New').length; } catch (e) { return 0; } }
function sendFeedback(fb) {
  fb = fb || {}; const name = clean_(fb.name, 80).trim(), msg = String(fb.message || '').trim();
  if (!name) throw new Error('Sign in first');
  if (msg.length < 3) throw new Error('Say what happened or what you’d like changed');
  const type = FB_TYPES.indexOf(fb.type) >= 0 ? fb.type : 'Suggestion';
  let id;
  withLock_(() => {
    const sh = fbSheet_(), n = sh.getLastRow() - 1;
    const ids = n > 0 ? sh.getRange(2, 1, n, 1).getDisplayValues().map(r => Number(String(r[0]).replace(/\D/g, '')) || 0) : [];
    id = 'F-' + String((ids.length ? Math.max.apply(null, ids) : 0) + 1).padStart(4, '0');
    sh.getRange(sh.getLastRow() + 1, 1, 1, FB_HEADERS.length).setValues([[id, new Date().toISOString(), name, clean_(fb.agency, 60), type,
      clean_(fb.screen, 80), clean_(msg, 2000), clean_(fb.device, 160), clean_(fb.build, 20), fb.practice ? 'Yes' : '', 'New', '', '', '']]);
  });
  return { ok: true, id: id };
}
/** The signed-in person's own reports, with the status and any reply. */
function myFeedback(name) {
  const n = String(name || '').trim().toLowerCase(); if (!n) return [];
  return readFb_().filter(f => f.name.toLowerCase() === n).slice(0, 50).map(f => ({ id: f.id, date: f.date, type: f.type, screen: f.screen, message: f.message, status: f.status, reply: f.reply, updated: f.updated }));
}
function listFeedback(a) { auth_(a); return readFb_(); }
function updateFeedback(a, id, status, reply) {
  const who = auth_(a);
  if (FB_STATUS.indexOf(status) < 0) throw new Error('Pick a status');
  withLock_(() => {
    const sh = fbSheet_(), r = findRow_(sh, id);
    if (r < 0) throw new Error('That report was not found');
    sh.getRange(r, 11, 1, 4).setValues([[status, clean_(reply, 1000), who, new Date().toISOString()]]);
  });
  return readFb_();
}
/* ---------- witness & victim forms shared on an incident board (Chief 12/17/2026) ----------
   Everyone on the board can open them after entering the TEAM PIN (Settings tab, set by an admin). The PIN is checked here on
   every call; 5 wrong tries lock that name for 15 minutes. Rows are removed when the board ends or after BOARD_DAYS (14) days.
   Divers' vitals still never come here. */
function settingsSheet_() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(SETTINGS);
  if (!sh) { sh = ss.insertSheet(SETTINGS); sh.getRange(1, 1, 1, 2).setValues([['Setting', 'Value']]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
const TEAM_PIN_OK = /^\d{6,8}$/, TEAM_TRIES = 20, TEAM_LOCK_SEC = 3600;   // v25
function teamPin_() { const p = teamPinRaw_(); return TEAM_PIN_OK.test(p) ? p : ''; }   // a shorter PIN from before v25 opens nothing
function teamPinRaw_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SETTINGS); if (!sh || sh.getLastRow() < 2) return '';
  const r = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues().find(x => String(x[0]).trim().toLowerCase() === 'team pin');
  return r ? String(r[1]).trim() : '';
}
/** Admin sets (or changes) the team PIN for shared witness/victim forms. */
function setTeamPin(a, pin) {
  const who = auth_(a); pin = String(pin || '').trim();
  if (!TEAM_PIN_OK.test(pin)) throw new Error('The team PIN must be 6 to 8 digits');
  withLock_(() => {
    const sh = settingsSheet_(), n = sh.getLastRow();
    const vals = n > 1 ? sh.getRange(2, 1, n - 1, 1).getDisplayValues() : [];
    const k = vals.findIndex(x => String(x[0]).trim().toLowerCase() === 'team pin');
    const row = k >= 0 ? k + 2 : n + 1;
    sh.getRange(row, 1, 1, 2).setNumberFormat('@').setValues([['Team PIN', pin]]);
    appendLog_([{ ts: new Date().toISOString(), action: 'ADMIN', id: '', cyl: '', serial: '', result: '', date: '', by: '', name: who, unit: 'Admin', notes: 'Changed the team PIN for witness/victim forms' }]);
  });
  CacheService.getScriptCache().remove('teamfail_all');   // a new PIN starts the count over
  return { ok: true };
}
function teamAuth_(pin, who) {
  who = clean_(who, 60); if (!who) throw new Error('Sign in first');
  const tp = teamPin_(); if (!tp) throw new Error(teamPinRaw_() ? 'The team needs a new team PIN (6 to 8 digits) – an admin sets it under Admin ▸ Team PIN' : 'No team PIN yet – an admin sets it under Admin ▸ Team PIN');
  const cache = CacheService.getScriptCache(), key = 'teamfail_' + who.toLowerCase(), fails = Number(cache.get(key) || 0);
  if (fails >= 5) throw new Error('Too many wrong team PINs – try again in 15 minutes');
  // names are typed, not proven, so the whole team also shares one count: guessing under new names runs out too
  if (Number(cache.get('teamfail_all') || 0) >= TEAM_TRIES) throw new Error('Too many wrong team PINs from the whole team – locked for an hour. Forms stay on each phone and share when it ends. An admin can set a new PIN to unlock it now');
  if (String(pin || '').trim() !== tp) {
    cache.put(key, String(fails + 1), 900);
    withLock_(() => cache.put('teamfail_all', String(Number(cache.get('teamfail_all') || 0) + 1), TEAM_LOCK_SEC));
    throw new Error('Wrong team PIN');
  }
  cache.remove(key); return who;
}
function formsSheet_() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(FORMS);
  if (!sh) { sh = ss.insertSheet(FORMS); sh.getRange(1, 1, 1, FORM_HEADERS.length).setValues([FORM_HEADERS]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function dropForms_(ids) {
  const sh = SpreadsheetApp.getActive().getSheetByName(FORMS); if (!sh || sh.getLastRow() < 2 || !ids.length) return;
  const set = {}; ids.forEach(i => { set[String(i)] = 1; });
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (let i = rows.length - 1; i >= 0; i--) if (set[String(rows[i][0])]) sh.deleteRow(i + 2);
}
/** Send this phone's new/changed forms (and removals) for an incident board; get back every form on that board.
    Newest edit of a form wins (by its `upd` time). Needs the team PIN. */
function formsSync(id, forms, pin, who) {
  id = boardId_(id); who = teamAuth_(pin, who);
  forms = Array.isArray(forms) ? forms.slice(0, 60) : [];
  const rec = boardRead_(id); if (!rec) return { gone: true };
  if (rec.board.mode === 'training') throw new Error('Training boards have no witness or victim forms');
  return withLock_(() => {
    const sh = formsSheet_(), n = sh.getLastRow();
    const rows = n > 1 ? sh.getRange(2, 1, n - 1, FORM_HEADERS.length).getDisplayValues() : [];
    const mine = {}; rows.forEach((r, i) => { if (r[0] === id) mine[r[1]] = { row: i + 2, upd: r[3], data: r[5] }; });
    forms.forEach(f => {
      if (!f || typeof f !== 'object') return;
      const fid = String(f.id || ''); if (!/^[a-z0-9_-]{2,40}$/i.test(fid)) return;
      const kind = f.deleted ? 'deleted' : (f.kind === 'witness' || f.kind === 'victim' ? f.kind : ''); if (!kind) return;
      const upd = String(f.upd || ''); if (!/^\d{4}-\d\d-\d\dT/.test(upd)) return;
      const cur = mine[fid]; if (cur && cur.upd >= upd) return;   // the Sheet already has a newer edit
      const o = {}; Object.keys(f).forEach(k => { if (k.charAt(0) !== '_') o[k] = f[k]; });
      const json = JSON.stringify(f.deleted ? { id: fid, deleted: true, upd: upd } : o); if (json.length > 45000) throw new Error('A form is too long to share');
      const vals = [id, fid, kind, upd, who, '~' + json];
      const row = cur ? cur.row : sh.getLastRow() + 1;
      sh.getRange(row, 1, 1, vals.length).setNumberFormat('@').setValues([vals]);
      mine[fid] = { row: row, upd: upd, data: '~' + json };
    });
    const out = []; Object.keys(mine).forEach(k => { try { out.push(JSON.parse(String(mine[k].data).replace(/^~/, ''))); } catch (e) {} });
    return { forms: out };
  });
}

/*__SHARED__*/

const SEED_CREW = /*__CREW__*/;
