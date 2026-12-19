# Agency filter (Chief 12/17/2026): each agency pulls its own gear, dive time, certs and due list.
# Run from src/app after build.py. Prints "errors: []" when clean.
import asyncio, os, json
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)
async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto('file://' + os.path.abspath('Index.html')); await pg.wait_for_timeout(600)
        await pg.evaluate("localStorage.setItem('sfrdive_scope','all'); S.scope=undefined; S.me={name:'Chris Savage',unit:'Special Operations'}")
        # a Berkeley EMS diver with gear and a training dive, so every screen has something to filter
        bem = await pg.evaluate("S.divers.find(n=>/\\(Berkeley EMS\\)$/.test(n))")
        assert bem, 'practice roster needs a Berkeley EMS diver'
        await pg.evaluate("""(n=>{ S.gear.push({id:'G-9001',diver:n,cat:'Regulator',item:'Regulator',make:'HOG',model:'D3',size:'',serial:'DEMO-AG-1',owner:'Team',issued:'',lastSvc:'01/2026',every:12,status:'In Use',notes:'',loc:''});
          const d=JSON.parse(JSON.stringify(S.dives[0])); d.id='DV-9001'; d.purpose='Training'; d.people=[Object.assign({}, d.people.find(p=>p.depth)||d.people[0], {diver:n, role:'Primary diver', depth:20, bottom:30})]; S.dives.push(d); })""", bem)
        await pg.evaluate("go('divers')"); await pg.wait_for_timeout(200)
        all_n = await pg.locator('[data-diver]').count()
        await pg.click('[data-scope="ag:Berkeley EMS"]'); await pg.wait_for_timeout(200)
        names = [n for n in await pg.eval_on_selector_all('[data-diver]', 'els=>els.map(e=>e.dataset.diver)') if n != '__stock']
        assert 'Team stock – Berkeley EMS' in await pg.inner_text('#view')
        assert names and all('(Berkeley EMS)' in n for n in names), names
        assert len(names) < all_n
        assert await pg.evaluate("localStorage.getItem('sfrdive_scope')") == 'ag:Berkeley EMS'
        await pg.screenshot(path=SHOTS + '/ag_divers.png', full_page=True)
        await pg.click('#dvGearRep'); await pg.wait_for_timeout(200)
        t = await pg.inner_text('#view')
        assert 'ISSUED EQUIPMENT REPORT' in t and 'Berkeley County EMS' in t and 'DEMO-AG-1' in t, t[:400]
        assert 'Chris Savage' not in t
        await pg.screenshot(path=SHOTS + '/ag_gearrep.png', full_page=True)
        await pg.evaluate("go('divestats')"); await pg.wait_for_timeout(200)
        await pg.click('[data-dsp="All"]'); await pg.wait_for_timeout(200)
        t = await pg.inner_text('#view')
        assert bem in t and 'Chris Savage' not in t and 'Berkeley EMS total' in t, t[:600]
        await pg.screenshot(path=SHOTS + '/ag_time.png', full_page=True)
        await pg.evaluate("go('dives')"); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-dive]').count() == 1
        await pg.evaluate("go('quals')"); await pg.wait_for_timeout(200)
        qs = await pg.eval_on_selector_all('[data-q]', 'els=>els.map(e=>e.dataset.q)')
        assert all('(Berkeley EMS)' in n for n in qs), qs
        await pg.evaluate("go('due')"); await pg.wait_for_timeout(200)
        t = await pg.inner_text('#view')
        assert 'Hydro' not in t and 'Visual' not in t, 'cylinders are SFR – hidden for other agencies'
        # owning agency: add Berkeley EMS stock from the gear form, it shows only in their stock and report
        await pg.evaluate("go('diver', STOCK)"); await pg.wait_for_timeout(200)
        await pg.click('#dAdd'); await pg.wait_for_timeout(200)
        assert await pg.input_value('#gAg') == 'Berkeley EMS', 'new gear defaults to the filtered agency'
        await pg.select_option('[data-g="cat"]', 'Light'); await pg.fill('[data-g="item"]', 'BCEMS spare light'); await pg.click('#gfSave'); await pg.wait_for_timeout(300)
        g = await pg.evaluate("S.gear.find(x=>x.item==='BCEMS spare light')")
        assert g and g['ag'] == 'Berkeley EMS' and not g['diver'], g
        assert await pg.evaluate("gearOf(STOCK).some(x=>x.item==='BCEMS spare light')")
        await pg.evaluate("go('gearrep')"); await pg.wait_for_timeout(200)
        t = await pg.inner_text('#view'); assert 'BCEMS spare light' in t and 'team stock' in t.lower(), t[:500]
        await pg.screenshot(path=SHOTS + '/ag_gearrep2.png', full_page=True)
        # issue it to a Summerville diver: still Berkeley's (on loan), shows in their report
        gid = g['id']
        await pg.evaluate("S.adm={}"); await pg.evaluate(f"gearForm(gearById('{gid}'))"); await pg.wait_for_timeout(200)
        await pg.select_option('[data-g="diver"]', 'Kevin Pool'); await pg.click('#gfSave'); await pg.wait_for_timeout(300)
        g = await pg.evaluate(f"gearById('{gid}')"); assert g['diver']=='Kevin Pool' and g['ag']=='Berkeley EMS', g
        await pg.evaluate("go('gearrep')"); await pg.wait_for_timeout(200)
        t = await pg.inner_text('#view'); assert 'on loan from berkeley ems' in t.lower(), t[:800]
        await pg.click('[data-scope="mine"]'); await pg.wait_for_timeout(200)
        assert 'kevin pool' in (await pg.inner_text('#view')).lower()
        # cylinders: a Berkeley EMS cylinder (admin) – Berkeley sees only theirs, Summerville not
        await pg.evaluate("S.adm={n:'Chris Savage',pin:'0000',ok:true}; editCyl(null)"); await pg.wait_for_timeout(200)
        await pg.fill('[data-k="id"]','BC-1'); await pg.fill('[data-k="label"]','Berkeley 80 #1'); await pg.fill('[data-k="serial"]','DEMO-BC1'); await pg.fill('[data-k="hydro"]','01/2025'); await pg.fill('[data-k="visual"]','06/2026')
        await pg.select_option('#cAg', 'Berkeley EMS'); await pg.click('#eSave'); await pg.wait_for_timeout(300)
        assert await pg.evaluate("cylById('BC-1').ag") == 'Berkeley EMS'
        await pg.evaluate("go('cyls')"); await pg.wait_for_timeout(200)
        await pg.click('[data-scope="ag:Berkeley EMS"]'); await pg.wait_for_timeout(200)
        ids = await pg.eval_on_selector_all('#clist [data-cyl]', 'els=>els.map(e=>e.dataset.cyl)')
        assert ids == ['BC-1'], ids
        await pg.screenshot(path=SHOTS + '/ag_cyls.png', full_page=True)
        await pg.click('[data-scope="mine"]'); await pg.wait_for_timeout(200)
        ids = await pg.eval_on_selector_all('#clist [data-cyl]', 'els=>els.map(e=>e.dataset.cyl)')
        assert 'BC-1' not in ids and len(ids) > 3, ids
        await pg.evaluate("S.adm={}")
        # back to All
        await pg.click('[data-scope="all"]'); await pg.wait_for_timeout(200)
        await pg.evaluate("go('divers')"); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-diver]').count() == all_n
        assert 'Team stock' in await pg.inner_text('#view')
        # sign in as a Berkeley EMS diver: their patch on the home button and Overview, filter set to their agency
        await pg.evaluate("signOut()"); await pg.wait_for_timeout(200)
        await pg.click('#soIn'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + '/ag_signin.png')
        await pg.click('[data-sag="Berkeley EMS"]'); await pg.wait_for_timeout(200)
        await pg.click(f'[data-sn="{bem}"]'); await pg.wait_for_timeout(300)
        assert await pg.evaluate("S.me.name") == bem
        assert await pg.evaluate("agf()") == 'Berkeley EMS'
        assert await pg.evaluate("document.querySelector('#homeBtn img').getAttribute('src')===AGENCY_PATCH['Berkeley EMS']")
        await pg.evaluate("go('home')"); await pg.wait_for_timeout(300)
        t = await pg.inner_text('#view')
        await pg.screenshot(path=SHOTS + '/ag_home.png', full_page=True); assert 'items of gear' in t.lower() and 'berkeley county ems' in t.lower(), t[:300]
        assert 'Chris Savage' not in t, 'Overview needs-attention list shows only their agency'
        await pg.screenshot(path=SHOTS + '/ag_home.png', full_page=True)
        await pg.click('[data-mydiver]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + '/ag_mygear.png', full_page=True); assert await pg.evaluate('[S.route,S.sel]') == ['diver', bem]
        # Summerville sign-in: Dive Team patch back, filter All
        await pg.evaluate("signOut()"); await pg.click('#soIn'); await pg.click('[data-sag="Summerville"]'); await pg.click('#siManual'); await pg.fill('#siName','Chris Savage'); await pg.click('#siGo'); await pg.wait_for_timeout(300)
        assert await pg.evaluate("document.querySelector('#homeBtn img').getAttribute('src')===PATCH")
        assert await pg.evaluate("agf()") == 'Summerville' and await pg.evaluate("scope()") == 'mine'   # every agency starts on its own numbers
        # not on any list: type name + agency (other agency typed in)
        await pg.evaluate("signOut()"); await pg.click('#soIn'); await pg.click('#sgAny'); await pg.fill('#anName','pat jones'); await pg.select_option('#anAg','?'); await pg.fill('#anAgO','Charleston County Rescue'); await pg.click('#anGo'); await pg.wait_for_timeout(300)
        assert await pg.evaluate("S.me.name") == 'Pat Jones (Charleston County Rescue)', await pg.evaluate("S.me.name")
        assert await pg.evaluate("agf()") == 'Charleston County Rescue'
        # Summerville list opens on the Dive Team divers
        await pg.evaluate("signOut()"); await pg.click('#soIn'); await pg.click('[data-sag="Summerville"]'); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-tm]').count() == await pg.evaluate("S.divers.filter(n=>agencyOf(n)===SFR_AG).length")
        await pg.screenshot(path=SHOTS + '/ag_sfr_signin.png')
        await pg.click('[data-tm="Chris Savage"]'); await pg.wait_for_timeout(200)
        assert await pg.evaluate("S.me.name") == 'Chris Savage'
        await b.close()
    print('errors:', errors)
asyncio.run(main())
