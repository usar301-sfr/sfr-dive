// Runs the real Code.gs on the Sheets stand-in from gs_mock.js and serves it like the Apps Script web app.
// Used by tests/test_share.py (two phones on one shared dive board). Run from src/app: node tests/gs/gs_server.js <port>
const fs = require('fs'), http = require('http');
const src = fs.readFileSync(__dirname + '/gs_mock.js', 'utf8');
const head = src.slice(0, src.indexOf('const G = ctx.__t'));          // the mock environment + Code.gs, no assertions
const env = new Function('require', head + '\nreturn { ctx, sheets };')(require);
const G = env.ctx.__t; G.setup();
if (process.env.TEST_ADMIN_PIN) env.sheets.find(s => s.name === 'Admins').getRange(2, 2).setValue(process.env.TEST_ADMIN_PIN);   // tests that need admin (team PIN)
const port = Number(process.argv[2] || 8765);
http.createServer((req, res) => {
  let body = ''; req.on('data', c => { body += c; });
  req.on('end', () => {
    let out; try { const b = JSON.parse(body || '{}'); out = G.api_(b.fn, b.args || []).t; } catch (e) { out = JSON.stringify({ error: String(e.message || e) }); }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(out);
  });
}).listen(port, '127.0.0.1', () => console.log('gs_server on ' + port));
