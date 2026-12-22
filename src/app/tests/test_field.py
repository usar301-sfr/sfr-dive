"""Field fixes (12/21/2026): phone clocks that are off, short alerts, divers first on the board, true privacy notice, no app update while divers are in.
Run from src/app after build.py: python3 tests/test_field.py   (prints "errors: []" when clean)"""
import asyncio, os, sys, json, re, subprocess, time, urllib.request
from playwright.async_api import async_playwright
PORT = 8769; API = 'https://fake-gas.test/exec'; SITE = 'https://dive.test/'
FAILS = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: FAILS.append(what)
def secs(t): h, m, s = t.split(':'); return int(h)*3600 + int(m)*60 + int(s)
async def main():
    srv = subprocess.Popen(['node', 'tests/gs/gs_server.js', str(PORT)], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(0.8)
    errs = []; page = {'html': open('github/index.html').read()}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
            async def phone(name, skew=0, live=True):
                ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
                await ctx.add_init_script(f"localStorage.setItem('sfrdive_me', JSON.stringify({{name:{json.dumps(name)}, unit:'Special Operations'}}));")
                if skew: await ctx.add_init_script("(()=>{const D=Date,k=%d; class F extends D{constructor(...a){a.length?super(...a):super(D.now()+k)} static now(){return D.now()+k}} window.Date=F})()" % (skew*1000))
                async def relay(route):
                    u = route.request.url
                    if u.startswith(API):
                        out = await asyncio.get_event_loop().run_in_executor(None, lambda: urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{PORT}/', data=(route.request.post_data or '{}').encode())).read())
                        await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=out)
                    elif u.startswith(SITE) and 'config.js' in u: await route.fulfill(status=200, content_type='text/javascript', body=f"window.SFRDIVE_API={json.dumps(API if live else '')};")
                    elif u.split('?')[0] == SITE: await route.fulfill(status=200, content_type='text/html', body=page['html'])
                    else: await route.abort()
                await ctx.route('**/*', relay)
                pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(name + ': ' + str(e)))
                await pg.goto(SITE); await pg.wait_for_timeout(1000); return pg
            async def board(pg, diver='Kevin Pool'):
                await pg.evaluate("startBoard('incident')"); await pg.wait_for_timeout(300)
                await pg.fill('#pkCase', '26-0101'); await pg.dispatch_event('#pkCase', 'change')
                await pg.click('#pkAddDiver'); await pg.select_option('#sheet [data-f="diver"]', diver); await pg.click('#adGo'); await pg.wait_for_timeout(300); await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(200)
            item = "pktById(S.sel).items.find(i=>i.kind==='dive')"
            # 1. clocks: B is 30 s slow, C is 90 s fast – both show the same elapsed time as A
            A = await phone('Chris Savage'); await board(A); bid = await A.evaluate("S.sel")
            await A.evaluate(f"(()=>{{const q=pktById(S.sel); q.items[0].planMin='30'; putPacket(q); stampDive(q,q.items[0].id,'timeIn');}})()"); await A.wait_for_timeout(1500)
            B = await phone('Ryan Howlett', -30); C = await phone('Chad Lobo', 90)
            for P in (B, C): await P.evaluate(f"joinBoard('{bid}')")
            await A.wait_for_timeout(1500)
            el = "secOf(document.querySelector('#diveBar [data-part=\"el\"]').textContent.padStart(8,'0'))"
            a, bb, c = await asyncio.gather(*[P.evaluate(el) for P in (A, B, C)])
            check(abs(a-bb) <= 3, f'slow phone shows the same time in the water (A {a} s, B {bb} s)'); check(abs(a-c) <= 3, f'fast phone shows the same time in the water (A {a} s, C {c} s)')
            check('OVER' not in await B.inner_text('#diveBar'), 'no false overtime alarm on the slow phone')
            check('clock is' in await B.inner_text('#pkSync') and 'slow' in await B.inner_text('#pkSync'), 'the slow phone says its clock is slow')
            check('clock is' not in await A.inner_text('#pkSync'), 'a phone with a good clock says nothing')
            await B.evaluate(f"stampDive(pktById(S.sel),{item}.id,'timeOut')"); await B.wait_for_timeout(500)
            check(int(await B.evaluate(item+'.bottom')) <= 1, 'bottom time after a quick out is about 0 min, not 1440 (got '+str(await B.evaluate(item+'.bottom'))+')')
            # no correction available (never online): a stamp a few seconds ahead of this phone reads 0, not 24 h
            check(await A.evaluate("(()=>{const h=n=>{const d=new Date(Date.now()+n*1000);return [d.getHours(),d.getMinutes(),d.getSeconds()].map(x=>String(x).padStart(2,'0')).join(':')}; const t=diveTimes({timeIn:h(20),planMin:'30'},{}); return t.el===0 && t.lvl===0;})()"), 'a stamp slightly ahead of this phone counts as 0:00:00')
            check(await A.evaluate("diveTimes({timeIn:'x'},{}).el===0 && spanSec('23:50:00','00:10:00')===1200"), 'dives past midnight still count right')
            check('after Time In' in await A.evaluate("timeProblem({items:[]},{timeIn:'10:00:00'},'timeOut','09:58:00')"), 'a hand-set Time Out before Time In is still refused')
            # 2. alerts are short and name the diver once
            D = await phone('Chris Savage'); await D.evaluate("window.__t=[]; const o=toast; toast=m=>{window.__t.push(m); o(m);}"); await board(D)
            await D.evaluate("window.__t.length=0"); await D.evaluate(f"stampDive(pktById(S.sel),{item}.id,'timeIn')"); await D.wait_for_timeout(300)
            t = [x for x in await D.evaluate("window.__t") if 'not ready' in x.lower()]
            check(len(t) == 1 and len(t[0]) <= 90 and t[0].count('Pool') == 1, f'not-ready pop-up is short, names him once: {t}')
            box = await D.evaluate("(()=>{const r=document.querySelector('#toast').getBoundingClientRect(); return [r.width,r.height]})()"); check(box[1] <= 80, f'pop-up is no taller than 3 lines ({box})')
            # 3. board order: divers above case details; details and staffing folded once there is a diver
            y = lambda s: D.evaluate(f"(()=>{{const e=document.querySelector({json.dumps(s)}); return e? e.getBoundingClientRect().top+scrollY : -1}})()")
            row = await y('[data-brow],[data-bc]'); check(0 < row < await y('#pkDetails') and row < await y('.staffcard') and row < await y('.supcard'), 'divers come before supervisor, staffing and case details')
            await D.evaluate("scrollTo(0,0)"); check(row < 844-90, f'first diver is on the first screen (y={row})')
            check(not await D.evaluate("document.querySelector('#pkDetails').open") and not await D.evaluate("document.querySelector('.staffcard').open"), 'case details and staffing are folded')
            check('26-0101' in await D.inner_text('#pkDetails summary'), 'the folded line still shows the case #'); check('to fix' in await D.inner_text('.staffcard summary'), 'the folded staffing line still shows the count')
            await D.click('#pkDetails summary'); await D.wait_for_timeout(150); await D.fill('#pkLoc', 'Lake Moultrie'); await D.dispatch_event('#pkLoc', 'change'); await D.evaluate('render()'); await D.wait_for_timeout(100)
            check(await D.evaluate("document.querySelector('#pkDetails').open") and await D.input_value('#pkLoc') == 'Lake Moultrie', 'details stay open once you open them, and save')
            await D.evaluate("startBoard('incident')"); await D.wait_for_timeout(300); check(await D.is_visible('#pkCase'), 'a new board shows the case # box right away')
            # 4. privacy notice
            await D.evaluate("go('forms')"); await D.wait_for_timeout(300); v = await D.inner_text('#view')
            check('never saved to the team Google Sheet' not in v and 'on this phone only' not in v, 'the wrong privacy notice is gone'); check('team PIN' in v and 'Google Sheet' in v and '14 days' in v, 'the notice says where the forms go and for how long')
            # 5. a new version waits while a diver is in the water, then loads
            E = await phone('Chris Savage'); await board(E); await E.evaluate(f"stampDive(pktById(S.sel),{item}.id,'timeIn')")
            old = await E.evaluate("SFRDIVE_BUILD"); page['html'] = re.sub(r'SFRDIVE_BUILD="\d+"', 'SFRDIVE_BUILD="9999999999"', page['html'], count=1)
            wake = "document.dispatchEvent(new Event('visibilitychange'))"
            await E.evaluate(wake); await E.wait_for_timeout(1200); check(await E.evaluate("SFRDIVE_BUILD") == old, 'no update while a diver is in the water')
            await E.evaluate(f"stampDive(pktById(S.sel),{item}.id,'timeOut')"); await E.wait_for_timeout(200); await E.evaluate("closeSheet()"); await E.wait_for_timeout(200)
            await E.evaluate(wake); await E.wait_for_timeout(1800); check(await E.evaluate("SFRDIVE_BUILD") == '9999999999', 'the update loads after everyone is out')
            await b.close()
    finally: srv.kill()
    print('errors:', errs + FAILS)
    if errs or FAILS: sys.exit(1)
asyncio.run(main())
