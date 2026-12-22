"""Adjusting dive times (Chief 12/19/2026) and empty boards, on two phones against the real Code.gs (tests/gs/gs_server.js).
Run from src/app: python3 tests/test_times.py   (prints "errors: []" when clean)"""
import asyncio, os, sys, json, subprocess, time, urllib.request, tempfile, shutil
from playwright.async_api import async_playwright
PORT = 8787; WEB = 8793; API = 'https://fake-gas.test/exec'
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
            # 1) an empty board is not shared and is gone once you leave it
            await A.click('#hqTrn'); await A.wait_for_timeout(1500)
            assert 'Not shared yet' in await A.inner_text('#pkSync'), await A.inner_text('#pkSync')
            assert await A.evaluate("api.listBoards().then(l=>l.length)") == 0
            await A.click('[data-bn="home"]'); await A.wait_for_timeout(300)
            assert await A.evaluate("packets().length") == 0, 'empty board kept'
            # 2) a real board: Kevin checked, Time In stamped, B joins
            await A.click('#hqTrn'); await A.wait_for_timeout(300); pid = await A.evaluate("S.sel")
            await A.click('#pkAddDiver'); await A.select_option('#sheet [data-f="diver"]', 'Kevin Pool'); await A.click('#adGo'); await A.wait_for_timeout(300)
            await A.evaluate("document.querySelectorAll('#sheet [data-ckgrp]').forEach(b=>b.click())"); await A.fill('#sheet [data-f="airPsi"]', '3000'); await A.fill('#sheet [data-f="altPsi"]', '3000'); await A.fill('#sheet [data-f="weightLbs"]', '14')
            await A.select_option('#sheet [data-f="supervisor"]', 'David Hanley'); await A.click('#ckSave'); await A.wait_for_timeout(1800)
            code = await A.evaluate(f"pktById('{pid}').code"); assert code and len(code) == 4, code
            assert await A.evaluate("api.listBoards().then(l=>l.length)") == 1
            await A.evaluate("localStorage.setItem('sfrdive_boardview','cards'); render()"); await A.wait_for_timeout(200)
            await A.click('.bcard [data-stamp="timeIn"]'); await A.wait_for_timeout(300)
            t_in = await A.evaluate(f"pktById('{pid}').items[0].timeIn")
            await B.fill('#jcIn', code); await B.wait_for_timeout(3000)
            assert await B.evaluate(f"pktById('{pid}').items[0].timeIn") == t_in
            # 3) A sets Time In 5 minutes earlier; B gets the correction (server accepts a fix)
            await A.click('.bcard [data-tedit="timeIn"]'); await A.wait_for_timeout(250)
            assert await A.locator('#tWheel .wcol').count() == 3   # scroll wheel: hours : minutes : seconds
            await A.evaluate("setWheel(shiftHms(wheelVal(),-5))"); await A.wait_for_timeout(250); await A.click('#teGo'); await A.wait_for_timeout(200)
            assert await A.evaluate(f"pktById('{pid}').items[0].timeIn") == t_in, 'saved without a reason'
            await A.click('#sheet [data-why="Tapped late"]'); await A.screenshot(path='/tmp/sfrdive_shots/70_time_edit.png')
            await A.click('#teGo'); await A.wait_for_timeout(300)
            it = await A.evaluate(f"pktById('{pid}').items[0]")
            assert it['timeInWas'] == t_in and it['timeIn'] != t_in and it['timeInFixBy'].startswith('Chris Savage'), it
            await A.wait_for_timeout(5000)
            assert await B.evaluate(f"pktById('{pid}').items[0].timeIn") == it['timeIn'], 'correction did not reach phone B'
            # 4) Time Out, came out 2 minutes before the tap; bottom time worked out from the corrected times
            await A.click('.bcard [data-stamp="timeOut"]'); await A.wait_for_timeout(250)
            tap = await A.evaluate(f"pktById('{pid}').items[0].timeOut"); assert tap, 'Time Out recorded the moment it was tapped'
            await A.fill('#toPsi', '1500'); await A.click('#toGo'); await A.wait_for_timeout(300)
            # came out 2 minutes before the tap: ✏️ Edit by Time Out, scroll the minutes back, give the reason
            await A.click('.bcard [data-tedit="timeOut"]'); await A.wait_for_timeout(300)
            await A.evaluate("(()=>{ const c=document.querySelector('#tWheel [data-wc=\"m\"]'); c.scrollTop-=2*WH; })()"); await A.wait_for_timeout(300)
            if await A.evaluate("wheelVal()") != await A.evaluate(f"shiftHms('{tap}',-2)"): await A.evaluate(f"setWheel(shiftHms('{tap}',-2))"); await A.wait_for_timeout(250)   # minute 00/01 can't scroll back past the hour
            await A.click('#sheet [data-why="Not tapped – time from watch / dive computer"]')
            await A.screenshot(path='/tmp/sfrdive_shots/71_timeout_earlier.png'); await A.click('#teGo'); await A.wait_for_timeout(300)
            it = await A.evaluate(f"pktById('{pid}').items[0]")
            assert it['timeOutWas'] == tap and it['timeOut'] == await A.evaluate(f"shiftHms('{tap}',-2)"), it
            assert it['bottom'] == str(round(await A.evaluate(f"spanSec('{it['timeIn']}','{it['timeOut']}')")/60)), it
            # 5) rules: no future times, Time Out after Time In
            assert 'hasn' in await A.evaluate(f"timeProblem(pktById('{pid}'), pktById('{pid}').items[0], 'timeOut', shiftHms(nowHms(),30))")
            assert 'after Time In' in await A.evaluate(f"timeProblem(pktById('{pid}'), pktById('{pid}').items[0], 'timeOut', shiftHms('{it['timeIn']}',-1))")
            # 6) undo Time Out on B (tap twice) – A sees him back in the water
            await B.wait_for_timeout(4500); await B.evaluate(f"go('packet','{pid}'); localStorage.setItem('sfrdive_boardview','cards'); render()"); await B.wait_for_timeout(300)
            await B.click('.bcard [data-tedit="timeOut"]'); await B.wait_for_timeout(250); await B.fill('#whyOther', 'Diver went back down'); await B.click('#teClr'); await B.click('#teClr'); await B.wait_for_timeout(5000)
            assert await A.evaluate(f"diveState(pktById('{pid}').items[0])") == 'in', await A.evaluate(f"pktById('{pid}').items[0]")
            log = await A.evaluate(f"pktById('{pid}').items[0].timeLog"); assert [e['why'] for e in log] == ['Tapped late', 'Not tapped – time from watch / dive computer', 'Diver went back down'], log
            # 7) changing a Time Out moves the next dive's surface interval
            r = await A.evaluate("""(()=>{ const q={date:todayIso(), items:[{id:'a',kind:'dive',diver:'X',numDives:1,timeIn:'09:00:00',timeOut:'09:30:00'},{id:'b',kind:'dive',diver:'X',numDives:2,prevOut:'09:30:00',timeIn:'09:50:00',si:'20'}]};
              S.me=S.me||{name:'T'}; setDiveTime(q, q.items[0], 'timeOut', '09:25:00', 'Tapped late'); return [q.items[0].bottom, q.items[1].prevOut, q.items[1].si, timeNote(q.items[0])]; })()""")
            assert r[:3] == ['25', '09:25:00', '25'] and '09:30 → 09:25' in r[3], r
            pdf = await A.evaluate(f"packetPdf(pktById('{pid}')).then(b=>b.size)"); assert pdf > 1000
            await b.close()
    finally:
        srv.terminate(); web.terminate(); shutil.rmtree(site, ignore_errors=True)
    print('errors:', errs)
asyncio.run(main())
