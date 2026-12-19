# Report buttons make real PDFs (12/17/2026: window.print() does nothing in the iPhone home-screen app).
# Run from src/app after build.py. Prints "errors: []" when clean; PDFs + page images go to $SHOTS.
import asyncio, os, base64, subprocess
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)
CASES = [  # route, sel, button, text that must be in the PDF
    ('print', None, '#pGo', ['INSPECTION & HYDROSTATIC', 'Next Hydro', 'DEMO']),
    ('gearrep', None, '#grPrint', ['ISSUED EQUIPMENT REPORT', 'Owned by', 'Chris Savage']),
    ('issue', 'Chris Savage', '#isGo', ['ISSUED EQUIPMENT RECORD', 'Diver signature', 'Team-issued equipment']),
    ('divestats', None, '#dsPrint', ['DIVE TIME REPORT', 'Training']),
    ('sog', None, '#sogPrint', ['300.17']),
    ('ready', None, '#rdPrint', ['TEAM READINESS', 'Kevin Pool', 'Medical', 'Not on file']),
]
async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto('file://' + os.path.abspath('Index.html')); await pg.wait_for_timeout(600)
        await pg.evaluate("localStorage.setItem('sfrdive_scope','all'); S.scope=undefined; S.me={name:'Chris Savage',unit:'Special Operations'}")
        await pg.evaluate("window.print=()=>{ window.__printed=true; }; 0")
        for route, sel, btn, must in CASES:
            await pg.evaluate(f"go({route!r}{', '+repr(sel) if sel else ''})"); await pg.wait_for_timeout(300)
            await pg.click(btn); await pg.wait_for_selector('text=PDF ready', timeout=15000)
            href = await pg.eval_on_selector('#sheet a[download]', 'a=>a.href')
            name = await pg.eval_on_selector('#sheet a[download]', 'a=>a.download')
            b64 = await pg.evaluate("async u=>{ const r=await fetch(u), a=new Uint8Array(await r.arrayBuffer()); let s=''; a.forEach(c=>s+=String.fromCharCode(c)); return btoa(s); }", href)
            out = os.path.join(SHOTS, 'rep_' + route + '.pdf'); open(out, 'wb').write(base64.b64decode(b64))
            txt = subprocess.run(['pdftotext', '-layout', out, '-'], capture_output=True, text=True)
            assert txt.returncode == 0, (route, txt.stderr)
            for m in must: assert m.lower() in txt.stdout.lower(), (route, m, txt.stdout[:600])
            assert name.endswith('.pdf') and '/' not in name, name
            subprocess.run(['pdftoppm', '-r', '60', '-png', '-f', '1', '-l', '1', out, os.path.join(SHOTS, 'rep_' + route)])
            assert not await pg.evaluate("!!window.__printed"), route + ' fell back to window.print'
            await pg.evaluate("closeSheet()")
        await b.close()
    print('errors:', errors)
asyncio.run(main())
