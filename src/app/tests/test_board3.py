"""Dive board item 3 (Chief 12/19/2026): accountability bar, tender/safety, SOG staffing warnings, Training/Rescue/Recovery,
instant Time Out + PSI pending, last PSI, supervisor handoff + acknowledgment, append-only history – two phones on the real Code.gs.
Run from src/app: python3 tests/test_board3.py   (prints "errors: []" when clean)"""
import asyncio, os, sys, json, subprocess, time, urllib.request, tempfile, shutil
from playwright.async_api import async_playwright
PORT = 8797; WEB = 8803; API = 'https://fake-gas.test/exec'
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
            await A.evaluate("localStorage.setItem('sfrdive_boardview','compact')")
            await A.click('#hqInc'); await A.wait_for_timeout(300); pid = await A.evaluate("S.sel")
            assert await A.evaluate(f"opMode(pktById('{pid}'))") == 'rescue'   # a new incident starts in Rescue mode
            # Kevin added with nothing checked – Time In still records (gaps written down)
            await A.click('#pkAddDiver'); await A.select_option('#sheet [data-f="diver"]', 'Kevin Pool'); await A.click('#adGo'); await A.wait_for_timeout(300); await A.evaluate("closeSheet()"); await A.wait_for_timeout(200)
            await A.click('[data-brow] [data-rstamp="timeIn"]'); await A.wait_for_timeout(300)
            it = await A.evaluate(f"pktById('{pid}').items[0]")
            assert it['timeIn'] and 'pre-dive check 0/12' in it['entryGaps'] and 'no PSI in' in it['entryGaps'], it
            assert 'tender' not in it['entryGaps'] and 'safety' not in it['entryGaps'], it   # tender / safety optional (Chief 12/19/2026)
            st = await A.text_content('.staffcard'); assert 'No dive supervisor' in st and 'no line tender' not in st and 'no safety' not in st, st
            # accountability bar: tag, Last F., agency
            bar = await A.inner_text('#diveBar'); assert 'Pool K.' in bar and 'SFR' in bar and '1' in bar, bar
            await A.wait_for_timeout(2500); code = await A.evaluate(f"pktById('{pid}').code"); assert code
            await B.fill('#jcIn', code); await B.wait_for_timeout(3500); assert await B.evaluate(f"!!pktById('{pid}')")
            # tender + safety from A's phone; B's bar shows them
            await A.evaluate(f"go('packet','{pid}'); crewSheet(pktById('{pid}'), pktById('{pid}').items[0].id)"); await A.wait_for_timeout(250)
            await A.select_option('#sheet [data-f="tender"]', 'Chad Lobo'); await A.select_option('#sheet [data-f="safety"]', 'Ryan Howlett'); await A.click('#crGo'); await A.wait_for_timeout(5000)
            await B.evaluate(f"go('packet','{pid}')"); await B.wait_for_timeout(400); bb = await B.inner_text('#diveBar'); assert 'T Lobo C.' in bb and 'S Howlett R.' in bb, bb
            # supervisor handoff: A hands to David, David acknowledges on his own phone
            await A.click('#supGo'); await A.wait_for_timeout(250); await A.select_option('#sheet [data-f="to"]', 'David Hanley'); await A.fill('#supNote', 'Kevin on the north grid'); await A.click('#supSave'); await A.wait_for_timeout(5000)
            await B.evaluate("render()"); await B.wait_for_timeout(300); assert 'waiting for Hanley D. to acknowledge' in await B.inner_text('.supcard')
            await B.screenshot(path='/tmp/sfrdive_shots/91_handoff_B.png'); await B.click('#supAck'); await B.wait_for_timeout(5000)
            q = await A.evaluate(f"pktById('{pid}')"); assert q['sup'] == 'David Hanley' and not q.get('supPend'), q.get('sup')
            assert any('acknowledged and took over' in e['what'] for e in q['events']), q['events']
            # switch to Recovery with Kevin in the water: SOG warning, switch anyway (logged); staffing now red (3 techs + support required)
            await A.click('[data-op="recovery"]'); await A.wait_for_timeout(250); assert 'all divers shall be removed' in await A.inner_text('#sheet')
            await A.click('#opGo'); await A.wait_for_timeout(300); assert await A.evaluate(f"opMode(pktById('{pid}'))") == 'recovery'
            st = await A.text_content('.staffcard'); assert 'Recovery' in st, st
            # missing safety diver: flagged only in Recovery (SOG Backup Diver), not in Training / Rescue
            for mode, want in (('recovery', True), ('rescue', False), ('training', False)):
                got = await A.evaluate("m=>staffProblems({op:m, mode:m==='training'?'training':'incident', sup:'Chris Savage', items:[{kind:'dive', id:'zz', diver:'Kevin Pool', numDives:'1', timeIn:'10:00:00', checks:{}}]}).some(c=>/no safety/.test(c.text))", mode)
                assert got == want, (mode, got)
            await A.screenshot(path='/tmp/sfrdive_shots/92_recovery_A.png', full_page=True)
            # planned dive time: starts at None, set with the scroll wheel (0–100 min)
            iid = await A.evaluate(f"pktById('{pid}').items.find(i=>i.kind==='dive').id")
            assert await A.evaluate(f"pktById('{pid}').items.find(i=>i.id==='{iid}').planMin||''") in ('',), 'new divers start with no plan'
            await A.evaluate(f"planSheet(pktById('{pid}'), '{iid}')"); await A.wait_for_timeout(300)
            assert await A.locator('#pWheel .wit').count() == 101 and await A.evaluate("planVal()") == 0
            await A.evaluate("setPlanWheel(45)"); await A.wait_for_timeout(100); assert 'on' in (await A.get_attribute('#pWheel .wit[data-v="45"]', 'class'))
            await A.screenshot(path='/tmp/sfrdive_shots/93_plan_wheel.png')
            await A.click('#plGo'); await A.wait_for_timeout(300)
            assert await A.evaluate(f"pktById('{pid}').items.find(i=>i.id==='{iid}').planMin") == '45'
            await A.evaluate(f"planSheet(pktById('{pid}'), '{iid}')"); await A.wait_for_timeout(300); assert await A.evaluate("planVal()") == 45
            await A.evaluate("setPlanWheel(0)"); await A.click('#plGo'); await A.wait_for_timeout(300)
            assert await A.evaluate(f"pktById('{pid}').items.find(i=>i.id==='{iid}').planMin") == ''
            # B taps Time Out: recorded at once, PSI pending everywhere until it's entered
            await A.wait_for_timeout(4500); await B.evaluate("localStorage.setItem('sfrdive_boardview','compact'); render()"); await B.wait_for_timeout(300)
            await B.click('[data-brow] [data-rstamp="timeOut"]'); await B.wait_for_timeout(300); await B.click('#toLater'); await B.wait_for_timeout(5500)
            ia = await A.evaluate(f"pktById('{pid}').items[0]"); assert ia['timeOut'] and not ia.get('psiOut'), ia
            await A.evaluate("render()"); await A.wait_for_timeout(300); assert 'PSI PENDING' in (await A.inner_text('[data-brow]')).upper()
            await A.screenshot(path='/tmp/sfrdive_shots/93_psi_pending_A.png')
            await A.click('[data-brow] [data-rpsi]'); await A.wait_for_timeout(250); await A.fill('#toPsi', '1400'); await A.click('#toGo'); await A.wait_for_timeout(5500)
            ib = await B.evaluate(f"pktById('{pid}').items[0]"); assert ib['psiOut'] == '1400' and ib.get('psiOutAt'), ib
            assert (await B.evaluate(f"psiLine(pktById('{pid}').items[0])")).startswith('1400 psi @ ')
            # history can't be wiped: a phone sending an empty list keeps everything (server merges)
            before = len(await A.evaluate(f"pktById('{pid}').events"))
            r = await A.evaluate(f"api.boardSync('{pid}', [{{t:'hdr',k:'events',v:[]}}], pktById('{pid}').rev||0, 'Chris Savage')")
            assert len(r['board']['events']) == before, (before, r['board']['events'])
            txt = await A.evaluate(f"packetPdf(pktById('{pid}')).then(b=>b.text())")
            assert 'BOARD HISTORY' in txt and 'acknowledged and took over' in txt and 'Went in with' in txt, 'history page'
            await b.close()
    finally:
        srv.terminate(); web.terminate(); shutil.rmtree(site, ignore_errors=True)
    print('errors:', errs)
asyncio.run(main())
