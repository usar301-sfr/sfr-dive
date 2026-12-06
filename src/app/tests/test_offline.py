"""The app opens with no signal (sw.js). Serves the published copy from the repo root like GitHub Pages.
Run from src/app after copying the builds to the root: python3 tests/test_offline.py"""
import asyncio, os, sys, subprocess, time
from playwright.async_api import async_playwright
ROOT = os.path.abspath('../..'); PORT = 8771
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
            ctx = await b.new_context(viewport={"width": 390, "height": 844})
            await ctx.add_init_script("localStorage.setItem('sfrdive_me', JSON.stringify({name:'Chris Savage', unit:'Special Operations'}));")
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
            for path in ('/sandbox/', '/'):
                await pg.goto(f'http://127.0.0.1:{PORT}{path}'); await pg.wait_for_timeout(800)
                await pg.evaluate("navigator.serviceWorker.ready.then(()=>1)"); await pg.reload(); await pg.wait_for_timeout(800)
                assert await pg.evaluate("!!navigator.serviceWorker.controller"), path + ' not controlled'
            # no signal: both copies still open, the sandbox board still works
            await ctx.set_offline(True)
            await pg.goto(f'http://127.0.0.1:{PORT}/sandbox/?c=80-1'); await pg.wait_for_timeout(1000)
            assert 'DIVE TEAM' in (await pg.inner_text('header')).upper() and await pg.evaluate("S.route") == 'one'
            await pg.evaluate("go('forms')"); await pg.wait_for_timeout(200); await pg.click('#pkNewT'); await pg.wait_for_timeout(300)
            await pg.click('#pkAddDiver'); await pg.select_option('#sheet [data-f="diver"]', 'Kevin Pool'); await pg.click('#adGo'); await pg.wait_for_timeout(300)
            assert await pg.locator('.bcard').count() == 1
            await pg.goto(f'http://127.0.0.1:{PORT}/'); await pg.wait_for_timeout(1500)
            assert 'DIVE TEAM' in (await pg.inner_text('header')).upper()
            await ctx.set_offline(False); await b.close()
    finally:
        srv.kill()
    errs = [e for e in errs if 'Failed to fetch' not in e]
    print("errors:", errs); sys.exit(1 if errs else 0)
asyncio.run(main())
