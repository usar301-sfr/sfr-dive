"""Two phones on one shared dive board, both talking to the real Code.gs (tests/gs/gs_server.js).
Run from src/app: python3 tests/test_share.py   (prints "errors: []" when clean)"""
import asyncio, os, sys, json, subprocess, time, urllib.request, tempfile, shutil
from playwright.async_api import async_playwright
PORT = 8767; WEB = 8773; API = 'https://fake-gas.test/exec'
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
            A = await phone('Chris Savage'); B = await phone('Ryan Howlett')
            # phone A starts a training board and adds Kevin on surface-supplied air
            await A.evaluate("go('forms')"); await A.wait_for_timeout(200); await A.click('#pkNewT'); await A.wait_for_timeout(300)
            await A.fill('#pkTitle', 'Shared test'); await A.dispatch_event('#pkTitle', 'change')
            await A.click('#pkAddDiver'); await A.select_option('#sheet [data-f="diver"]', 'Kevin Pool'); await A.click('#adGo'); await A.wait_for_timeout(300)
            for i in range(12): await A.locator('#sheet [data-ck]').nth(i).check()
            await A.fill('#sheet [data-f="bpSys"]', '128'); await A.fill('#sheet [data-f="pulse"]', '72')   # vitals – must stay on phone A
            await A.fill('#sheet [data-f="airPsi"]', '3000'); await A.select_option('#sheet [data-f="supervisor"]', 'David Hanley'); await A.click('#ckSave'); await A.wait_for_timeout(1500)
            assert 'Shared live with the team' in await A.inner_text('#pkSync'), await A.inner_text('#pkSync')
            # phone B finds it under Team dive boards and joins
            await B.evaluate("go('forms')"); await B.wait_for_timeout(1500)
            assert 'Training – Shared test' in await B.inner_text('#view'), await B.inner_text('#view')
            await B.click('[data-join]'); await B.wait_for_timeout(600)
            assert await B.evaluate("S.route") == 'packet' and await B.locator('.bcard').count() == 1
            kb = await B.evaluate("pktById(S.sel).items[0]"); assert kb['diver'] == 'Kevin Pool' and 'bpSys' not in kb and 'pulse' not in kb and kb['supervisor'] == 'David Hanley', kb
            # B stamps Time In → A sees Kevin in the water within a few seconds
            await B.click('.bcard [data-stamp="timeIn"]'); await B.wait_for_timeout(5500)
            ka = await A.evaluate("pktById(S.sel).items[0]"); assert ka['timeIn'] and ka['timeInBy'] == 'Ryan Howlett' and ka['bpSys'] == '128', ka
            assert '1 in the water' in (await A.inner_text('#diveBar')).lower()
            # A logs an air check → B sees it
            await A.click('.bcard [data-air]'); await A.wait_for_timeout(250); await A.fill('#acPsi', '2100'); await A.click('#acGo'); await A.wait_for_timeout(5500)
            assert '2100 psi' in await B.inner_text('.bcard'), await B.inner_text('.bcard')
            await B.screenshot(path='/tmp/sfrdive_shots/46_shared_B.png')
            # both stamp Time Out at the same moment – one time is kept everywhere
            await asyncio.gather(A.click('.bcard [data-stamp="timeOut"]'), B.click('.bcard [data-stamp="timeOut"]')); await A.wait_for_timeout(300)
            await A.fill('#toPsi', '1000'); await B.fill('#toPsi', '1100')   # Time Out asks for PSI out (12/17/2026)
            await asyncio.gather(A.click('#toGo'), B.click('#toGo')); await A.wait_for_timeout(6000)
            ta = await A.evaluate("pktById(S.sel).items[0].timeOut"); tb = await B.evaluate("pktById(S.sel).items[0].timeOut"); assert ta and ta == tb, (ta, tb)
            # B adds a diver from its phone → A gets the new card
            await B.click('#pkAddDiver'); await B.select_option('#sheet [data-f="diver"]', 'Chad Lobo'); await B.click('#adGo'); await B.wait_for_timeout(300)
            await B.evaluate("closeSheet()"); await B.wait_for_timeout(5500)
            assert await A.locator('.bcard').count() == 2 and 'Chad Lobo' in await A.inner_text('#view')
            assert await A.evaluate("pktById(S.sel).items.find(i=>i.diver==='Chad Lobo').tag") == '2'
            # A ends the board for everyone → B is told
            await A.click('#pkEnd'); await A.wait_for_timeout(250); await A.click('#endGo'); await A.click('#endGo'); await A.wait_for_timeout(600); assert await A.evaluate("S.route") == 'forms'
            await B.wait_for_timeout(5500); assert 'Ended on another phone' in await B.inner_text('#pkSync'), await B.inner_text('#pkSync')
            # incident board: B sees it on the Overview banner; C joins from the invite link; witness forms stay on A
            await A.evaluate("go('forms')"); await A.wait_for_timeout(200); await A.click('#pkNew'); await A.wait_for_timeout(300)
            await A.fill('#pkCase', '26-0099'); await A.dispatch_event('#pkCase', 'change')
            await A.evaluate("(()=>{ const q=pktById(S.sel); q.items.push(Object.assign(blankItem('witness'),{name:'Jane Witness', ssn:'123-45-6789'})); putPacket(q); render(); })()")
            await A.click('#pkAddDiver'); await A.select_option('#sheet [data-f="diver"]', 'Ethen Woods'); await A.click('#adGo'); await A.wait_for_timeout(300)
            await A.evaluate("closeSheet()"); await A.wait_for_timeout(1500)
            iid = await A.evaluate("S.sel")
            await A.click('[data-invite]'); await A.wait_for_timeout(250)
            link = await A.evaluate("boardLink(S.sel)"); assert link.endswith('?b=' + iid) and await A.locator('#sheet img[alt*="QR"]').count() == 1
            await A.evaluate("closeSheet()")
            await B.evaluate("go('home')"); await B.wait_for_timeout(1800)
            hv = (await B.inner_text('#view')).lower(); assert 'incident dive board' in hv and 'case 26-0099' in hv, hv[:400]
            await B.click('[data-join="' + iid + '"]'); await B.wait_for_timeout(700)
            assert await B.evaluate("S.route") == 'packet' and 'Ethen Woods' in await B.inner_text('#view') and 'Jane Witness' not in await B.inner_text('#view')
            C = await phone('David Hanley')
            await C.goto(APP + "?b=" + iid); await C.wait_for_timeout(1800)
            assert await C.evaluate("S.route") == 'packet' and await C.evaluate("S.sel") == iid, await C.evaluate("[S.route,S.sel]")
            cv = (await C.inner_text('#view')).lower(); assert 'case 26-0099' in cv and 'ethen woods' in cv and 'jane witness' not in cv, cv[:300]
            assert '123-45-6789' not in json.dumps(await C.evaluate("packets()"))
            # C runs Ethen's check and stamps him in → A and B both see it
            await C.click('.bcard [data-chk]'); await C.wait_for_timeout(250)
            for i in range(12): await C.locator('#sheet [data-ck]').nth(i).check()
            await C.fill('#sheet [data-f="airPsi"]', '2800'); await C.select_option('#sheet [data-f="supervisor"]', 'Chris Savage'); await C.click('#ckSave'); await C.wait_for_timeout(300); await C.click('.bcard [data-stamp="timeIn"]'); await C.wait_for_timeout(5500)
            assert (await A.evaluate("pktById(S.sel).items.find(i=>i.diver==='Ethen Woods').timeInBy")) == 'David Hanley'
            assert '1 in the water' in (await B.inner_text('#diveBar')).lower()
            await C.screenshot(path='/tmp/sfrdive_shots/47_join_link.png')
            # D joins by typing the 4-digit board code on the Overview
            code = await A.evaluate("pktById(%r).code" % iid); assert code and len(code) == 4 and code.isdigit(), code
            assert code in await A.inner_text('#pkSync')
            await A.click('[data-invite]'); await A.wait_for_timeout(200); assert code in await A.inner_text('#sheet'); await A.evaluate("closeSheet()")
            D = await phone('James Maloney')
            await D.evaluate("go('home')"); await D.wait_for_timeout(300)
            await D.fill('#jcIn', '00' if code != '0000' else '11'); await D.click('#jcGo'); await D.wait_for_timeout(600)
            assert await D.evaluate("S.route") == 'home'   # wrong/short code: stays put
            wrong = '1234' if code != '1234' else '4321'
            await D.fill('#jcIn', wrong); await D.wait_for_timeout(800); assert await D.evaluate("S.route") == 'home'
            await D.fill('#jcIn', ''); await D.type('#jcIn', code, delay=60); await D.wait_for_timeout(1500)
            assert await D.evaluate("[S.route, S.sel]") == ['packet', iid], await D.evaluate("[S.route, S.sel]")
            assert 'ethen woods' in (await D.inner_text('#view')).lower()
            await D.screenshot(path='/tmp/sfrdive_shots/49_code_join.png')
            # phone A loses signal mid-dive: still works, changes wait, then send when the signal is back
            await A.evaluate("go('packet', %r)" % iid); await A.wait_for_timeout(300)
            await A.ctx.set_offline(True); A.state['off'] = True; await A.wait_for_timeout(300)
            await A.click('#pkAddDiver'); await A.select_option('#sheet [data-f="diver"]', '__other')
            await A.fill('#sheet [data-o="diver"]', 'Sam Diver'); await A.click('#adGo'); await A.wait_for_timeout(200)
            assert await A.locator('#sheet.open').count() == 1   # agency required for an outside diver
            await A.select_option('#sheet [data-oa="diver"]', 'SCDNR'); await A.click('#adGo'); await A.wait_for_timeout(300)
            await A.evaluate("closeSheet()"); await A.wait_for_timeout(4500)
            st = await A.inner_text('#pkSync'); assert 'No signal' in st and 'will send when the signal is back' in st, st
            assert 'Sam Diver (SCDNR)' in await A.inner_text('#view')
            assert 'Sam Diver' not in await B.inner_text('#view')
            # reload with no signal: last loaded data and the board are still there
            await A.reload()
            try: await A.wait_for_function("typeof S!=='undefined' && !!S.stale", timeout=15000)
            except Exception:
                print("DBG", await A.evaluate("[typeof S, S.stale, S.divers.length, (sget(DATA_KEY)||'').length, navigator.onLine, S.route, $('#status').textContent, location.href]")); raise
            assert 'Kevin Pool' in await A.evaluate("JSON.stringify(S.divers)") and await A.evaluate("S.stale") is not None
            await A.evaluate("go('packet', %r)" % iid); await A.wait_for_timeout(300); assert 'Sam Diver (SCDNR)' in await A.inner_text('#view')
            await A.ctx.set_offline(False); A.state['off'] = False; await A.wait_for_timeout(6000)
            assert 'Sam Diver (SCDNR)' in await B.inner_text('#view'), 'B never got the offline change'
            assert 'Shared live' in await A.inner_text('#pkSync')
            # the outside diver is remembered for next time under "Other agencies"
            await A.click('#pkAddDiver'); await A.wait_for_timeout(200)
            assert await A.locator('#sheet [data-f="diver"] optgroup[label="Mutual aid & other agencies (not on the roster)"] option', has_text='Sam Diver (SCDNR)').count() == 1
            await A.evaluate("closeSheet()")
            await b.close()
    finally:
        srv.kill(); web.kill()
    print("errors:", errs); sys.exit(1 if errs else 0)
asyncio.run(main())
