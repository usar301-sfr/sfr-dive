// Minimal Google Sheets / Apps Script stand-in to exercise Code.gs. Run from src/app: node tests/gs/gs_mock.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
function makeSheet(name) {
  const sh = { name, data: [], fmt: {}, frozen: 0,
    getLastColumn() { return Math.max(0, ...this.data.map(r => { let n = r.length; while (n && (r[n - 1] === '' || r[n - 1] == null)) n--; return n; })); },
    getLastRow() { let n = this.data.length; while (n && this.data[n - 1].every(v => v === '' || v == null)) n--; return n; },
    getRange(r, c, nr, nc) {
      if (typeof r === 'string') return { setNumberFormat: f => { sh.fmt[r] = f; return this; } };
      nr = nr || 1; nc = nc || 1; const s = this;
      const ensure = () => { while (s.data.length < r + nr - 1) s.data.push([]); };
      const rng = {
        setValues(v) { ensure(); v.forEach((row, i) => row.forEach((x, j) => { s.data[r - 1 + i][c - 1 + j] = x; })); return rng; },
        getValues() { return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const row = s.data[r - 1 + i] || []; const v = row[c - 1 + j]; return v === undefined ? '' : v; })); },
        getValue() { return rng.getValues()[0][0]; },
        getDisplayValues() { return rng.getValues().map(row => row.map(v => String(v))); },
        setFormula(f) { ensure(); s.data[r - 1][c - 1] = f; return rng; },
        setValue(v) { ensure(); s.data[r - 1][c - 1] = v; return rng; },
        setNumberFormat() { return rng; }, setFontWeight() { return rng; }, setBackground() { return rng; }, setFontColor() { return rng; }
      };
      return rng;
    },
    setFrozenRows(n) { this.frozen = n; }, deleteRow(r) { this.data.splice(r - 1, 1); }, clear() { this.data = []; },
    getMaxColumns() { return Math.max(26, ...this.data.map(r => r.length)); }, insertColumnsAfter() {}
  };
  return sh;
}
const sheets = [makeSheet('Sheet1')];
const ss = { getSheetByName: n => sheets.find(s => s.name === n) || null, insertSheet: n => { const s = makeSheet(n); sheets.push(s); return s; },
  getSheets: () => sheets, deleteSheet: s => sheets.splice(sheets.indexOf(s), 1) };
const cache = {};
const fetchLog = []; let fetchRoutes = () => null;
// Drive / Utilities / Properties stand-ins
const drive = { files: {}, folders: {}, n: 0 }, props = {};
function mkFolder(name, parent) { const id = 'fo' + (++drive.n); const f = { id, name, parent, trashed: false,
  getId: () => id, getName: () => f.name, isTrashed: () => f.trashed,
  getFolders: () => { const l = Object.values(drive.folders).filter(x => x.parent === id); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; },
  getFoldersByName: (n) => { const l = Object.values(drive.folders).filter(x => x.parent === id && x.name === n); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; },
  createFolder: (n) => mkFolder(n, id),
  createFile: (blob) => { const fid = 'fi' + (++drive.n); const file = { id: fid, blob, parent: id, trashed: false, desc: '', getId: () => fid, getUrl: () => 'https://drive.google.com/file/d/' + fid,
    setDescription: (d) => { file.desc = d; }, setTrashed: (t) => { file.trashed = t; }, getBlob: () => file.blob }; drive.files[fid] = file; return file; } };
  drive.folders[id] = f; return f; }
const ctx = { console, Date, JSON, Math, String, Number, Object, Array, RegExp, Error,
  SpreadsheetApp: { getActive: () => ss },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
  HtmlService: {},
  DriveApp: { getFolderById: (id) => { if (!drive.folders[id]) throw new Error('no folder'); return drive.folders[id]; },
    getFoldersByName: (n) => { const l = Object.values(drive.folders).filter(f => f.name === n && !f.parent); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; },
    createFolder: (n) => mkFolder(n, null), getFileById: (id) => { if (!drive.files[id]) throw new Error('no file'); return drive.files[id]; } },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  Session: { getScriptTimeZone: () => 'America/New_York' },
  ScriptApp: { getOAuthToken: () => 'tok' },
  DocumentApp: { openById: (id) => { if (id !== 'ocr1') throw new Error('no doc'); return { getBody: () => ({ getText: () => 'ERD II Diver Technician\nCert #: 555' }) }; } },
  Utilities: { formatDate: (d, tz, f) => new Date(d.getTime() - 5 * 3600e3).toISOString().slice(0, 10), base64Decode: (s) => Array.from(Buffer.from(s, 'base64')), base64Encode: (b) => Buffer.from(b).toString('base64'),
    newBlob: (bytes, mime, name) => ({ bytes, mime, name, getBytes: () => bytes }) },
  UrlFetchApp: { fetch: (url, opt) => { fetchLog.push({ url, ua: opt && opt.headers && opt.headers['User-Agent'] }); const j = fetchRoutes(url);
    return { getResponseCode: () => (j && j.__code) || (j ? 200 : 404), getContentText: () => JSON.stringify(j || {}) }; } } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Code.gs', 'utf8') + '\nthis.__t={setup,getData,logEntry,adminLogin,saveCyl,deleteCyl,api_,readCyls_,gearEntry,deleteGear,saveDiver,saveDive,deleteDive,lookupConditions,savePhoto,getPhoto,deletePhoto,boardSync,listBoards,deleteBoard,boardDiff,boardOf,findBoard,saveQuals,deleteQual,editQual,verifyQual,setRequirements,scanText,formsSync,setTeamPin,sendFeedback,myFeedback,listFeedback,updateFeedback,saveGearCheck};', ctx);
const G = ctx.__t, cyl = () => ss.getSheetByName('Cylinders');
const err = (f, re) => { try { f(); } catch (e) { assert.match(e.message, re); return; } assert.fail('expected error ' + re); };

G.setup();
assert.deepStrictEqual(sheets.map(s => s.name), ['Cylinders', 'Log', 'Gear', 'Divers', 'Dives', 'Photos', 'Crew', 'Admins']);
assert.match(cyl().data[0][20], /Next Hydro/); assert.match(cyl().data[0][21], /Next Visual/);
assert.match(ss.getSheetByName('Gear').data[0][16], /Next Service/);
assert.ok(ss.getSheetByName('Crew').getLastRow() > 50);
// simulate the CSV import: one row where the Sheet turned "06/2024" into a real date
const pony = ['P-1', 'Pony #1', 'Pony', 'Black', '19 cu ft', 'Catalina', 'S19', 'DOT-3AL 3000', 3000, 'TEST-P1', '09/2022', '04/2026', 'David Hanley', '1234567', 'In Service', '', '', '', '', ''];
const p80 = ['80-1', '80 #1', 'Primary', 'Yellow', '80 cu ft', 'Catalina', 'S80', 'DOT-3AL 3000', 3000, 'TEST-801', new Date(2024, 5, 1), '04/2026', 'David Hanley', '1234567', 'In Service', '', '', '', '', ''];
cyl().getRange(2, 1, 2, 20).setValues([pony, p80]);
ss.getSheetByName('Admins').getRange(2, 2).setValue('4321');
let d = G.getData();
assert.strictEqual(d.cyls.length, 2); assert.strictEqual(d.cyls[1].hydro, '06/2024'); assert.strictEqual(d.admins[0], 'Chris Savage');
// fill + visual pass
d = G.logEntry({ action: 'FILL', id: '80-1', name: 'Chris Savage', unit: 'Special Operations', psi: '2950' });
assert.strictEqual(d.log[0].action, 'FILL'); assert.strictEqual(d.log[0].result, '2950 psi');
const nowM = new Date(); const mm = String(nowM.getMonth() + 1).padStart(2, '0') + '/' + nowM.getFullYear();
d = G.logEntry({ action: 'VISUAL', id: '80-1', name: 'Chris Savage', date: mm, by: 'David Hanley', byNo: '1234567', result: 'Pass' });
assert.strictEqual(d.cyls[1].visual, mm); assert.strictEqual(cyl().data[2][11], mm);
// future date and missing inspector are refused
err(() => G.logEntry({ action: 'VISUAL', id: '80-1', name: 'X', date: '01/' + (nowM.getFullYear() + 1), by: 'Y' }), /future/);
err(() => G.logEntry({ action: 'VISUAL', id: '80-1', name: 'X', date: mm, by: '' }), /inspector/);
err(() => G.logEntry({ action: 'FILL', id: '80-1' }), /Sign in/);
err(() => G.logEntry({ action: 'ADMIN', id: '80-1', name: 'X' }), /Unknown/);
// out of service needs a reason; blocks fills; back in service
err(() => G.logEntry({ action: 'OOS', id: 'P-1', name: 'X' }), /why/);
G.logEntry({ action: 'OOS', id: 'P-1', name: 'X', notes: 'O-ring' });
err(() => G.logEntry({ action: 'FILL', id: 'P-1', name: 'X' }), /do not fill/);
d = G.logEntry({ action: 'RIS', id: 'P-1', name: 'X' }); assert.strictEqual(d.cyls[0].status, 'In Service');
// failed hydro condemns; can't come back
d = G.logEntry({ action: 'HYDRO', id: 'P-1', name: 'X', date: mm, result: 'Fail', notes: 'Permanent expansion' });
assert.strictEqual(d.cyls[0].status, 'Condemned');
err(() => G.logEntry({ action: 'RIS', id: 'P-1', name: 'X' }), /condemned/);
// formula injection is neutralised
G.logEntry({ action: 'NOTE', id: '80-1', name: '=HYPERLINK("x")', notes: '+cmd' });
const lr = ss.getSheetByName('Log').data.at(-1); assert.ok(String(lr[8]).startsWith("'=")); assert.ok(String(lr[10]).startsWith("'+"));
// admin
err(() => G.adminLogin({ name: 'Chris Savage', pin: '0000' }), /Wrong PIN/);
assert.strictEqual(G.adminLogin({ name: 'chris savage', pin: '4321' }), true);
const A = { name: 'Chris Savage', pin: '4321' };
d = G.saveCyl(A, { id: '80-7', label: '80 #7', type: 'Primary', serial: 'NEW1', hydro: '1/2025', visual: '04/2026', status: 'In Service' });
assert.strictEqual(d.cyls.length, 3); assert.strictEqual(d.cyls[2].hydro, '01/2025');
err(() => G.saveCyl(A, { id: '80-7', label: 'dup' }), /already used/);
err(() => G.saveCyl(A, { id: '80 7' }), /letters, numbers/);
d = G.saveCyl(A, Object.assign({}, d.cyls[2], { origId: '80-7', loc: 'Dive trailer' }));
assert.strictEqual(d.cyls[2].loc, 'Dive trailer'); assert.match(d.log[0].notes, /Location — → Dive trailer/);
d = G.deleteCyl(A, '80-7'); assert.strictEqual(d.cyls.length, 2); assert.match(d.log[0].notes, /Removed/);
// pending cylinder: not fillable, can't go in/out of service by log, ID can change once (history follows)
d = G.saveCyl(A, { id: 'PEND-1', label: 'Pending 1', type: 'Primary', serial: 'TEST-PEND', hydro: '08/2024', status: 'Pending' });
err(() => G.logEntry({ action: 'FILL', id: 'PEND-1', name: 'X' }), /pending/i);
err(() => G.logEntry({ action: 'RIS', id: 'PEND-1', name: 'X' }), /Pending cylinders/);
G.logEntry({ action: 'NOTE', id: 'PEND-1', name: 'X', notes: 'Checked markings' });
err(() => G.saveCyl(A, { origId: 'PEND-1', id: '80-1', label: '80 #7', status: 'In Service' }), /already used/);
d = G.saveCyl(A, { origId: 'PEND-1', id: '80-7', label: '80 #7', type: 'Primary', serial: 'TEST-PEND', hydro: '08/2024', visual: mm, status: 'In Service' });
assert.ok(d.cyls.some(c => c.id === '80-7') && !d.cyls.some(c => c.id === 'PEND-1'));
assert.ok(d.log.filter(l => l.id === '80-7').some(l => l.notes === 'Checked markings'));
d = G.saveCyl(A, Object.assign({}, d.cyls.find(c => c.id === '80-7'), { origId: '80-7', id: '80-9' }));
assert.ok(d.cyls.some(c => c.id === '80-7'), 'ID locked once in service');
G.deleteCyl(A, '80-7');
// ---- divers, pony assignment, issued gear ----
d = G.getData();
assert.strictEqual(d.divers.length, 7); assert.ok(d.divers.includes('Ryan Howlett'));
d = G.logEntry({ action: 'ASSIGN', id: 'P-1', name: 'Chris Savage', diver: 'Ryan Howlett' });
assert.strictEqual(d.cyls.find(c => c.id === 'P-1').diver, 'Ryan Howlett'); assert.strictEqual(d.log[0].result, 'to Ryan Howlett');
err(() => G.logEntry({ action: 'ASSIGN', id: 'P-1', name: 'X', diver: 'Nobody Here' }), /Unknown diver/);
err(() => G.logEntry({ action: 'ASSIGN', id: 'P-1', name: 'X', diver: 'Ryan Howlett' }), /No change/);
const GE = (e) => G.gearEntry(Object.assign({ name: 'Chris Savage', unit: 'Special Operations' }, e));
d = GE({ action: 'GADD', gear: { diver: 'Ryan Howlett', cat: 'Full-face mask', item: 'AGA mask', size: 'L', serial: 'TEST-FFM', owner: 'Team', issued: '3/2024', lastSvc: '01/2026', every: '12' } });
let g = d.gear[0];
assert.strictEqual(g.id, 'G-0001'); assert.strictEqual(g.status, 'In Use'); assert.strictEqual(g.issued, '03/2024'); assert.strictEqual(d.log[0].action, 'GISSUE');
d = GE({ action: 'GADD', gear: { diver: 'Ryan Howlett', cat: 'Fins', owner: 'Personal' } });
assert.strictEqual(d.gear[1].id, 'G-0002'); assert.strictEqual(d.gear[1].item, 'Fins'); assert.strictEqual(d.log[0].action, 'GADD');
err(() => GE({ action: 'GADD', gear: { cat: 'Fins', owner: 'Personal' } }), /needs the diver/);
err(() => GE({ action: 'GADD', gear: { cat: 'Fins', diver: 'Nobody' } }), /Unknown diver/);
err(() => GE({ action: 'GADD', gear: { item: 'x' } }), /category/);
err(() => GE({ action: 'TURNIN', id: 'G-0002' }), /Personal gear/);
d = GE({ action: 'GSVC', id: 'G-0001', date: mm, by: 'Dive shop', result: 'Pass' });
assert.strictEqual(d.gear[0].lastSvc, mm);
d = GE({ action: 'GSVC', id: 'G-0001', date: mm, result: 'Fail', notes: 'Cracked lens' });
assert.strictEqual(d.gear[0].status, 'Out of Service');
d = GE({ action: 'GRIS', id: 'G-0001' }); assert.strictEqual(d.gear[0].status, 'In Use');
d = GE({ action: 'TURNIN', id: 'G-0001', notes: 'Good shape' });
assert.strictEqual(d.gear[0].diver, ''); assert.strictEqual(d.gear[0].status, 'In Stock'); assert.strictEqual(d.log[0].result, 'from Ryan Howlett');
d = GE({ action: 'GEDIT', id: 'G-0001', gear: { diver: 'Kevin Pool', size: 'M' } });
assert.strictEqual(d.gear[0].diver, 'Kevin Pool'); assert.strictEqual(d.gear[0].status, 'In Use'); assert.strictEqual(d.log[0].action, 'GISSUE'); assert.match(d.log[0].notes, /Size L → M/);
err(() => GE({ action: 'GEDIT', id: 'G-0001', gear: {} }), /No changes/);
err(() => GE({ action: 'GOOS', id: 'G-0001' }), /wrong/);
d = GE({ action: 'GRETIRE', id: 'G-0002', notes: 'Worn out' }); assert.strictEqual(d.gear[1].status, 'Retired');
err(() => GE({ action: 'GSVC', id: 'G-0002', date: mm }), /removed/);
err(() => G.gearEntry({ action: 'FILL', id: 'G-0001', name: 'X' }), /Unknown/);
assert.strictEqual(ss.getSheetByName('Gear').data[1][10], mm);   // Last Service column K
// roster: can't remove someone who still has gear or a pony
err(() => G.saveDiver(A, { name: 'Kevin Pool', remove: true }), /Turn in/);
err(() => G.saveDiver(A, { name: 'Ryan Howlett', remove: true }), /Turn in/);
d = G.saveDiver(A, { name: 'New Diver' }); assert.ok(d.divers.includes('New Diver'));
err(() => G.saveDiver(A, { name: 'New Diver' }), /Already/);
d = G.saveDiver(A, { name: 'New Diver', remove: true }); assert.ok(!d.divers.includes('New Diver'));
// rename fixes the spelling everywhere: roster, assigned pony/cylinder, gear, team dive log rows
{ const before = G.getData(), who = before.divers.find(n => before.cyls.some(c => c.diver === n)) || before.divers[0];
  const pony = before.cyls.filter(c => c.diver === who).length, gear = before.gear.filter(g => g.diver === who).length;
  err(() => G.saveDiver(A, { name: who, rename: 'Chad Lobo' }), /already on the roster/);
  err(() => G.saveDiver(A, { name: 'Nobody Here', rename: 'X Y' }), /Not on the roster/);
  d = G.saveDiver(A, { name: who, rename: 'Renamed Diver' });
  assert.ok(d.divers.includes('Renamed Diver') && !d.divers.includes(who));
  assert.strictEqual(d.cyls.filter(c => c.diver === 'Renamed Diver').length, pony); assert.strictEqual(d.gear.filter(g => g.diver === 'Renamed Diver').length, gear);
  assert.ok(!d.cyls.some(c => c.diver === who) && !d.gear.some(g => g.diver === who));
  assert.ok(d.log.some(l => /Renamed .* to Renamed Diver/.test(l.notes)));
  d = G.saveDiver(A, { name: 'Renamed Diver', rename: who }); assert.ok(d.divers.includes(who)); }
err(() => G.saveDiver({ name: 'Chris Savage', pin: 'bad' }, { name: 'Y' }), /Wrong PIN/);
d = G.deleteGear(A, 'G-0002'); assert.strictEqual(d.gear.length, 1); assert.match(d.log[0].notes, /Deleted/);
const J = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
// ---- team dive log (SFR Dive Log form fields) ----
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const td = iso(new Date());
const SD = (dive) => G.saveDive({ name: 'Chris Savage', unit: 'Special Operations', dive });
const wet = (diver, role, depth, bottom, extra) => Object.assign({ diver, role, depth, bottom, surfInt: '', cyl: '80-1', gasUsed: '1500', egsCyl: 'P-1', egsUsed: '0', equip: ['FFM', 'EGS', 'Dry Suit'], exposure: 'No', exposureHow: [] }, extra || {});
const base = { tide: 'Rising (flood) – test', wtSource: 'NOAA test', date: td, time: '9:15', purpose: 'Training', goals: ['Evidence Search', 'Lost-diver drill'], site: 'Test lake', lat: '32.987654321', lng: '-80.123456789',
  water: 'Fresh water', entry: 'Shore', weather: ['Sunny', 'Windy'], wxSource: 'NWS test', airTemp: '84', waterTemp: '72', current: '0', vis: '4',
  risks: ['None', 'Overheads'], tested: 'No', testResults: '', prevIssues: ['None/Unknown'], notes: 'Search patterns', certBy: 'Chris Savage',
  people: [wet('Kevin Pool', 'Primary diver', '32', '1:05'), { diver: 'Ryan Howlett', role: 'Tender', depth: '', bottom: '', gasUsed: '999', equip: ['FFM'] }, wet('Mutual Aid Diver', 'Backup diver', '20', '5', { cyl: '', egsCyl: '' })] };
d = SD(base);
let dv = d.dives[0];
assert.strictEqual(dv.id, 'DV-0001'); assert.strictEqual(dv.time, '09:15'); assert.strictEqual(dv.people.length, 3);
assert.strictEqual(dv.people[0].bottom, 65); assert.strictEqual(dv.people[0].depth, 32); J(dv.people[0].equip, ['FFM', 'EGS', 'Dry Suit']);
J(dv.goals, ['Evidence Search', 'Lost-diver drill']); J(dv.risks, ['Overheads']);   // "None" dropped when a risk is picked
assert.strictEqual(dv.tide, 'Rising (flood) – test'); assert.strictEqual(dv.wtSource, 'NOAA test'); assert.strictEqual(dv.lat, 32.98765); assert.strictEqual(dv.lng, -80.12346); assert.strictEqual(dv.testResults, 'N/A');
assert.strictEqual(dv.people[1].gasUsed, ''); J(dv.people[1].equip, []);   // tender: in-water fields cleared
assert.strictEqual(dv.certBy, 'Chris Savage'); assert.ok(dv.certAt);
assert.strictEqual(dv.loggedBy, 'Chris Savage – Special Operations'); assert.strictEqual(d.log[0].action, 'DIVE');
assert.match(d.log[0].notes, /Evidence Search, Lost-diver drill\. 3 on scene, 2 in the water, max 32 ft/);
const drows = ss.getSheetByName('Dives').data;
assert.strictEqual(drows.length, 4); assert.strictEqual(drows[0].length, 41); assert.strictEqual(drows[0][39], 'Tide'); assert.strictEqual(drows[1][4], 'Evidence Search, Lost-diver drill'); assert.strictEqual(drows[1][33], 'FFM, EGS, Dry Suit');
const bad = (patch, re) => err(() => SD(Object.assign({}, base, patch)), re);
bad({ date: '2099-01-01' }, /future/); bad({ date: '2026-02-30' }, /date/); bad({ time: '25:00' }, /start time/); bad({ purpose: 'Party' }, /purpose/);
bad({ goals: [] }, /goal/); bad({ site: '' }, /location/); bad({ water: 'Lava' }, /water type/); bad({ entry: '' }, /entry/); bad({ weather: [] }, /weather/);
bad({ airTemp: '' }, /air temp/); bad({ waterTemp: '' }, /water temp/); bad({ current: '' }, /current/); bad({ vis: '' }, /visibility/); bad({ risks: [] }, /risks/);
bad({ tested: '' }, /tested/); bad({ tested: 'Yes', testResults: '' }, /results/); bad({ prevIssues: [] }, /water quality/); bad({ notes: '' }, /narrative/); bad({ certBy: '' }, /certify/);
bad({ people: [] }, /at least one/); bad({ people: [{ diver: 'A', role: 'Tender' }] }, /max depth and dive time/);
bad({ people: [wet('A', 'Primary diver', '30', '20'), wet('a', 'Backup diver', '10', '5')] }, /twice/);
bad({ people: [wet('A', 'Primary diver', '400', '20')] }, /max depth/); bad({ people: [wet('A', 'Primary diver', '30', '')] }, /dive time/);
bad({ people: [wet('A', 'Primary diver', '30', '20', { gasUsed: '' })] }, /primary tank gas/); bad({ people: [wet('A', 'Primary diver', '30', '20', { egsUsed: '' })] }, /emergency gas/);
bad({ people: [wet('A', 'Primary diver', '30', '20', { cyl: 'NOPE' })] }, /unknown primary cylinder/); bad({ people: [wet('A', 'Primary diver', '30', '20', { equip: [] })] }, /special equipment/);
bad({ people: [wet('A', 'Primary diver', '30', '20', { exposure: '' })] }, /exposure occur\?/); bad({ people: [wet('A', 'Primary diver', '30', '20', { exposure: 'Yes' })] }, /how did the exposure/);
err(() => G.saveDive({ dive: base }), /Sign in/);
d = SD(Object.assign({}, base, { people: [wet('A', 'Primary diver', '30', '20', { exposure: 'Yes', exposureHow: ['Seal leak'] })], purpose: 'Mission', incident: '26-0001', site: 'River' }));
assert.strictEqual(d.dives.find(x => x.purpose === 'Mission').id, 'DV-0002'); J(d.dives.find(x => x.id === 'DV-0002').people[0].exposureHow, ['Seal leak']);
d = G.saveDive({ name: 'Kevin Pool', unit: '', dive: Object.assign({}, base, { id: 'DV-0001', site: 'Test lake (north)', people: [base.people[0]] }) });
dv = d.dives.find(x => x.id === 'DV-0001');
assert.strictEqual(dv.site, 'Test lake (north)'); assert.strictEqual(dv.people.length, 1); assert.strictEqual(dv.loggedBy, 'Chris Savage – Special Operations');
assert.strictEqual(dv.updatedBy, 'Kevin Pool'); assert.strictEqual(dv.certBy, 'Kevin Pool'); assert.strictEqual(d.log[0].action, 'DIVEEDIT');
assert.strictEqual(ss.getSheetByName('Dives').data.filter(r => r[0] === 'DV-0001').length, 1);
err(() => SD(Object.assign({}, base, { id: 'DV-0099' })), /not found/);
err(() => G.deleteDive({ name: 'Chris Savage', pin: 'bad' }, 'DV-0002'), /Wrong PIN/);
d = G.deleteDive(A, 'DV-0002'); assert.strictEqual(d.dives.length, 1); assert.match(d.log[0].notes, /Deleted/);
// setup on an older empty Dives tab rewrites its header; with dives in it, leaves it alone
G.setup(); assert.strictEqual(ss.getSheetByName('Dives').data[0][2], 'Start Time'); assert.strictEqual(ss.getSheetByName('Dives').data.length, 2);
// weather + place lookup with a stand-in Weather Service and OpenStreetMap
const nowIso = new Date(Date.now() - 20 * 60e3).toISOString();
fetchLog.length = 0;
fetchRoutes = (url) => {
  if (url.includes('/points/')) return { properties: { observationStations: 'https://api.weather.gov/gridpoints/CHS/1,1/stations' } };
  if (url.includes('/gridpoints/')) return { features: [{ properties: { stationIdentifier: 'KJZI', name: 'Charleston Exec' } }] };
  if (url.includes('/observations')) return { features: [{ properties: { timestamp: nowIso, textDescription: 'Partly Cloudy', temperature: { value: 25 }, windSpeed: { value: 29 } } }] };
  if (url.includes('nominatim')) return { name: 'Pinopolis Boat Ramp', address: { road: 'Pinopolis Rd', town: 'Moncks Corner' } };
  if (url.includes('stations.json?type=watertemp')) return { count: 2, stations: [{ id: '8665530', name: 'Charleston, Cooper River Entrance', state: 'SC', lat: 32.7808, lng: -79.9236 }, { id: '8720030', name: 'Fernandina Beach', state: 'FL', lat: 30.67, lng: -81.46 }] };
  if (url.includes('stations.json?type=tidepredictions')) return { count: 1, stationList: [{ id: '8665530', name: 'Charleston, Cooper River Entrance', state: 'SC', lat: 32.7808, lng: -79.9236 }] };
  if (url.includes('product=water_temperature')) { const t = new Date(Date.parse(nowIso) - 4 * 60e3); return { data: [{ t: stamp(t), v: '58.6' }, { t: stamp(new Date(t - 3600e3)), v: '57.9' }] }; }
  if (url.includes('product=predictions')) { const w = Date.parse(nowIso); return { predictions: [{ t: stamp(new Date(w - 3 * 3600e3)), v: '0.42', type: 'L' }, { t: stamp(new Date(w + 3 * 3600e3)), v: '5.61', type: 'H' }, { t: stamp(new Date(w + 9 * 3600e3)), v: '0.1', type: 'L' }] }; }
};
const stamp = (d) => d.toISOString().slice(0, 16).replace('T', ' ');
let c = G.lookupConditions(32.79, -79.94, nowIso);
J(c.weather, ['Partly sunny', 'Windy']); assert.strictEqual(c.airTemp, 77); assert.match(c.wxSource, /NWS Charleston Exec, .*Partly Cloudy, wind 18 mph/);
assert.strictEqual(c.place, 'Pinopolis Boat Ramp, Pinopolis Rd, Moncks Corner');
assert.strictEqual(c.waterTemp, 59); assert.match(c.wtSource, /^NOAA Charleston, Cooper River Entrance, SC \(1\.1 mi\), .*: 58\.6 °F$/);
assert.match(c.tide, /^Rising \(flood\) – low .* 0\.4 ft, next high .* 5\.6 ft · NOAA Charleston, Cooper River Entrance, SC \(1\.1 mi\), MLLW$/);
assert.ok(fetchLog.some(f => /application=SFR_Dive_Team_App/.test(f.url)), 'NOAA application name sent');
// far inland (no NOAA station within 25 mi): weather still works, no tide or water temp
const fl = fetchLog.length; c = G.lookupConditions(34.5, -82.0, nowIso);
assert.ok(c.wxSource && !c.tide && !c.wtSource);
assert.ok(fetchLog.every(f => /SFR Dive Team/.test(f.ua)), 'User-Agent names the app');
c = G.lookupConditions(32.79, -79.94, new Date(Date.now() - 9 * 864e5).toISOString()); assert.match(c.wxError, /7 days/);   // NWS too old; NOAA still tried
err(() => G.lookupConditions(200, 0, nowIso), /GPS/);
assert.ok(JSON.parse(G.api_('lookupConditions', [32.79, -79.94, nowIso]).t).result.airTemp === 77);
// ---- photos & diagrams ----
const jpg = (n) => 'data:image/jpeg;base64,' + Buffer.alloc(n, 7).toString('base64');
const SP = (e) => G.savePhoto(Object.assign({ name: 'Kevin Pool', unit: 'Eng. 306', dive: 'DV-0001', caption: 'Search pattern diagram', fileName: 'IMG_0042.jpg', data: jpg(300000), thumb: jpg(15000) }, e));
assert.strictEqual(Object.values(drive.folders).filter(f => f.name === 'SFR Dive Team Photos').length, 1);   // setup made the folder
d = SP({}); let ph = d.photos[0];
assert.strictEqual(d.photos.length, 1); assert.strictEqual(ph.dive, 'DV-0001'); assert.strictEqual(ph.caption, 'Search pattern diagram'); assert.strictEqual(ph.by, 'Kevin Pool – Eng. 306');
assert.strictEqual(d.log[0].action, 'PHOTO'); assert.strictEqual(d.log[0].id, 'DV-0001');
const dfold = Object.values(drive.folders).find(f => f.name.startsWith('DV-0001 '));
assert.ok(dfold && /^DV-0001 – \d{4}-\d\d-\d\d – Test lake/.test(dfold.name), dfold && dfold.name);
d = SP({ caption: '' }); assert.strictEqual(Object.values(drive.folders).filter(f => f.name.startsWith('DV-0001 ')).length, 1);   // same folder reused
let gp = G.getPhoto(ph.thumb); assert.strictEqual(gp.mime, 'image/jpeg'); assert.strictEqual(Buffer.from(gp.data, "base64").length, 15000);
gp = G.getPhoto(ph.id); assert.strictEqual(Buffer.from(gp.data, 'base64').length, 300000);
const stray = drive.folders[props.PHOTO_ROOT].createFile({ getBytes: () => [1, 2, 3] });
err(() => G.getPhoto(stray.getId()), /not found/);   // only files on the Photos tab are served
err(() => SP({ dive: 'DV-0999' }), /Dive not found/); err(() => SP({ name: '' }), /Sign in/);
err(() => SP({ data: jpg(4500000) }), /too large/); err(() => SP({ data: 'data:image/jpeg;base64,<script>' }), /too large or not a JPEG/);
err(() => G.deleteDive(A, 'DV-0001'), /photos first/);
err(() => G.deletePhoto({ name: 'Kevin Pool', pin: '1' }, ph.id), /Wrong PIN/);
d = G.deletePhoto(A, ph.id); assert.strictEqual(d.photos.length, 1); assert.ok(drive.files[ph.id].trashed && drive.files[ph.thumb].trashed); assert.match(d.log[0].notes, /Deleted photo/);
err(() => G.getPhoto(ph.id), /not found/);
// PIN lockout after 5 wrong tries
for (let i = 0; i < 5; i++) err(() => G.adminLogin({ name: 'Chris Savage', pin: '1' }), /Wrong PIN/);
err(() => G.adminLogin(A), /Too many/);
// API wrapper
assert.match(G.api_('nope', []).t, /Unknown request/);
assert.ok(JSON.parse(G.api_('getData', []).t).result.cyls.length === 2);
// shared dive boards
{
  const J = x => JSON.parse(JSON.stringify(x));
  const p = { id: 'pabc123', mode: 'training', title: 'Search', date: '2026-12-06', location: 'Tail Race Canal', staff: 'Chris Savage',
    items: [{ kind: 'dive', id: 'f1', diver: 'Kevin Pool', tank: '80-1', checks: { mask: true }, bpSys: '120', pulse: '70', psiIn: '3000' },
            { kind: 'witness', id: 'w1', name: 'Someone', ssn: '000-00-0000' }] };
  err(() => G.boardSync('../x', [], 0, 'Chris Savage'), /Bad board/);
  assert.deepStrictEqual(J(G.boardSync('pnone1', [], 0, 'Chris')), { gone: true });
  err(() => G.boardSync(p.id, G.boardDiff(null, G.boardOf(p)), 0, ''), /Sign in/);
  let r = J(G.boardSync(p.id, G.boardDiff(null, G.boardOf(p)), 0, 'Chris Savage'));
  assert.strictEqual(r.rev, 1); assert.strictEqual(r.board.items.length, 1);                       // witness form never sent
  // 4-digit join code: set by the server, can't be changed from a phone, finds the board
  assert.match(r.board.code, /^\d{4}$/); const code = r.board.code;
  assert.strictEqual(ss.getSheetByName('Boards').data[0][16], 'Code'); assert.strictEqual(String(ss.getSheetByName('Boards').data[1][16]), code);
  assert.deepStrictEqual(J(G.findBoard(code)), { id: p.id, name: 'Training – Search' });
  assert.deepStrictEqual(J(G.findBoard(' ' + code.slice(0, 2) + '-' + code.slice(2))), { id: p.id, name: 'Training – Search' });
  err(() => G.findBoard('12'), /4-digit/); err(() => G.findBoard(code === '9999' ? '9998' : '9999'), /No dive board/);
  { const r2 = J(G.boardSync('potherb1', [{ t: 'hdr', k: 'code', v: code }, { t: 'hdr', k: 'mode', v: 'incident' }], 0, 'Chad Lobo'));
    assert.notStrictEqual(r2.board.code, code); G.deleteBoard('potherb1', 'Chad Lobo'); }   // a phone can't take another board's code
  assert.ok(!('bpSys' in r.board.items[0]) && !('pulse' in r.board.items[0]));                       // vitals never sent
  const row = ss.getSheetByName('Boards').data[1]; assert.strictEqual(row[0], p.id); assert.strictEqual(row[4], 'Training – Search'); assert.ok(String(row[8]).startsWith('~{'));
  assert.ok(!JSON.stringify(ss.getSheetByName('Boards').data).includes('000-00-0000'));
  // a set of vitals straight to the server is refused too
  r = J(G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'bgl', v: '99' }, { t: 'set', id: 'f1', k: 'timeIn', v: '10:00:00' }], 1, 'Ryan Howlett'));
  assert.ok(!('bgl' in r.board.items[0])); assert.strictEqual(r.board.items[0].timeIn, '10:00:00'); assert.strictEqual(r.board.items[0].timeInBy, 'Ryan Howlett');
  // second phone stamps a different Time In: first one wins
  r = J(G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'timeIn', v: '10:00:05' }], 2, 'Chad Lobo'));
  assert.strictEqual(r.board.items[0].timeIn, '10:00:00'); assert.strictEqual(r.conflicts[0].kept, '10:00:00');
  // nothing new = fast answer; stale rev gets the board
  { const q = J(G.boardSync(p.id, [], 3, 'x')); assert.strictEqual(q.rev, 3); assert.strictEqual(q.same, true); assert.ok(Array.isArray(q.seen)); }
  // v20: each phone (dev id) is listed as seen, with an age from the server's clock
  { const a = J(G.boardSync(p.id, [], 3, 'Chad Lobo', 'devA')), b = J(G.boardSync(p.id, [], 3, 'Ryan Howlett', 'devB'));
    const ids = b.seen.map(x => x.dev); assert.ok(ids.includes('devA') && ids.includes('devB'), JSON.stringify(b.seen));
    assert.ok(b.seen.every(x => typeof x.age === 'number' && x.age >= 0 && x.age < 5)); assert.strictEqual(b.seen.find(x => x.dev === 'devA').who, 'Chad Lobo'); }
  // v20: an edit made from an out-of-date copy (was ≠ server value) is refused and reported, not silently overwritten
  r = J(G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'maxDepth', v: '20', was: '' }], 3, 'Chad Lobo')); assert.strictEqual(r.board.items[0].maxDepth, '20');
  r = J(G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'maxDepth', v: '35', was: '' }], 3, 'Ryan Howlett'));
  assert.strictEqual(r.board.items[0].maxDepth, '20'); assert.ok(r.conflicts.some(c => c.k === 'maxDepth' && c.kept === '20'), JSON.stringify(r.conflicts));
  r = J(G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'maxDepth', v: '35', was: '20' }], r.rev, 'Ryan Howlett')); assert.strictEqual(r.board.items[0].maxDepth, '35');   // up to date → accepted
  // v20: air checks from two phones are both kept, in time order
  r = J(G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'airChecks', v: [{ t: '10:10', psi: '2600' }] }], r.rev, 'Chad Lobo'));
  r = J(G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'airChecks', v: [{ t: '10:05', psi: '2800' }] }], r.rev, 'Ryan Howlett'));
  assert.deepStrictEqual(r.board.items[0].airChecks.map(x => x.t), ['10:05', '10:10']);
  const rv = r.rev;
  assert.strictEqual(J(G.boardSync(p.id, [], 1, 'x')).board.items[0].timeIn, '10:00:00');
  // can't remove or end while a diver is in the water
  r = J(G.boardSync(p.id, [{ t: 'del', id: 'f1' }], rv, 'Chris Savage')); assert.strictEqual(r.board.items.length, 1); assert.strictEqual(r.conflicts[0].k, 'del');
  err(() => G.deleteBoard(p.id, 'Chris Savage'), /still in the water/);
  const L = J(G.listBoards()); assert.strictEqual(L.length, 1); assert.strictEqual(L[0].inWater, 1); assert.strictEqual(L[0].mode, 'training');
  // big boards are split across cells and read back whole (cache cleared to force a Sheet read)
  const big = Array.from({ length: 70 }, (_, i) => ({ t: 'add', item: { kind: 'dive', id: 'b' + i, diver: 'Diver ' + i, notes: 'x'.repeat(1500) } }));
  r = J(G.boardSync(p.id, big, r.rev, 'Chris Savage')); assert.strictEqual(r.board.items.length, 71);
  assert.ok(String(ss.getSheetByName('Boards').data[1][9]).startsWith('~'));
  Object.keys(cache).forEach(k => delete cache[k]); assert.strictEqual(J(G.boardSync(p.id, [], 0, 'x')).board.items.length, 71);
  // out of the water → can end it; a phone still on it then hears it's gone
  G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'timeOut', v: '10:30:00' }], 5, 'Chris Savage');
  assert.deepStrictEqual(J(G.deleteBoard(p.id, 'Chris Savage')), { ok: true }); assert.strictEqual(ss.getSheetByName('Boards').getLastRow(), 1);
  assert.deepStrictEqual(J(G.boardSync(p.id, [{ t: 'set', id: 'f1', k: 'psiOut', v: '900' }], 6, 'Chad Lobo')), { gone: true });
  assert.deepStrictEqual(J(G.listBoards()), []);
}
// ERDI certifications + annual swim test (Quals tab)
{ const J = x => JSON.parse(JSON.stringify(x)), all = { s500: { pass: true, time: '11:20' }, tread: { pass: true }, msf800: { pass: true, time: '17:05' }, tow100: { pass: true } };
  err(() => G.saveQuals({ name: '', quals: [{ kind: 'SWIM', diver: 'Kevin Pool', date: '2026-11-01', evaluator: 'Chris Savage', events: all }] }), /Sign in/);
  err(() => G.saveQuals({ name: 'Chris Savage', quals: [{ kind: 'SWIM', diver: 'Kevin Pool', date: '2026-11-01', events: all }] }), /who ran/);
  err(() => G.saveQuals({ name: 'Chris Savage', quals: [{ kind: 'SWIM', diver: 'Kevin Pool', date: '2099-01-01', evaluator: 'X', events: all }] }), /future/);
  err(() => G.saveQuals({ name: 'Chris Savage', quals: [{ kind: 'SWIM', diver: 'Kevin Pool', date: '2026-11-01', evaluator: 'X', events: { s500: { pass: true } } }] }), /wasn’t met/);
  let d = J(G.saveQuals({ name: 'Chris Savage', quals: [
    { kind: 'SWIM', diver: 'Kevin Pool', date: '2026-11-01', evaluator: 'Chris Savage', events: all },
    { kind: 'SWIM', diver: 'Mike Jones (BCSO)', date: '2026-11-01', evaluator: 'Chris Savage', events: Object.assign({}, all, { tow100: { pass: false } }), notes: 'Missed the tow – retest in 30 days' },
    { kind: 'CERT', diver: 'Kevin Pool', agency: 'ERDI', level: 'ERD II Diver Technician', number: 'X-123', date: '2025-06-10', facility: 'Summerville Fire-Rescue', instructor: 'Test Instructor #9' }] }));
  assert.strictEqual(d.quals.length, 3); assert.deepStrictEqual(d.quals.map(q => q.id), ['Q-0001', 'Q-0002', 'Q-0003']);
  const k = d.quals[0]; assert.strictEqual(k.result, 'Pass'); assert.strictEqual(k.events.s500.time, '11:20'); assert.ok(k.events.tread.pass); assert.strictEqual(k.by, 'Chris Savage');
  assert.strictEqual(d.quals[1].result, 'Fail'); assert.strictEqual(d.quals[1].events.tow100.pass, false);
  assert.strictEqual(d.quals[2].kind, 'CERT'); assert.strictEqual(d.quals[2].number, 'X-123');
  assert.strictEqual(d.quals[2].agency, 'ERDI'); assert.strictEqual(d.quals[2].facility, 'Summerville Fire-Rescue'); assert.strictEqual(d.quals[2].instructor, 'Test Instructor #9');
  assert.deepStrictEqual(ss.getSheetByName('Quals').data[0].slice(16), ['Agency', 'Facility', 'Instructor', 'Verified By', 'Verified At', 'Details']);
  const row = ss.getSheetByName('Quals').data[1]; assert.strictEqual(row[8], 'Pass · 11:20'); assert.strictEqual(row[2], 'Swim test');
  err(() => G.deleteQual({ name: 'Chris Savage', pin: 'nope' }, 'Q-0002'), /PIN|admin/i);
  d = J(G.deleteQual(A, 'Q-0002')); assert.deepStrictEqual(d.quals.map(q => q.id), ['Q-0001', 'Q-0003']);
  // fix a wrong date in place (v16): owner or admin; same ID; future dates still refused
  const fix = { id: 'Q-0001', kind: 'SWIM', diver: 'Kevin Pool', date: '2025-10-15', evaluator: 'Chris Savage', events: all };
  err(() => G.editQual({ name: 'Kevin Pool', qual: fix }), /Only Chris Savage or an admin/);
  err(() => G.editQual({ name: 'Chris Savage', qual: Object.assign({}, fix, { date: '2099-01-01' }) }), /future/);
  err(() => G.editQual({ name: 'Chris Savage', qual: Object.assign({}, fix, { id: 'Q-0999' }) }), /not found/);
  d = J(G.editQual({ name: 'Chris Savage', qual: fix }));
  assert.deepStrictEqual(d.quals.map(q => q.id), ['Q-0001', 'Q-0003']); assert.strictEqual(d.quals[0].date, '2025-10-15'); assert.ok(/^Chris Savage \(edited by Chris Savage /.test(d.quals[0].by));
  d = J(G.editQual({ name: 'Kevin Pool', auth: A, qual: Object.assign({}, fix, { date: '2025-10-16' }) }));   // admin PIN lets anyone's record be fixed
  assert.strictEqual(d.quals[0].date, '2025-10-16'); assert.ok(/^Chris Savage \(edited by Kevin Pool /.test(d.quals[0].by), d.quals[0].by);
  d = J(G.editQual({ name: 'Chris Savage', qual: { id: 'Q-0003', kind: 'CERT', diver: 'Kevin Pool', agency: 'ERDI', level: 'ERD Supervisor', date: '2025-07-01' } }));
  assert.strictEqual(d.quals[1].level, 'ERD Supervisor'); assert.strictEqual(d.quals[1].date, '2025-07-01');
  // v21: verification, skills, medical (admin only, no notes), training days, requirements
  assert.strictEqual(d.quals[1].verifiedBy, '');
  err(() => G.verifyQual({ name: 'Kevin Pool', pin: '1' }, 'Q-0003'), /PIN|admin/i);
  d = J(G.verifyQual(A, 'Q-0003')); assert.strictEqual(d.quals[1].verifiedBy, A.name); assert.ok(d.quals[1].verifiedAt);
  err(() => G.verifyQual(A, 'Q-0001'), /Only certifications/);
  d = J(G.editQual({ name: 'Chris Savage', qual: { id: 'Q-0003', kind: 'CERT', diver: 'Kevin Pool', agency: 'ERDI', level: 'ERD Supervisor', date: '2025-07-02' } }));
  assert.strictEqual(d.quals[1].verifiedBy, '', 'a changed card needs verifying again');
  d = J(G.verifyQual(A, 'Q-0003', true)); assert.strictEqual(d.quals[1].verifiedBy, '');
  const sk = [{ name: 'Mask clear', pass: true }, { name: 'Reg recovery', pass: true }];
  err(() => G.saveQuals({ name: 'Chris Savage', quals: [{ kind: 'SKILLS', diver: 'Kevin Pool', date: '2026-10-01', items: sk }] }), /evaluated/);
  err(() => G.saveQuals({ name: 'Chris Savage', quals: [{ kind: 'SKILLS', diver: 'Kevin Pool', date: '2026-10-01', evaluator: 'X', items: [{ name: 'Mask clear', pass: false }] }] }), /still need work/);
  err(() => G.saveQuals({ name: 'Ryan Howlett', quals: [{ kind: 'MED', diver: 'Kevin Pool', date: '2026-10-01', result: 'Cleared' }] }), /diver or an admin/);   // not for someone else
  { const own = J(G.saveQuals({ name: 'Kevin Pool', quals: [{ kind: 'MED', diver: 'Kevin Pool', date: '2026-09-01', result: 'Cleared', notes: 'asthma' }] }));   // v22: his own
    const m = own.quals.filter(q => q.kind === 'MED').pop(); assert.strictEqual(m.result, 'Cleared'); assert.strictEqual(m.notes, '');
    assert.ok(!JSON.stringify(ss.getSheetByName('Quals').data).includes('asthma'));
    J(G.editQual({ name: 'Kevin Pool', qual: { id: m.id, kind: 'MED', diver: 'Kevin Pool', date: '2026-09-02', result: 'Cleared' } }));
    err(() => G.editQual({ name: 'Ryan Howlett', qual: { id: m.id, kind: 'MED', diver: 'Kevin Pool', date: '2026-09-02', result: 'Not cleared' } }), /diver or an admin|Only/);
    J(G.deleteQual(A, m.id)); }
  err(() => G.saveQuals({ name: 'Chris Savage', auth: A, quals: [{ kind: 'MED', diver: 'Kevin Pool', date: '2026-10-01', result: 'Maybe' }] }), /Cleared or Not cleared/);
  err(() => G.saveQuals({ name: 'Chris Savage', quals: [{ kind: 'TRAIN', diver: 'Kevin Pool', date: '2026-10-01', level: 'Ice class' }] }), /approved/);
  d = J(G.saveQuals({ name: 'Chris Savage', auth: A, quals: [
    { kind: 'SKILLS', diver: 'Kevin Pool', date: '2026-10-01', evaluator: 'Chris Savage', items: sk },
    { kind: 'MED', diver: 'Kevin Pool', date: '2026-10-02', result: 'Cleared', expires: '2027-10-31', notes: 'knee surgery', evaluator: 'Dr X' },
    { kind: 'TRAIN', diver: 'Kevin Pool', date: '2026-10-03', level: 'Ice rescue class', evaluator: 'Chris Savage' },
    { kind: 'CERT', diver: 'Kevin Pool', agency: 'SDI', level: 'Rescue Diver', date: '2024-01-01' }] }));
  const by = k => d.quals.find(q => q.kind === k);
  assert.deepStrictEqual(by('SKILLS').items, sk); assert.strictEqual(by('SKILLS').result, 'Pass');
  assert.strictEqual(by('MED').result, 'Cleared'); assert.strictEqual(by('MED').notes, ''); assert.strictEqual(by('MED').evaluator, ''); assert.strictEqual(by('MED').expires, '2027-10-31');
  assert.ok(!JSON.stringify(ss.getSheetByName('Quals').data).includes('knee'), 'no medical detail reaches the Sheet');
  assert.strictEqual(by('TRAIN').level, 'Ice rescue class');
  assert.strictEqual(d.quals.find(q => q.level === 'Rescue Diver').verifiedBy, A.name, 'admin entry counts as verified');
  const hdr = ss.getSheetByName('Quals').data[0]; assert.deepStrictEqual(hdr.slice(19, 22), ['Verified By', 'Verified At', 'Details']);
  const mid = d.quals.find(q => q.kind === 'MED').id;
  err(() => G.editQual({ name: 'Chris Savage', qual: { id: mid, kind: 'MED', diver: 'Kevin Pool', date: '2026-10-02', result: 'Not cleared' } }), /diver or an admin/);
  err(() => G.editQual({ name: 'Chris Savage', qual: { id: by('TRAIN').id, kind: 'MED', diver: 'Kevin Pool', date: '2026-10-02', result: 'Not cleared' } }), /diver or an admin/);
  d = J(G.editQual({ name: 'Chris Savage', auth: A, qual: { id: mid, kind: 'MED', diver: 'Kevin Pool', date: '2026-10-02', result: 'Not cleared' } }));
  assert.strictEqual(d.quals.find(q => q.id === mid).result, 'Not cleared');
  // requirements
  assert.deepStrictEqual(d.reqs, {});
  err(() => G.setRequirements({ name: 'Kevin Pool', pin: '1' }, {}), /PIN|admin/i);
  d = J(G.setRequirements(A, { BCSO: { cert: 'Any certification', swim: false, trainDays: 20, trainOf: 12, skillsList: ['A', ' ', 'B'] }, junk: 'x' }));
  assert.deepStrictEqual(Object.keys(d.reqs), ['BCSO']); assert.strictEqual(d.reqs.BCSO.swim, false); assert.strictEqual(d.reqs.BCSO.trainDays, 12, 'capped at trainOf');
  assert.deepStrictEqual(d.reqs.BCSO.skillsList, ['A', 'B']); assert.strictEqual(d.reqs.BCSO.medical, true);
  assert.ok(String(ss.getSheetByName('Settings').data.find(r => r[0] === 'Qualification requirements')[1]).startsWith('~{'));
  assert.ok(ss.getSheetByName('Log').data.some(r => /qualification requirements/.test(String(r[10]))));
}
{ // 📷 scan (v17): Drive text reading, temp doc removed, daily limit; card photo kept with a Quals record
  const J = x => JSON.parse(JSON.stringify(x)), img = 'data:image/jpeg;base64,' + Buffer.from('fakejpeg').toString('base64');
  const prev = fetchRoutes; fetchRoutes = (url) => /upload\/drive\/v3\/files/.test(url) ? { id: 'ocr1' } : prev(url);
  err(() => G.scanText({ name: '', data: img }), /Sign in/);
  const r = J(G.scanText({ name: 'Kevin Pool', data: img })); assert.strictEqual(r.text, 'ERD II Diver Technician\nCert #: 555');
  assert.ok(fetchLog.some(f => /upload\/drive\/v3\/files\?uploadType=multipart&ocrLanguage=en/.test(f.url)));
  assert.ok(fetchLog.some(f => /drive\/v3\/files\/ocr1$/.test(f.url)), 'temp doc deleted');
  err(() => G.scanText({ name: 'Kevin Pool', data: 'data:image/png;base64,xx!!' }), /too large|JPEG/);
  for (let i = 0; i < 70; i++) { try { G.scanText({ name: 'Ryan Howlett', data: img }); } catch (e) { assert.match(e.message, /scans today/); break; } if (i === 69) assert.fail('no daily limit'); }
  // v24: Drive API off in the script's Cloud project → a clear "turn on the Drive API" message (not the permission one)
  fetchRoutes = (url) => /upload\/drive\/v3\/files/.test(url) ? { __code: 403, error: { message: 'Google Drive API has not been used in project 123 before or it is disabled.', status: 'PERMISSION_DENIED' } } : prev(url);
  err(() => G.scanText({ name: 'Chad Lobo', data: img }), /Drive API turned on.*Services/);
  fetchRoutes = prev;
  let d = J(G.saveQuals({ name: 'Chris Savage', quals: [{ kind: 'CERT', diver: 'Ryan Howlett', agency: 'ERDI', level: 'ERD 1 Diver Technician', date: '2025-01-05' }] }));
  const qid = d.quals.find(q => q.diver === 'Ryan Howlett').id;
  d = J(G.savePhoto({ qual: qid, name: 'Chris Savage', data: img, thumb: img }));
  const ph = d.photos.filter(p => p.dive === qid); assert.strictEqual(ph.length, 1); assert.ok(J(G.getPhoto(ph[0].thumb)).data);
  err(() => G.savePhoto({ qual: 'Q-9999', name: 'Chris Savage', data: img, thumb: img }), /not found/);
  d = J(G.deleteQual(A, qid)); assert.strictEqual(d.photos.filter(p => p.dive === qid).length, 0, 'card photos go with the record');
}
{ // owning agency on gear (Gear R) and cylinders (Cylinders W) – v13
  const J = x => JSON.parse(JSON.stringify(x));
  const W = { name: 'Chris Savage', unit: 'Special Operations' };
  let d = J(G.gearEntry(Object.assign({ action: 'GADD', gear: { cat: 'Regulator', item: 'Agency reg', owner: 'Team', ag: 'Berkeley EMS' } }, W)));
  const g = d.gear.find(x => x.item === 'Agency reg'); assert.strictEqual(g.ag, 'Berkeley EMS'); assert.strictEqual(g.status, 'In Stock');
  const gs = ss.getSheetByName('Gear'); assert.strictEqual(gs.data[0][17], 'Agency');
  d = J(G.gearEntry(Object.assign({ action: 'GSVC', id: g.id, date: '01/2026', result: 'Pass' }, W)));
  assert.strictEqual(d.gear.find(x => x.id === g.id).ag, 'Berkeley EMS', 'a log entry keeps the agency');
  d = J(G.gearEntry(Object.assign({ action: 'GEDIT', id: g.id, gear: Object.assign({}, g, { ag: 'Summerville' }) }, W)));
  assert.strictEqual(d.gear.find(x => x.id === g.id).ag, '', 'Summerville is stored blank');
  assert.ok(/Agency Berkeley EMS → —/.test(d.log.find(l => l.id === g.id && l.action === 'GEDIT').notes));
  d = J(G.saveCyl(A, { id: 'BC-1', label: 'Berkeley 80 #1', type: 'Primary', serial: 'BC1', hydro: '01/2025', visual: '04/2026', status: 'In Service', ag: 'Berkeley EMS' }));
  assert.strictEqual(d.cyls.find(c => c.id === 'BC-1').ag, 'Berkeley EMS');
  assert.strictEqual(ss.getSheetByName('Cylinders').data[0][22], 'Agency');
  d = J(G.logEntry(Object.assign({ action: 'NOTE', id: 'BC-1', notes: 'test' }, W)));
  assert.strictEqual(d.cyls.find(c => c.id === 'BC-1').ag, 'Berkeley EMS', 'cylinder log entry keeps the agency');
}
{ // shared witness/victim forms behind the team PIN – v14
  const J = x => JSON.parse(JSON.stringify(x)); Object.keys(cache).forEach(k => delete cache[k]);
  const inc = { id: 'pinc001', mode: 'incident', caseNo: '26-123', date: '2026-12-17', items: [{ kind: 'dive', id: 'd1', diver: 'Kevin Pool' }] };
  J(G.boardSync(inc.id, G.boardDiff(null, G.boardOf(inc)), 0, 'Chris Savage'));
  assert.strictEqual(J(G.getData()).teamPinSet, false);
  const w = { kind: 'witness', id: 'w1', name: 'Pat Witness', ssn: '000-00-1111', upd: '2026-12-17T15:00:00.000Z', _local: 'x' };
  err(() => G.formsSync(inc.id, [w], '1234', 'Chris Savage'), /No team PIN/);
  err(() => G.setTeamPin({ name: 'Chris Savage', pin: 'bad' }, '1234'), /Wrong PIN/);
  err(() => G.setTeamPin(A, '2468'), /6 to 8 digits/);
  assert.deepStrictEqual(J(G.setTeamPin(A, '246810')), { ok: true }); assert.strictEqual(J(G.getData()).teamPinSet, true);
  assert.ok(!JSON.stringify(J(G.getData())).includes('246810'), 'the PIN is never sent to phones');
  err(() => G.formsSync(inc.id, [w], '1111', 'Chad Lobo'), /Wrong team PIN/);
  err(() => G.formsSync(inc.id, [w], '246810', ''), /Sign in/);
  let r = J(G.formsSync(inc.id, [w], '246810', 'Chris Savage'));
  assert.strictEqual(r.forms.length, 1); assert.strictEqual(r.forms[0].ssn, '000-00-1111'); assert.ok(!('_local' in r.forms[0]));
  const fr = ss.getSheetByName('Forms').data; assert.strictEqual(fr[1][0], inc.id); assert.strictEqual(fr[1][2], 'witness'); assert.ok(String(fr[1][5]).startsWith('~{'));
  // a second phone reads it, adds a victim; an older edit doesn't overwrite a newer one
  r = J(G.formsSync(inc.id, [{ kind: 'victim', id: 'v1', name: 'Victim A', upd: '2026-12-17T15:05:00.000Z' }, Object.assign({}, w, { name: 'OLD', upd: '2026-12-17T14:00:00.000Z' })], '246810', 'Chad Lobo'));
  assert.strictEqual(r.forms.length, 2); assert.strictEqual(r.forms.find(f => f.id === 'w1').name, 'Pat Witness');
  r = J(G.formsSync(inc.id, [Object.assign({}, w, { name: 'Pat Witness Jr', upd: '2026-12-17T15:10:00.000Z' })], '246810', 'Chad Lobo'));
  assert.strictEqual(r.forms.find(f => f.id === 'w1').name, 'Pat Witness Jr');
  // removal travels as a marker
  r = J(G.formsSync(inc.id, [{ id: 'v1', deleted: true, upd: '2026-12-17T15:20:00.000Z' }], '246810', 'Chris Savage'));
  assert.ok(r.forms.find(f => f.id === 'v1').deleted);
  // training boards have none; the board must exist
  J(G.boardSync('ptrain01', [{ t: 'hdr', k: 'mode', v: 'training' }], 0, 'Chris Savage'));
  err(() => G.formsSync('ptrain01', [], '246810', 'Chris Savage'), /Training boards/);
  assert.deepStrictEqual(J(G.formsSync('pnoboard', [], '246810', 'Chris Savage')), { gone: true });
  // 5 wrong team PINs lock that name
  for (let i = 0; i < 5; i++) err(() => G.formsSync(inc.id, [], '0', 'Ryan Howlett'), /Wrong team PIN/);
  err(() => G.formsSync(inc.id, [], '246810', 'Ryan Howlett'), /Too many/);
  // v25: guessing under a new name every time locks the whole team out of the forms, even with the right PIN after that
  Object.keys(cache).forEach(k => { if (/^teamfail_/.test(k)) delete cache[k]; });
  let tries = 0; for (; tries < 200; tries++) { let m = ''; try { G.formsSync(inc.id, [], String(100000 + tries), 'guess' + tries); } catch (e) { m = e.message; } if (/Too many/.test(m)) break; }
  assert.ok(tries <= 20, 'a new name each time gets no more than 20 guesses, got ' + tries);
  err(() => G.formsSync(inc.id, [], '246810', 'Chad Lobo'), /Too many/);
  // an admin setting a new PIN clears the lock
  G.setTeamPin(A, '135791'); assert.ok(J(G.formsSync(inc.id, [], '135791', 'Chad Lobo')).forms.length);
  // a short PIN saved before v25 no longer opens anything
  { const st = ss.getSheetByName('Settings'), k = st.data.findIndex(r => r[0] === 'Team PIN'); st.data[k][1] = '2468';
    assert.strictEqual(J(G.getData()).teamPinSet, false); err(() => G.formsSync(inc.id, [], '2468', 'Chad Lobo'), /new team PIN/); }
  // ending the board deletes its forms from the Sheet
  G.deleteBoard(inc.id, 'Chris Savage'); G.deleteBoard('ptrain01', 'Chris Savage');
  assert.strictEqual(ss.getSheetByName('Forms').getLastRow(), 1); assert.ok(!JSON.stringify(ss.getSheetByName('Forms').data).includes('000-00-1111'));
  assert.ok(ss.getSheetByName('Settings').data.some(r => r[0] === 'Team PIN'));
}
{ // gear checks, quarterly inventory, locations – v26
  const J = x => JSON.parse(JSON.stringify(x)), W2 = { name: 'Chris Savage', unit: 'Special Operations' }, gx = (d, id) => d.gear.find(g => g.id === id);
  const add = o => { const d = J(G.gearEntry(Object.assign({ action: 'GADD', gear: Object.assign({ cat: 'Other', owner: 'Team' }, o) }, W2))); return d.gear[d.gear.length - 1].id; };
  const reg = add({ item: 'Check reg', diver: 'James Maloney', every: '12' }), fin = add({ item: 'Check fins', diver: 'James Maloney' }), bag = add({ item: 'Check bag', diver: 'James Maloney' }), spare = add({ item: 'Spare BCD', loc: 'Dive truck' });
  let d = J(G.getData()); assert.strictEqual(gx(d, spare).loc, 'Dive truck'); assert.strictEqual(ss.getSheetByName('Gear').data[0][18], 'Location'); assert.deepStrictEqual(d.checks, []);
  err(() => G.gearEntry(Object.assign({ action: 'GEDIT', id: spare, gear: { loc: 'My garage' } }, W2)), /Dive truck or Dive locker/);
  // turn-in keeps where it went; an app from before v26 sends no place and still works
  d = J(G.gearEntry(Object.assign({ action: 'TURNIN', id: bag, loc: 'Dive locker' }, W2))); assert.strictEqual(gx(d, bag).loc, 'Dive locker'); assert.match(d.log[0].notes, /Dive locker/);
  d = J(G.gearEntry(Object.assign({ action: 'GEDIT', id: bag, gear: { diver: 'James Maloney' } }, W2))); assert.strictEqual(gx(d, bag).loc, '', 'issued gear has no storage spot');
  d = J(G.gearEntry(Object.assign({ action: 'TURNIN', id: bag }, W2))); assert.strictEqual(gx(d, bag).loc, '');
  d = J(G.gearEntry(Object.assign({ action: 'GEDIT', id: bag, gear: { diver: 'James Maloney' } }, W2)));
  // the check
  err(() => G.saveGearCheck({ target: 'James Maloney', kind: 'Weekly', items: [{ id: reg, st: 'ok' }] }), /Sign in/);
  err(() => G.saveGearCheck(Object.assign({ target: 'James Maloney', kind: 'Weekly', items: [{ id: reg, st: 'damaged' }] }, W2)), /what’s wrong/);
  const chk = { cid: 'c1', target: 'James Maloney', kind: 'Quarterly', items: [{ id: reg, st: 'damaged', note: 'Free flows' }, { id: fin, st: 'missing', note: 'Last seen at Moultrie' }, { id: bag, st: 'ok', serial: 'BAG-7' }] };
  const n0 = J(G.getData()).log.length; d = J(G.saveGearCheck(Object.assign({}, chk, W2)));
  assert.strictEqual(gx(d, reg).status, 'Out of Service'); assert.strictEqual(gx(d, fin).status, 'Missing'); assert.strictEqual(gx(d, bag).status, 'In Use'); assert.strictEqual(gx(d, bag).serial, 'BAG-7');
  assert.strictEqual(gx(d, bag).seenBy, 'Chris Savage'); assert.ok(gx(d, bag).seen); assert.strictEqual(gx(d, fin).seen, '', 'missing gear was not seen');
  assert.strictEqual(d.checks.length, 1); const c = d.checks[0]; assert.deepStrictEqual([c.kind, c.target, c.items, c.here, c.missing.length, c.damaged.length, c.by], ['Quarterly', 'James Maloney', 3, 1, 1, 1, 'Chris Savage']);
  assert.strictEqual(d.log.length - n0, 3, 'only what changed goes in the log'); assert.ok(d.log.some(l => l.action === 'GMISS' && /Moultrie/.test(l.notes)));
  // the same check sent twice (signal dropped before the answer) counts once
  d = J(G.saveGearCheck(Object.assign({}, chk, W2))); assert.strictEqual(d.checks.length, 1);
  // found again; out-of-service gear that went missing comes back out of service, never straight into use
  d = J(G.saveGearCheck(Object.assign({ cid: 'c2', target: 'James Maloney', kind: 'Weekly', items: [{ id: fin, st: 'ok' }, { id: reg, st: 'missing' }] }, W2)));
  assert.strictEqual(gx(d, fin).status, 'In Use'); assert.match(gx(d, reg).status, /^Missing, out of service/);
  d = J(G.gearEntry(Object.assign({ action: 'GFOUND', id: reg }, W2))); assert.strictEqual(gx(d, reg).status, 'Out of Service');
  // a check done with no signal on Monday doesn't "find" something reported missing on Tuesday
  d = J(G.gearEntry(Object.assign({ action: 'GMISS', id: fin, notes: 'gone' }, W2)));
  d = J(G.saveGearCheck(Object.assign({ cid: 'c3', at: new Date(Date.now() - 86400e3).toISOString(), target: 'James Maloney', kind: 'Weekly', items: [{ id: fin, st: 'ok' }] }, W2))); assert.strictEqual(gx(d, fin).status, 'Missing');
  // storage: gear with no spot gets one from the check; a damaged tank comes out of service, a missing one is noted
  const nospot = add({ item: 'No spot' }); d = J(G.saveGearCheck(Object.assign({ cid: 'c4', target: 'No location yet', kind: 'Quarterly', items: [{ id: nospot, st: 'ok', loc: 'Dive locker' }] }, W2))); assert.strictEqual(gx(d, nospot).loc, 'Dive locker');
  const tk = d.cyls.filter(x => x.status === 'In Service').slice(0, 2).map(x => x.id);
  d = J(G.saveGearCheck(Object.assign({ cid: 'c5', target: 'Shared cylinders', kind: 'Quarterly', items: [{ id: tk[0], st: 'damaged', note: 'Bent valve' }, { id: tk[1], st: 'missing' }] }, W2)));
  assert.strictEqual(d.cyls.find(x => x.id === tk[0]).status, 'Out of Service'); assert.strictEqual(d.cyls.find(x => x.id === tk[1]).status, 'In Service'); assert.strictEqual(d.checks[0].missing.length, 1);
  assert.strictEqual(JSON.parse(G.api_('saveGearCheck', [Object.assign({ cid: 'c6', target: 'James Maloney', kind: 'Weekly', items: [{ id: fin, st: 'missing' }] }, W2)]).t).result.checks[0].id, 'K-0006', 'callable from the app');
}
{ // Help & suggestions – v15
  const J = x => JSON.parse(JSON.stringify(x));
  let r = J(G.sendFeedback({ name: 'Matt Gruber (Berkeley EMS)', agency: 'Berkeley EMS', type: 'Problem', screen: 'Dive board', message: 'Time Out button hard to hit with gloves', device: 'iPhone', build: '123' }));
  assert.ok(/^F-\d{4}$/.test(r.id));
  const r2 = J(G.sendFeedback({ name: 'Chris Savage', type: 'Bogus', message: '=SUM(A1)' }));
  assert.ok(r2.id > r.id);
  assert.throws(() => G.sendFeedback({ name: 'X', message: '' }), /Say what happened/);
  assert.throws(() => G.sendFeedback({ message: 'hi there' }), /Sign in/);
  let mine = J(G.myFeedback('matt gruber (berkeley ems)')); assert.strictEqual(mine.length, 1); assert.strictEqual(mine[0].status, 'New');
  assert.strictEqual(J(G.getData()).feedbackNew, 2);
  assert.throws(() => G.listFeedback({ name: 'Chris Savage', pin: 'nope' }));
  let all = J(G.listFeedback(A)); assert.strictEqual(all.length, 2); assert.strictEqual(all[1].type, 'Problem');
  assert.strictEqual(all.find(f => f.id === r2.id).type, 'Suggestion', 'unknown type becomes Suggestion');
  assert.ok(all.find(f => f.id === r2.id).message.startsWith("'"), 'formula-looking text is defused');
  all = J(G.updateFeedback(A, r.id, 'Planned', 'Bigger button coming'));
  mine = J(G.myFeedback('Matt Gruber (Berkeley EMS)')); assert.strictEqual(mine[0].status, 'Planned'); assert.strictEqual(mine[0].reply, 'Bigger button coming');
  assert.throws(() => G.updateFeedback(A, r.id, 'Maybe', ''), /Pick a status/);
  assert.strictEqual(J(G.getData()).feedbackNew, 1);
}
console.log('Code.gs mock: all checks passed');
