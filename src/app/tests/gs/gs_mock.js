// Minimal Google Sheets / Apps Script stand-in to exercise Code.gs. Run from src/app: node tests/gs/gs_mock.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
function makeSheet(name) {
  const sh = { name, data: [], fmt: {}, frozen: 0,
    getLastRow() { let n = this.data.length; while (n && this.data[n - 1].every(v => v === '' || v == null)) n--; return n; },
    getRange(r, c, nr, nc) {
      if (typeof r === 'string') return { setNumberFormat: f => { sh.fmt[r] = f; return this; } };
      nr = nr || 1; nc = nc || 1; const s = this;
      const ensure = () => { while (s.data.length < r + nr - 1) s.data.push([]); };
      const rng = {
        setValues(v) { ensure(); v.forEach((row, i) => row.forEach((x, j) => { s.data[r - 1 + i][c - 1 + j] = x; })); return rng; },
        getValues() { return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const row = s.data[r - 1 + i] || []; const v = row[c - 1 + j]; return v === undefined ? '' : v; })); },
        getDisplayValues() { return rng.getValues().map(row => row.map(v => String(v))); },
        setFormula(f) { ensure(); s.data[r - 1][c - 1] = f; return rng; },
        setValue(v) { ensure(); s.data[r - 1][c - 1] = v; return rng; },
        setNumberFormat() { return rng; }, setFontWeight() { return rng; }, setBackground() { return rng; }, setFontColor() { return rng; }
      };
      return rng;
    },
    setFrozenRows(n) { this.frozen = n; }, deleteRow(r) { this.data.splice(r - 1, 1); }
  };
  return sh;
}
const sheets = [makeSheet('Sheet1')];
const ss = { getSheetByName: n => sheets.find(s => s.name === n) || null, insertSheet: n => { const s = makeSheet(n); sheets.push(s); return s; },
  getSheets: () => sheets, deleteSheet: s => sheets.splice(sheets.indexOf(s), 1) };
const cache = {};
const ctx = { console, Date, JSON, Math, String, Number, Object, Array, RegExp, Error,
  SpreadsheetApp: { getActive: () => ss },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
  HtmlService: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Code.gs', 'utf8') + '\nthis.__t={setup,getData,logEntry,adminLogin,saveCyl,deleteCyl,api_,readCyls_,gearEntry,deleteGear,saveDiver,saveDive,deleteDive};', ctx);
const G = ctx.__t, cyl = () => ss.getSheetByName('Cylinders');
const err = (f, re) => { try { f(); } catch (e) { assert.match(e.message, re); return; } assert.fail('expected error ' + re); };

G.setup();
assert.deepStrictEqual(sheets.map(s => s.name), ['Cylinders', 'Log', 'Gear', 'Divers', 'Dives', 'Crew', 'Admins']);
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
err(() => G.saveDiver({ name: 'Chris Savage', pin: 'bad' }, { name: 'Y' }), /Wrong PIN/);
d = G.deleteGear(A, 'G-0002'); assert.strictEqual(d.gear.length, 1); assert.match(d.log[0].notes, /Deleted/);
// ---- team dive log ----
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const td = iso(new Date());
const SD = (dive) => G.saveDive({ name: 'Chris Savage', unit: 'Special Operations', dive });
const base = { date: td, type: 'Training', site: 'Test lake', water: 'Pond / lake', temp: '72', vis: '4', current: 'None', notes: 'Search patterns',
  people: [{ diver: 'Kevin Pool', role: 'Primary diver', depth: '32', bottom: '25', cyl: '80-1', psiStart: '3000', psiEnd: '1500' },
           { diver: 'Ryan Howlett', role: 'Tender' }, { diver: 'Mutual Aid Diver', role: 'Backup diver', depth: '20', bottom: '5' }] };
d = SD(base);
let dv = d.dives[0];
assert.strictEqual(dv.id, 'DV-0001'); assert.strictEqual(dv.people.length, 3); assert.strictEqual(dv.people[0].depth, 32); assert.strictEqual(dv.temp, 72);
assert.strictEqual(dv.loggedBy, 'Chris Savage – Special Operations'); assert.strictEqual(d.log[0].action, 'DIVE'); assert.match(d.log[0].notes, /3 on scene, 2 in the water, max 32 ft/);
assert.strictEqual(ss.getSheetByName('Dives').data.length, 4);   // header + 3 people
err(() => SD(Object.assign({}, base, { date: '2099-01-01' })), /future/);
err(() => SD(Object.assign({}, base, { date: '2026-02-30' })), /date/);
err(() => SD(Object.assign({}, base, { site: '' })), /site/);
err(() => SD(Object.assign({}, base, { type: 'Party' })), /type/);
err(() => SD(Object.assign({}, base, { people: [] })), /at least one/);
err(() => SD(Object.assign({}, base, { people: [{ diver: 'A', role: 'Tender' }, { diver: 'a', role: 'Tender' }] })), /twice/);
err(() => SD(Object.assign({}, base, { people: [{ diver: 'A', role: 'Primary diver', depth: '400' }] })), /max depth/);
err(() => SD(Object.assign({}, base, { people: [{ diver: 'A', role: 'Primary diver', psiStart: '1000', psiEnd: '2000' }] })), /end psi/);
err(() => SD(Object.assign({}, base, { people: [{ diver: 'A', role: 'Primary diver', cyl: 'NOPE' }] })), /unknown cylinder/);
err(() => G.saveDive({ dive: base }), /Sign in/);
// second dive, then edit the first: its rows are replaced, ID and logger kept
d = SD(Object.assign({}, base, { type: 'Call', incident: '26-0001', site: 'River' }));
assert.strictEqual(d.dives.find(x => x.type === 'Call').id, 'DV-0002');
d = G.saveDive({ name: 'Kevin Pool', unit: '', dive: Object.assign({}, base, { id: 'DV-0001', site: 'Test lake (north)', people: [base.people[0]] }) });
dv = d.dives.find(x => x.id === 'DV-0001');
assert.strictEqual(dv.site, 'Test lake (north)'); assert.strictEqual(dv.people.length, 1); assert.strictEqual(dv.loggedBy, 'Chris Savage – Special Operations');
assert.strictEqual(dv.updatedBy, 'Kevin Pool'); assert.strictEqual(d.log[0].action, 'DIVEEDIT');
assert.strictEqual(ss.getSheetByName('Dives').data.filter(r => r[0] === 'DV-0001').length, 1);
err(() => SD(Object.assign({}, base, { id: 'DV-0099' })), /not found/);
err(() => G.deleteDive({ name: 'Chris Savage', pin: 'bad' }, 'DV-0002'), /Wrong PIN/);
d = G.deleteDive(A, 'DV-0002'); assert.strictEqual(d.dives.length, 1); assert.match(d.log[0].notes, /Deleted/);
// PIN lockout after 5 wrong tries
for (let i = 0; i < 5; i++) err(() => G.adminLogin({ name: 'Chris Savage', pin: '1' }), /Wrong PIN/);
err(() => G.adminLogin(A), /Too many/);
// API wrapper
assert.match(G.api_('nope', []).t, /Unknown request/);
assert.ok(JSON.parse(G.api_('getData', []).t).result.cyls.length === 2);
console.log('Code.gs mock: all checks passed');
