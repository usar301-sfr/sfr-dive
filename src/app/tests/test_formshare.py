"""Witness & victim forms shared on an incident board behind the team PIN (v14) – two phones against the real Code.gs.
Run from src/app: python3 tests/test_formshare.py   (prints "errors: []" when clean)"""
import asyncio, os, sys, json, subprocess, time, urllib.request, tempfile, shutil
from playwright.async_api import async_playwright
PORT = 8768; WEB = 8774; API = 'https://fake-gas.test/exec'
APP = f'http://127.0.0.1:{WEB}/index.html'
def call(fn, *args):
    req = urllib.request.Request(f'http://127.0.0.1:{PORT}/', data=json.dumps({'fn': fn, 'args': list(args)}).encode(), headers={'Content-Type': 'text/plain'})
    return json.loads(urllib.request.urlopen(req).read())
async def main():
    srv = subprocess.Popen(['node', 'tests/gs/gs_server.js', str(PORT)], env=dict(os.environ, TEST_ADMIN_PIN='4321'), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    site = tempfile.mkdtemp(prefix='sfrdive_site_'); shutil.copy('Index.html', os.path.join(site, 'index.html')); shutil.copy('../../sw.js', site)
    web = subprocess.Popen([sys.executable, '-m', 'http.server', str(WEB), '--bind', '127.0.0.1'], cwd=site, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
            async def phone(name):
                ctx = await b.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2)
                await ctx.add_init_script(f"window.SFRDIVE_API={json.dumps(API)}; localStorage.setItem('sfrdive_me', JSON.stringify({{name:{json.dumps(name)}, unit:'Special Operations'}})); localStorage.setItem('sfrdive_boardview','cards');")
                async def relay(route):
                    body = route.request.post_data or '{}'
                    req = urllib.request.Request(f'http://127.0.0.1:{PORT}/', data=body.encode(), headers={'Content-Type': 'text/plain'})
                    out = await asyncio.get_event_loop().run_in_executor(None, lambda: urllib.request.urlopen(req).read())
                    await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=out)
                await ctx.route(API + '*', relay)
                for host in ("https://api.weather.gov/**", "https://nominatim.openstreetmap.org/**", "https://api.tidesandcurrents.noaa.gov/**", "https://fonts.googleapis.com/**", "https://fonts.gstatic.com/**"):
                    await ctx.route(host, lambda r: r.abort())
                pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(name + ': ' + str(e)))
                await pg.goto(APP); await pg.wait_for_timeout(900); return pg
            A = await phone('Chris Savage'); B = await phone('Terry Boroff (BCSO)')
            # admin sets the team PIN in the app
            await A.evaluate("go('admin')"); await A.wait_for_timeout(200); await A.fill('#admPin', '4321'); await A.click('#admGo'); await A.wait_for_timeout(500)
            assert 'not set yet' in await A.inner_text('#admTP')
            await A.click('#admTP'); await A.fill('#atpIn', '246810'); await A.fill('#atpIn2', '246810'); await A.click('#atpGo'); await A.wait_for_timeout(500)
            assert call('getData')['result']['teamPinSet'] is True
            # A starts an incident board and fills a witness form (it has the PIN from setting it)
            await A.evaluate("go('forms')"); await A.wait_for_timeout(200); await A.click('#pkNew'); await A.wait_for_timeout(400)
            await A.fill('#pkCase', '26-0042'); await A.dispatch_event('#pkCase', 'change'); await A.wait_for_timeout(1200)
            assert 'Shared live' in await A.inner_text('#pkSync'), await A.inner_text('#pkSync')
            await A.click('[data-add="witness"]'); await A.wait_for_timeout(200)
            await A.fill('#sheet [data-f="name"]', 'Pat Witness'); await A.fill('#sheet [data-f="ssn"]', '000-00-1111'); await A.click('#fSave'); await A.wait_for_timeout(1500)
            assert 'shared with the team' in (await A.inner_text('#pkForms')).lower(), await A.inner_text('#pkForms')
            code = await A.evaluate("pktById(S.sel).code"); bid = await A.evaluate("S.sel")
            # B (BCSO deputy) joins with the code: sees divers but no forms until the PIN
            await B.evaluate("go('forms')"); await B.wait_for_timeout(300); await B.fill('#jcIn', code); await B.wait_for_timeout(1500)
            assert await B.evaluate("S.route") == 'packet'
            assert 'Enter team PIN' in await B.inner_text('#pkForms')
            assert await B.evaluate("pktById(S.sel).items.filter(i=>i.kind==='witness').length") == 0
            await B.click('[data-tpin]'); await B.fill('#tpIn', '111111'); await B.click('#tpGo'); await B.wait_for_timeout(800)
            assert await B.locator('#tpIn').count() == 1, 'wrong PIN keeps the PIN sheet open'
            await B.fill('#tpIn', '246810'); await B.click('#tpGo'); await B.wait_for_timeout(1500)
            assert 'Pat Witness' in await B.inner_text('#view'), 'B sees the witness form'
            # B edits it and adds a victim; A picks both up
            await B.click('text=Pat Witness'); await B.wait_for_timeout(200); await B.fill('#sheet [data-f="phone"]', '843-555-0101'); await B.click('#fSave'); await B.wait_for_timeout(300)
            await B.click('[data-add="victim"]'); await B.wait_for_timeout(200); await B.fill('#sheet [data-f="name"]', 'Victim Alpha'); await B.click('#fSave'); await B.wait_for_timeout(1500)
            for _ in range(20):
                if await A.evaluate("pktById(S.sel).items.some(i=>i.kind==='victim')"): break
                await A.wait_for_timeout(500)
            got = await A.evaluate("pktById(S.sel).items.filter(i=>i.kind!=='dive').map(i=>[i.kind,i.name,i.phone||''])")
            assert ['witness', 'Pat Witness', '843-555-0101'] in got and any(g[1] == 'Victim Alpha' for g in got), got
            # A removes the victim; it disappears on B
            await A.evaluate("render()"); await A.click('text=Victim Alpha'); await A.click('#fDel'); await A.click('#fDel'); await A.wait_for_timeout(1500)
            for _ in range(20):
                if not await B.evaluate("pktById(S.sel).items.some(i=>i.kind==='victim')"): break
                await B.wait_for_timeout(500)
            assert not await B.evaluate("pktById(S.sel).items.some(i=>i.kind==='victim')"), 'removal reached B'
            await B.evaluate("render()"); await B.wait_for_timeout(200); await B.screenshot(path='/tmp/formshare_B.png', full_page=True)
            # the Sheet holds the forms; ending the board deletes them
            rows = call('formsSync', bid, [], '246810', 'Chris Savage')['result']['forms']; assert any(f.get('ssn') == '000-00-1111' for f in rows)
            await A.click('#pkEnd'); await A.wait_for_timeout(250); await A.click('#endGo'); await A.click('#endGo'); await A.wait_for_timeout(1500)
            r = call('formsSync', bid, [], '246810', 'Chris Savage'); assert r.get('result', {}).get('gone') is True, r
            await b.close()
    except AssertionError as e:
        import traceback; traceback.print_exc(); errs.append('assert: ' + str(e))
    finally:
        srv.kill(); web.kill(); shutil.rmtree(site, ignore_errors=True)
    print('errors:', errs)
asyncio.run(main())
