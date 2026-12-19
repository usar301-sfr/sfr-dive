"""Item 4 reliability (Chief 12/19/2026): status indicator, last sync, conflicts kept from overwriting, air checks merge, which phones are on a board
and outdated warnings, recovering the board on reopen with timers intact, paper backup board, alarm/screen check – two phones on the real Code.gs.
Run from src/app: python3 tests/test_reliability.py   (prints "errors: []" when clean)"""
import asyncio, os, sys, json, subprocess, time, urllib.request, tempfile, shutil, base64
from playwright.async_api import async_playwright
PORT = 8807; WEB = 8813; API = 'https://fake-gas.test/exec'
APP = f'http://127.0.0.1:{WEB}/index.html'   # served like the real site (file:// pages don't keep storage reliably across a reload)
async def main():
    srv = subprocess.Popen(['node', 'tests/gs/gs_server.js', str(PORT)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    site = tempfile.mkdtemp(prefix='sfrdive_site_')   # laid out like the live site: index.html + the offline helper
    shutil.copy('Index.html', os.path.join(site, 'index.html')); shutil.copy('../../sw.js', site)
    web = subprocess.Popen([sys.executable, '-m', 'http.server', str(WEB), '--bind', '127.0.0.1'], cwd=site, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
            async def phone(name):
                ctx = await b.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2)
                await ctx.add_init_script(f"window.SFRDIVE_API={json.dumps(API)}; localStorage.setItem('sfrdive_me', JSON.stringify({{name:{json.dumps(name)}, unit:'Special Operations'}}));")
                state = {'off': False}
                async def relay(route):
                    if state['off']: await route.abort('internetdisconnected'); return
                    body = route.request.post_data or '{}'
                    req = urllib.request.Request(f'http://127.0.0.1:{PORT}/', data=body.encode(), headers={'Content-Type': 'text/plain'})
                    out = await asyncio.get_event_loop().run_in_executor(None, lambda: urllib.request.urlopen(req).read())
                    await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=out)
                await ctx.route(API + '*', relay)
                for host in ("https://api.weather.gov/**", "https://nominatim.openstreetmap.org/**", "https://api.tidesandcurrents.noaa.gov/**", "https://fonts.googleapis.com/**", "https://fonts.gstatic.com/**"):
                    await ctx.route(host, lambda r: r.abort())
                pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(name + ': ' + str(e))); pg.ctx = ctx; pg.state = state
                await pg.goto(APP); await pg.wait_for_timeout(900)
                return pg
            A = await phone('Chris Savage'); B = await phone('David Hanley')
            for X in (A, B): await X.evaluate("STALE_SEC=12; localStorage.setItem('sfrdive_boardview','cards')")
            pill = lambda X: X.inner_text('#status')
            assert (await pill(A)).startswith('Online'), await pill(A)
            await A.click('#hqTrn'); await A.wait_for_timeout(300); pid = await A.evaluate("S.sel")
            await A.click('#pkAddDiver'); await A.select_option('#sheet [data-f="diver"]', 'Kevin Pool'); await A.click('#adGo'); await A.wait_for_timeout(300); await A.evaluate("closeSheet()")
            await A.click('.bcard [data-stamp="timeIn"]'); await A.wait_for_timeout(2500)
            code = await A.evaluate(f"pktById('{pid}').code"); await B.fill('#jcIn', code); await B.wait_for_timeout(3500)
            assert await B.evaluate(f"pktById('{pid}').items[0].timeIn")
            # who's on the board
            await A.wait_for_timeout(4500); s = await A.inner_text('#pkSync'); assert 'This phone' in s and 'Hanley D.' in s, s
            # 1) conflict: B goes offline and sets the tender to Ryan; A sets Chad and syncs first -> B's change is refused, both show Chad
            B.state['off'] = True; await B.wait_for_timeout(500)
            await B.evaluate(f"(()=>{{ const q=pktById('{pid}'); q.items[0].tender='Ryan Howlett'; putPacket(q); }})()")
            await A.evaluate(f"(()=>{{ const q=pktById('{pid}'); q.items[0].tender='Chad Lobo'; putPacket(q); }})()"); await A.wait_for_timeout(2500)
            assert (await pill(B)).startswith('Offline'), await pill(B)
            await B.evaluate(f"go('packet','{pid}')"); await B.wait_for_timeout(14000)   # longer than STALE_SEC
            assert 'last synced this board' in await B.inner_text('#pkSync'), 'B warns its own board is old'
            await A.wait_for_timeout(1500); assert 'may be out of date' in await A.inner_text('#pkSync'), 'A warns that B has gone quiet'
            await A.screenshot(path='/tmp/sfrdive_shots/95_stale_A.png')
            B.state['off'] = False; await B.evaluate("window.dispatchEvent(new Event('online'))"); await B.wait_for_timeout(6000)
            assert await B.evaluate(f"pktById('{pid}').items[0].tender") == 'Chad Lobo' == await A.evaluate(f"pktById('{pid}').items[0].tender")
            # 2) air checks logged on both phones at once are both kept
            await asyncio.gather(A.evaluate(f"(()=>{{ const q=pktById('{pid}'); q.items[0].airChecks=(q.items[0].airChecks||[]).concat([{{t:'10:00:00',psi:'2500'}}]); putPacket(q); }})()"),
                                 B.evaluate(f"(()=>{{ const q=pktById('{pid}'); q.items[0].airChecks=(q.items[0].airChecks||[]).concat([{{t:'10:00:05',psi:'2450'}}]); putPacket(q); }})()"))
            await A.wait_for_timeout(9000)
            aa = await A.evaluate(f"pktById('{pid}').items[0].airChecks.map(a=>a.psi)"); bb = await B.evaluate(f"pktById('{pid}').items[0].airChecks.map(a=>a.psi)")
            assert sorted(aa) == ['2450','2500'] and aa == bb, (aa, bb)
            # 3) Sync failed shows when the server errors
            await A.evaluate("NET.err='Server error 500'; netDraw()"); assert (await pill(A)).startswith('Sync failed'); await A.evaluate("NET.err=''; NETSIG=''; netDraw()")
            await A.evaluate("netSheet()"); await A.wait_for_timeout(200); ns = await A.inner_text('#sheet'); assert 'Last successful sync' in ns and 'Works with no signal' in ns and 'Needs signal' in ns
            await A.screenshot(path='/tmp/sfrdive_shots/96_netsheet.png'); await A.evaluate("closeSheet()")
            # 4) close and reopen: straight back to the board, timer still counting from Time In
            before = await A.evaluate(f"spanSec(pktById('{pid}').items[0].timeIn, nowHms())")
            await A.evaluate("go('home')"); await A.reload(); await A.wait_for_timeout(1500)
            assert await A.evaluate("[S.route, S.sel]") == ['packet', pid], await A.evaluate("[S.route, S.sel]")
            assert await A.evaluate(f"spanSec(pktById('{pid}').items[0].timeIn, nowHms())") >= before
            assert await A.locator('#sndOn').count() == 1, 'asks for a tap to turn on alarm sound'
            await A.screenshot(path='/tmp/sfrdive_shots/97_reopen.png')
            # 5) paper backup board – blank and filled
            for fill in ('null', f"pktById('{pid}')"):
                b64 = await A.evaluate(f"paperPdf({fill}).then(b=>b.arrayBuffer()).then(a=>btoa(String.fromCharCode(...new Uint8Array(a))))")
                open('/tmp/sfrdive_shots/paper_'+('blank' if fill=='null' else 'filled')+'.pdf','wb').write(base64.b64decode(b64))
            # 6) alarm & screen check runs and reports
            await A.evaluate("deviceCheckSheet()"); await A.click('#dcGo'); await A.wait_for_timeout(800); d = await A.inner_text('#dcOut')
            assert 'Alarm sound' in d and 'screen' in d.lower(), d
            await b.close()
    finally:
        srv.terminate(); web.terminate(); shutil.rmtree(site, ignore_errors=True)
    print('errors:', errs)
asyncio.run(main())
