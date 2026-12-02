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
vm.runInContext(fs.readFileSync('Code.gs', 'utf8') + '\nthis.__t={setup,getData,logEntry,adminLogin,saveCyl,deleteCyl,api_,readCyls_};', ctx);
const G = ctx.__t, cyl = () => ss.getSheetByName('Cylinders');
const err = (f, re) => { try { f(); } catch (e) { assert.match(e.message, re); return; } assert.fail('expected error ' + re); };

G.setup();
assert.deepStrictEqual(sheets.map(s => s.name), ['Cylinders', 'Log', 'Crew', 'Admins']);
assert.match(cyl().data[0][19], /Next Hydro/); assert.match(cyl().data[0][20], /Next Visual/);
assert.ok(ss.getSheetByName('Crew').getLastRow() > 50);
// simulate the CSV import: one row where the Sheet turned "06/2024" into a real date
const pony = ['P-1', 'Pony #1', 'Pony', 'Black', '19 cu ft', 'Catalina', 'S19', 'DOT-3AL 3000', 3000, 'TEST-P1', '09/2022', '04/2026', 'David Hanley', '1234567', 'In Service', '', '', '', ''];
const p80 = ['80-1', '80 #1', 'Primary', 'Yellow', '80 cu ft', 'Catalina', 'S80', 'DOT-3AL 3000', 3000, 'TEST-801', new Date(2024, 5, 1), '04/2026', 'David Hanley', '1234567', 'In Service', '', '', '', ''];
cyl().getRange(2, 1, 2, 19).setValues([pony, p80]);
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
assert.strictEqual(d.cyls[2].loc, 'Dive trailer'); assert.match(d.log[0].notes, /Location \/ assigned — → Dive trailer/);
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
// PIN lockout after 5 wrong tries
for (let i = 0; i < 5; i++) err(() => G.adminLogin({ name: 'Chris Savage', pin: '1' }), /Wrong PIN/);
err(() => G.adminLogin(A), /Too many/);
// API wrapper
assert.match(G.api_('nope', []).t, /Unknown request/);
assert.ok(JSON.parse(G.api_('getData', []).t).result.cyls.length === 2);
console.log('Code.gs mock: all checks passed');
