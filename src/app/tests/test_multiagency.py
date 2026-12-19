# Multiagency (Chief 12/19/2026, item 2): one scope for every screen, numbers that agree, the same Overview for every agency,
# mutual aid without enrollment, and an owner tag on every piece of equipment. Run from src/app after build.py.
import asyncio, os, re
from playwright.async_api import async_playwright
SHOTS='/tmp/sfrdive_shots'; os.makedirs(SHOTS, exist_ok=True)
def num(t): return int(re.match(r'\s*(\d+)', t).group(1))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); errs=[]
        ctx=await b.new_context(viewport={'width':390,'height':900})
        await ctx.add_init_script("localStorage.setItem('sfrdive_me', JSON.stringify({name:'Chris Savage', unit:'Special Operations'}))")
        pg=await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://'+os.path.abspath('Index.html')); await pg.wait_for_timeout(800)
        assert await pg.evaluate("scope()") == 'mine'
        async def tiles():
            await pg.evaluate("go('home')"); await pg.wait_for_timeout(200)
            return [num(await x.inner_text()) for x in await pg.locator('.tiles.dash .tile b').all()]
        # 1) the same numbers on Home, Gear and the lists, for every scope
        for sc in ['mine', 'ag:Berkeley EMS', 'all']:
            await pg.evaluate(f"setScope('{sc}')"); t = await tiles()
            people, gear, insvc, soon, over, dives = t
            await pg.evaluate("go('divers')"); await pg.wait_for_timeout(200)
            assert await pg.locator('.cyl[data-diver]:not([data-diver="'+await pg.evaluate("STOCK")+'"])').count() == people, (sc, 'divers')
            await pg.evaluate("go('due')"); await pg.wait_for_timeout(200); d = await pg.inner_text('#view')
            n_over = sum(int(x) for x in re.findall(r'Overdue · (\d+)', d, re.I)); assert n_over == over, (sc, 'overdue', n_over, over)
            assert await pg.evaluate("scopedDue().filter(e=>e.d.st==='soon').length") == soon
            await pg.evaluate("go('gear')"); await pg.wait_for_timeout(200)
            g = [num(await x.inner_text()) for x in await pg.locator('.tiles.dash .tile b').all()]
            assert g[0] == gear and g[1] == insvc and g[3] == soon and g[4] == over, (sc, g, t)
            await pg.evaluate("go('dives')"); await pg.wait_for_timeout(200)
            assert await pg.evaluate("S.dives.filter(d=>d.date.slice(0,4)===String(today().getFullYear())).filter(diveInScope).length") == dives
            print(sc, t)
        # Berkeley EMS owns no cylinders -> 0 in service for them, the team's for Summerville and All
        await pg.evaluate("setScope('ag:Berkeley EMS')"); assert (await tiles())[2] == 0
        await pg.screenshot(path=f'{SHOTS}/80_dash_bcems.png', full_page=True)
        # 2) owner tag on every gear row and cylinder
        await pg.evaluate("setScope('all'); go('diver', 'Chris Savage')"); await pg.wait_for_timeout(200)
        assert await pg.locator('.gitem').count() > 0 and await pg.locator('.gitem .agtag').count() == await pg.locator('.gitem').count()
        await pg.evaluate("go('cyls')"); await pg.wait_for_timeout(200)
        assert await pg.locator('.cyl .agtag').count() == await pg.locator('.cyl[data-cyl]').count()
        await pg.screenshot(path=f'{SHOTS}/81_owner_tags.png')
        # 3) Current incident + mutual aid (not on the roster)
        await pg.evaluate("go('home')"); await pg.click('#hqInc'); await pg.wait_for_timeout(300)
        await pg.evaluate("""(()=>{ const q=pktById(S.sel); q.items.push(Object.assign(blankItem('dive'),{diver:'Chad Lobo',supervisor:'David Hanley'}), Object.assign(blankItem('dive'),{diver:'Sam Diver (SCDNR)'})); putPacket(q); render(); })()""")
        await pg.wait_for_timeout(200); assert await pg.locator('.mabadge').count() >= 1, 'mutual aid badge on the board'
        await pg.screenshot(path=f'{SHOTS}/82_board_mutual.png', full_page=True)
        await pg.evaluate("setScope('incident')"); t = await tiles(); txt = await pg.inner_text('.tiles.dash')
        assert t[0] == 2 and '+1' in txt and 'mutual aid' in txt.lower(), (t, txt)   # Chad + David on the roster, Sam is mutual aid
        await pg.screenshot(path=f'{SHOTS}/83_dash_incident.png', full_page=True)
        await pg.evaluate("setScope('all'); go('divers')"); await pg.wait_for_timeout(200); v = await pg.inner_text('#view')
        assert 'MUTUAL AID – NOT ON THE ROSTER' in v.upper() and 'Sam Diver' in v
        assert 'Sam Diver (SCDNR)' not in await pg.evaluate("S.divers.join('|')"), 'not enrolled'
        # 4) every agency gets the same Overview (only the patch and numbers differ)
        shapes = {}
        for who, ag in [('Chris Savage','Summerville'), ('Matt Gruber (Berkeley EMS)','Berkeley EMS'), ('Joe Deputy (BCSO)','BCSO')]:
            await pg.evaluate(f"S.me={{name:{who!r}, unit:''}}; setScope('mine'); go('home')"); await pg.wait_for_timeout(250)
            shapes[ag] = (await pg.locator('.quick .qbtn').count(), await pg.locator('.tiles.dash .tile').count(), await pg.locator('[data-scope]').count() >= 3, await pg.locator('#jcIn').count())
            note = await pg.inner_text('.scopenote'); assert 'your agency' in note, note
            await pg.screenshot(path=f'{SHOTS}/84_home_{ag.replace(" ","_")}.png')
        assert len(set(shapes.values())) == 1, shapes
        print('errors:', errs); await b.close()
asyncio.run(main())
