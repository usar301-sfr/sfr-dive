"""Keeping track of gear (12/21/2026): Check my gear, quarterly inventory, Dive truck / Dive locker, Find gear.
Run from src/app after build.py: python3 tests/test_gear.py   (prints "errors: []" when clean)"""
import asyncio, os, sys
from playwright.async_api import async_playwright
FAILS = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: FAILS.append(what)
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        async def fresh(me='James Maloney'):
            c = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2); await c.route(lambda u: u.startswith('http'), lambda r: r.abort())
            g = await c.new_page(); g.set_default_timeout(4000); g.on("pageerror", lambda e: errs.append(str(e)))
            await g.goto('file://' + os.path.abspath('github/sandbox/index.html')); await g.wait_for_timeout(500)
            await g.evaluate("me=>{ S.me={name:me,unit:'x'}; window.T=[]; const o=toast; toast=m=>{T.push(m);o(m)}; render(); }", me); return g
        async def step(name, fn):
            try: await fn()
            except Exception as e: check(False, name + ' – ' + str(e).split('\n')[0][:120])
        mine = "liveGear(gearOf('James Maloney'))"
        async def one():
            g = await fresh(); check('never' in (await g.inner_text('#hmCheck')).lower(), 'Home asks the diver to check his gear')
            await g.click('#hmCheck'); await g.wait_for_timeout(200); n = await g.evaluate(mine+".length")
            check(await g.locator('[data-gk]').count() == n + 1, f'one list with all {n} items and his pony'); check(f'{n+1} left' in await g.inner_text('#gkSave'), 'the button counts what is left')
            await g.click('#gkSave'); await g.wait_for_timeout(150); check(await g.evaluate("S.checks.length") == 0, 'an unfinished check doesn’t save')
            r = await g.evaluate(mine+".find(x=>x.cat==='Regulator').id"); f = await g.evaluate(mine+".find(x=>x.cat==='Fins').id")
            await g.click(f'[data-gk="{r}"] [data-gs="damaged"]'); await g.click(f'[data-gk="{f}"] [data-gs="missing"]'); await g.click('#gkAll'); await g.wait_for_timeout(100)
            check(await g.evaluate(f"S.gk.m['{r}'].st") == 'damaged', 'All here leaves what was already marked'); await g.click('#gkSave'); await g.wait_for_timeout(150)
            check(await g.evaluate("S.checks.length") == 0 and any('wrong' in x for x in await g.evaluate('T')), 'damaged needs a few words')
            await g.fill(f'[data-gk="{r}"] [data-gn]', 'Free flows'); await g.evaluate("load(true)"); await g.wait_for_timeout(300); check(await g.input_value(f'[data-gk="{r}"] [data-gn]') == 'Free flows', 'a refresh doesn’t lose what was typed')
            await g.reload(); await g.wait_for_timeout(500); await g.evaluate("S.me={name:'James Maloney'};render()"); await g.click('#hmCheck'); await g.wait_for_timeout(200)
            check(await g.input_value(f'[data-gk="{r}"] [data-gn]') == 'Free flows', 'closing the app in the middle keeps the check'); await g.click('#gkSave'); await g.wait_for_timeout(400)
            check(await g.evaluate(f"[gearById('{r}').status,gearById('{f}').status].join()") == 'Out of Service,Missing', 'damaged comes out of service, missing is marked missing')
            await g.evaluate("go('home')"); await g.wait_for_timeout(200); check('today' in (await g.inner_text('#hmCheck')).lower(), 'Home now says checked today')
            await g.evaluate("S.me={name:'Chris Savage',unit:'x'};go('home')"); await g.wait_for_timeout(200); t = await g.inner_text('#adTodo'); check('missing' in t.lower() and 'inventory' in t.lower(), 'the admin to-do shows the missing item and the inventory')
            await g.evaluate(f"gearSheet(gearById('{f}'))"); await g.wait_for_timeout(150); await g.click('#gFound'); await g.click('#gGo'); await g.wait_for_timeout(300); check(await g.evaluate(f"gearById('{f}').status") == 'In Use', 'Found it puts it back')
        async def two():
            g = await fresh('Chris Savage'); await g.evaluate("go('inv')"); await g.wait_for_timeout(200); t = await g.inner_text('#view'); tot = await g.locator('[data-ckt]').count()
            check(f'0 of {tot} done' in t and tot >= 9, f'inventory lists every diver, team stock and the shared tanks ({tot})'); check(await g.evaluate("qOf(today().toISOString())") in t.replace(' ', '-') or 'Q' in t, 'it names the quarter')
            await g.click('[data-ckt="Kevin Pool"]'); await g.wait_for_timeout(200); check('INVENTORY' in (await g.inner_text('#view h1')).upper() or 'nventory' in await g.inner_text('#view'), 'tapping a diver starts his inventory')
            sr = g.locator('[data-gser]'); check(await sr.count() > 0, 'it asks for serial numbers that aren’t on file'); k = await sr.first.get_attribute('data-gser'); await sr.first.fill('SN-100')
            await g.click('#gkAll'); await g.click('#gkSave'); await g.wait_for_timeout(400); t = await g.inner_text('#view'); check(await g.evaluate("S.route") == 'inv' and f'1 of {tot} done' in t and 'Savage C.' in t, 'back on the list: 1 done, and by whom')
            check(await g.evaluate(f"gearById('{k}').serial") == 'SN-100', 'the serial number is saved')
            await g.click('#invPdf'); await g.wait_for_timeout(1500); check('PDF' in (await g.inner_text('#sheet')).upper() and 'KB' in await g.inner_text('#sheet'), 'the inventory makes a PDF'); await g.evaluate('closeSheet()'); await g.wait_for_timeout(200)
            await g.click('[data-ckt="No location yet"]'); await g.wait_for_timeout(200); check(await g.locator('[data-gk] [data-gl="Dive truck"]').count() >= 1 and await g.locator('#gkAll').count() == 0, 'gear with no spot asks: Dive truck or Dive locker')
            await g.click('[data-gkall="Dive locker"]'); await g.click('#gkSave'); await g.wait_for_timeout(400); check(await g.evaluate("S.gear.filter(x=>!x.diver&&x.status!=='Retired'&&x.loc==='Dive locker').length") > 0 and await g.locator('[data-ckt="No location yet"]').count() == 0 and await g.locator('[data-ckt="Dive locker"]').count() == 1, 'and it moves to the Dive locker list')
            check('✓' in await g.inner_text('[data-ckt="Dive locker"]'), 'gear just placed counts as inventoried')
        async def three():
            g = await fresh(); i = await g.evaluate(mine+".find(x=>x.cat==='Full-face mask').id"); await g.evaluate(f"gearSheet(gearById('{i}'))"); await g.wait_for_timeout(150); await g.click('#gTurn'); await g.click('#gGo'); await g.wait_for_timeout(200)
            check(await g.evaluate(f"gearById('{i}').diver") == 'James Maloney', 'turn-in asks where it’s going first'); await g.click('#sheet [data-loc="Dive truck"]'); await g.click('#gGo'); await g.wait_for_timeout(300)
            check(await g.evaluate(f"[gearById('{i}').diver,gearById('{i}').loc].join()") == ',Dive truck', 'then it’s on the Dive truck')
            await g.evaluate("go('gear')"); await g.wait_for_timeout(200); await g.fill('#gq', 'guardian truck'); await g.wait_for_timeout(200); t = await g.inner_text('#gqOut'); check('Dive truck' in t and await g.locator('#gqOut [data-gear]').count() == 1, 'Find gear: "guardian truck" finds it and says where')
            await g.fill('#gq', 'maloney'); await g.wait_for_timeout(150); check(await g.locator('#gqOut [data-gear]').count() > 10, 'searching a diver lists his gear'); await g.fill('#gq', 'demo-80-3'); await g.wait_for_timeout(150); check(await g.locator('#gqOut [data-cyl]').count() == 1, 'a tank serial finds the tank')
            await g.fill('#gq', 'zzzz'); await g.wait_for_timeout(150); check('Nothing' in await g.inner_text('#gqOut'), 'no match says so'); await g.fill('#gq', ''); await g.click('[data-gqf="noser"]'); await g.wait_for_timeout(150); check(await g.locator('#gqOut [data-gear]').count() > 5, 'one tap lists serviced gear with no serial number')
            await g.evaluate("gearForm(null,'')"); await g.wait_for_timeout(200); await g.select_option('[data-g="cat"]', 'Light'); await g.fill('[data-g="item"]', 'Spare light'); await g.click('#gfSave'); await g.wait_for_timeout(200); check(await g.locator('#sheet.open').count() == 1, 'new team stock needs a spot'); await g.select_option('[data-g="loc"]', 'Dive locker'); await g.click('#gfSave'); await g.wait_for_timeout(300); check(await g.evaluate("S.gear.find(x=>x.item==='Spare light').loc") == 'Dive locker', 'and saves it')
        async def four():   # no signal in the locker
            g = await fresh(); await g.evaluate("(()=>{ window.__real=api.saveGearCheck; api.saveGearCheck=()=>Promise.reject(new Error(OFFLINE_MSG)); })()"); await g.click('#hmCheck'); await g.click('#gkAll'); await g.click('#gkSave'); await g.wait_for_timeout(300)
            check(await g.evaluate("gkQueue().length") == 1 and any('signal' in x.lower() for x in await g.evaluate('T')), 'no signal: the check waits on the phone'); check('today' in (await g.inner_text('#view')).lower() or 'waiting' in (await g.inner_text('#view')).lower(), 'and Home doesn’t ask again')
            await g.evaluate("api.saveGearCheck=window.__real; gkFlush()"); await g.wait_for_timeout(400); check(await g.evaluate("[gkQueue().length,S.checks.length].join()") == '0,1', 'and sends when the signal is back')
        async def five():   # Chief 12/21/2026: gear with no service date stays in service and is never shown as overdue; dates go in as they come
            g = await fresh('Chris Savage'); await g.evaluate("(()=>{ const d=demo.load(); d.gear.forEach(x=>{ x.lastSvc=''; }); demo.save(d); return load(true); })()"); await g.evaluate("go('home')"); await g.wait_for_timeout(300)
            n = await g.evaluate("noSvcDate().length"); t = await g.inner_text('#view'); check(n > 25 and 'no service date' not in t.lower() and await g.locator('[data-nosvc]').count() == 0, f'no warning on Home for gear with no service date ({n})')
            check('Everything is current' not in t, 'and Home doesn\u2019t claim it is current either'); check(await g.evaluate("S.gear.filter(x=>gearDue(x).st==='over').length") == 0, 'none of it counts as overdue')
            check(await g.evaluate("S.gear.filter(x=>Number(x.every)&&x.status==='Out of Service').length") == 0, 'none of it is pulled from service'); check('service date' not in (await g.inner_text('#adTodo')).lower(), 'and it is not on the admin to-do')
            await g.evaluate("go('due')"); await g.wait_for_timeout(200); h = g.locator('.monthhd', has_text='Service dates to add'); check(await h.count() == 1 and str(n) in await h.inner_text() and 'over' not in (await h.get_attribute('style') or ''), 'the due list keeps a plain list of dates to add')
            check(await g.evaluate("(()=>{ const m=[...document.querySelectorAll('.monthhd')]; return m[m.length-1].textContent; })()") == f'Service dates to add · {n}', 'at the bottom')
            await g.evaluate("go('gear')"); await g.click('[data-gqf="nodate"]'); await g.wait_for_timeout(200); check(await g.locator('#gqOut [data-gear]').count() == n, 'one tap in Find gear lists them')
            i = await g.evaluate("noSvcDate()[0].id"); await g.evaluate(f"gearSheet(S.gear.find(x=>x.id==='{i}'))"); await g.wait_for_timeout(200); t = await g.inner_text('#sheet'); check('No service date yet' in t and 'overdue' not in t.lower(), 'the item just says no service date yet'); await g.evaluate("closeSheet()")
            await g.evaluate(f"(()=>{{ const d=demo.load(); d.gear.find(x=>x.id==='{i}').lastSvc=fm(thisMonth()); demo.save(d); return load(true); }})()"); check(await g.evaluate(f"noSvcDate().length") == n-1 and await g.evaluate(f"!!gearDue(S.gear.find(x=>x.id==='{i}')).next"), 'once a date goes in, that item starts its own schedule')
        for n, f in (('check my gear', one), ('inventory', two), ('locations and search', three), ('no signal', four), ('no service dates', five)): await step(n, f)
        await b.close()
    print('errors:', errs + FAILS)
    if errs or FAILS: sys.exit(1)
asyncio.run(main())
