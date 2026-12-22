"""Phone-screen walk-through of the cylinder screens. Run from src/app: python3 tests/test_cyl.py"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, geolocation={"latitude": 33.2012, "longitude": -80.0123}, permissions=["geolocation"])
        import json as _j, datetime as _dt
        obs_ts = (_dt.datetime.now(_dt.timezone.utc) - _dt.timedelta(minutes=10)).isoformat()
        stamp = lambda d: d.strftime('%Y-%m-%d %H:%M')
        now_utc = _dt.datetime.now(_dt.timezone.utc)
        async def fake(route):
            u = route.request.url
            body = ({"stations": [{"id": "8664999", "name": "Test Cooper River Station", "state": "SC", "lat": 33.17, "lng": -80.0}]} if "stations.json" in u else
                    {"data": [{"t": stamp(now_utc - _dt.timedelta(minutes=8)), "v": "61.3"}]} if "product=water_temperature" in u else
                    {"predictions": [{"t": stamp(now_utc - _dt.timedelta(hours=2)), "v": "5.20", "type": "H"}, {"t": stamp(now_utc + _dt.timedelta(hours=4)), "v": "0.30", "type": "L"}]} if "product=predictions" in u else
                    {"properties": {"observationStations": "https://api.weather.gov/gridpoints/CHS/1,1/stations"}} if "/points/" in u else
                    {"features": [{"properties": {"stationIdentifier": "KMKS", "name": "Berkeley County Airport"}}]} if "/gridpoints/" in u else
                    {"features": [{"properties": {"timestamp": obs_ts, "textDescription": "Partly Cloudy", "temperature": {"value": 25}, "windSpeed": {"value": 29}}}]} if "/observations" in u else
                    {"name": "Pinopolis Boat Ramp", "address": {"road": "Pinopolis Rd", "town": "Moncks Corner"}})
            await route.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=_j.dumps(body))
        await ctx.route("https://api.weather.gov/**", fake); await ctx.route("https://nominatim.openstreetmap.org/**", fake); await ctx.route("https://api.tidesandcurrents.noaa.gov/**", fake)
        pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("file://" + os.getcwd() + "/Index.html"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=SHOTS + "/0_signin.png")
        await pg.click("#soIn"); await pg.click('[data-sag="Summerville"]'); await pg.click("#siManual"); await pg.fill("#siName", "Chris Savage"); await pg.fill("#siUnit", "Special Operations")
        await pg.click("#siGo"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=SHOTS + "/1_home.png", full_page=True)
        assert await pg.locator(".cyl").count() == 0
        await pg.evaluate("go('cyls')"); await pg.wait_for_timeout(200)
        n = await pg.locator(".cyl").count(); assert n == 15, n
        await pg.screenshot(path=SHOTS + "/2_cyls.png", full_page=True)
        await pg.click('[data-cyl="80-1"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + "/3_one.png", full_page=True)
        # fill
        await pg.click("#aFill"); await pg.fill("#lPsi", "3000"); await pg.click("#lGo"); await pg.wait_for_timeout(300)
        assert await pg.locator(".tl").count() >= 1
        # visual pass in Mar 2027 (pretend today is Apr 2027)
        await pg.evaluate("S.now='2027-04-10T12:00:00'; render()")
        await pg.click("#aVis"); await pg.select_option("#lDM", "4"); await pg.select_option("#lDY", "2027"); await pg.fill("#lByNo", "1234567")
        await pg.screenshot(path=SHOTS + "/4_visual.png")
        await pg.click("#lGo"); await pg.wait_for_timeout(300)
        v = await pg.evaluate("cylById('80-1').visual"); assert v == "04/2027", v
        # OOS needs a reason, then blocks fills
        await pg.click("#aOos"); await pg.click("#lGo"); await pg.wait_for_timeout(200)
        assert (await pg.evaluate("cylById('80-1').status")) == "In Service"
        await pg.fill("#lNotes", "Valve leaking"); await pg.click("#lGo"); await pg.wait_for_timeout(300)
        assert (await pg.evaluate("cylById('80-1').status")) == "Out of Service"
        await pg.click("#aFill"); await pg.wait_for_timeout(150)
        assert "do not fill" in (await pg.inner_text("#sheet")).lower()
        await pg.evaluate("closeSheet()")
        await pg.click("#aRis"); await pg.click("#lGo"); await pg.wait_for_timeout(300)
        assert (await pg.evaluate("cylById('80-1').status")) == "In Service"
        await pg.screenshot(path=SHOTS + "/5_one_after.png", full_page=True)
        # home with everything coming due (Apr 2027: visuals of the other 11 overdue)
        await pg.evaluate("go('home')"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + "/6_home_2027.png", full_page=True)
        # hydro overdue Pony #1 in Oct 2027 blocks fills
        await pg.evaluate("S.now='2027-10-02T12:00:00'; go('one','P-1')"); await pg.wait_for_timeout(200)
        assert "hydro test is out of date" in (await pg.inner_text("#view")).lower()
        await pg.evaluate("S.now=null; go('due')"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + "/7_due.png", full_page=True)
        await pg.evaluate("go('log')"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + "/8_log.png", full_page=True)
        await pg.evaluate("go('print')"); await pg.wait_for_timeout(200)
        assert 'Pending' not in await pg.inner_text('table.osha')
        await pg.evaluate("go('one','PEND-2')"); await pg.click('#aFill'); await pg.wait_for_timeout(150)
        assert 'pending' in (await pg.inner_text('#sheet')).lower(); await pg.evaluate('closeSheet()')
        await pg.evaluate("S.cf='Pend'; go('cyls')"); await pg.wait_for_timeout(200); assert await pg.locator('.cyl').count() == 3
        await pg.screenshot(path=SHOTS + '/12_pending.png', full_page=True)
        await pg.evaluate("go('print')"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + "/9_print.png", full_page=True)
        await pg.evaluate("go('labels')"); await pg.wait_for_timeout(300)
        assert await pg.locator(".lbl img.q[src^='data:image']").count() == 12  # pending cylinders get no label yet
        await pg.screenshot(path=SHOTS + "/10_labels.png", full_page=True)
        # ---- divers & issued gear ----
        await pg.evaluate("setScope('all'); go('divers')"); await pg.wait_for_timeout(200)   # whole roster (each agency starts on its own divers)
        assert await pg.locator('[data-diver]').count() == len(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'divers.json')))) + 1   # roster + team stock
        await pg.screenshot(path=SHOTS + '/13_divers.png', full_page=True)
        await pg.click('[data-diver="Ryan Howlett"]'); await pg.wait_for_timeout(200)
        assert 'none assigned' in (await pg.inner_text('#view')).lower()
        await pg.click('#dPony'); await pg.click('[data-pp="P-6"]'); await pg.wait_for_timeout(500)
        assert (await pg.evaluate("cylById('P-6').diver")) == 'Ryan Howlett'
        await pg.click('#dAdd'); await pg.click('[data-own="Team"]')
        await pg.select_option('[data-g="cat"]', 'Regulator')
        assert (await pg.input_value('[data-g="every"]')) == '12'
        await pg.fill('[data-g="item"]', 'Primary regulator'); await pg.fill('[data-g="size"]', ''); await pg.fill('[data-g="serial"]', 'TEST-REG-9')
        await pg.fill('[data-g="lastSvc"]', '1/2026'); await pg.screenshot(path=SHOTS + '/14_addgear.png')
        await pg.click('#gfSave'); await pg.wait_for_timeout(300)
        gid = await pg.evaluate("S.gear.find(g=>g.serial==='TEST-REG-9').id")
        await pg.screenshot(path=SHOTS + '/15_diver.png', full_page=True)
        await pg.click(f'[data-gear="{gid}"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + '/16_gearsheet.png')
        await pg.click('#gSvc'); await pg.click('#gGo'); await pg.wait_for_timeout(300)
        assert (await pg.evaluate(f"gearById('{gid}').lastSvc")) == await pg.evaluate("fm(thisMonth())")
        await pg.evaluate(f"gearSheet(gearById('{gid}'))"); await pg.click('#gTurn'); await pg.click('#sheet [data-loc="Dive locker"]'); await pg.click('#gGo'); await pg.wait_for_timeout(300)
        assert (await pg.evaluate(f"gearById('{gid}').status")) == 'In Stock'
        await pg.evaluate("go('issue','Ryan Howlett')"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + '/17_issue.png', full_page=True)
        await pg.evaluate("go('due')"); await pg.wait_for_timeout(200)
        assert 'Service' in await pg.inner_text('#view')
        # ---- team dive log (SFR Dive Log form fields) ----
        await pg.evaluate("go('dives')"); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-dive]').count() == 3
        await pg.screenshot(path=SHOTS + '/18_dives.png', full_page=True)
        await pg.click('#dvNew'); await pg.wait_for_timeout(200)
        assert await pg.locator('.pcard').count() == 1   # signed-in diver pre-filled
        await pg.click('#dfGps'); await pg.wait_for_timeout(1500)
        assert 'Pinopolis Boat Ramp' in await pg.input_value('#dfSite'), await pg.input_value('#dfSite')
        assert await pg.input_value('#dfAir') == '77'
        on = await pg.evaluate("[...document.querySelectorAll('[data-set=weather] .chip.on')].map(b=>b.dataset.v)")
        assert on == ['Partly sunny', 'Windy'], on
        assert 'Berkeley County Airport' in await pg.inner_text('#dfWxSrc')
        assert await pg.input_value('#dfWater') == '61', await pg.input_value('#dfWater')
        tide = await pg.inner_text('#dfTide'); assert 'Falling (ebb)' in tide and 'Test Cooper River Station' in tide and '2.3 mi' in tide, tide
        await pg.locator('#dfTide').scroll_into_view_if_needed(); await pg.evaluate("document.getElementById('sheet').scrollTop+=160"); await pg.screenshot(path=SHOTS + '/23_conditions.png')
        S = lambda k, v: pg.click(f'#sheet > [data-set="{k}"] .chip[data-v="{v}"], #sheet [data-set="{k}"]:not(.pcard [data-set]) .chip[data-v="{v}"]')
        await pg.click('[data-set="purpose"] .chip[data-v="Mission"]'); await pg.click('[data-set="goals"] .chip[data-v="Rescue"]')
        await pg.fill('#dfInc', '26-1234'); await pg.click('[data-set="water"] .chip[data-v="Fresh water"]'); await pg.click('[data-set="entry"] .chip[data-v="Boat"]')
        await pg.fill('#dfCur', '0'); await pg.fill('#dfVis', '5')
        c0 = pg.locator('.pcard').nth(0)
        await c0.locator('[data-p="depth"]').fill('18'); await c0.locator('[data-p="bottom"]').fill('0:22'); await c0.locator('[data-p="cyl"]').select_option('80-6')
        await c0.locator('[data-p="gasUsed"]').fill('1200'); await c0.locator('[data-p="egsUsed"]').fill('0')
        await c0.locator('[data-set="equip"] .chip[data-v="FFM"]').click(); await c0.locator('[data-set="equip"] .chip[data-v="Comms"]').click(); await c0.locator('[data-set="exposure"] .chip[data-v="No"]').click()
        await pg.click('#dfAdd'); c1 = pg.locator('.pcard').nth(1)
        await c1.locator('[data-p="role"]').select_option('Backup diver'); await c1.locator('[data-p="diver"]').select_option('James Maloney')
        assert (await c1.locator('[data-p="egsCyl"]').input_value()) == 'P-5'   # his pony filled in as EGS
        await pg.click('#dfAdd'); c2 = pg.locator('.pcard').nth(2)
        await c2.locator('[data-p="role"]').select_option('Tender'); await c2.locator('[data-p="diver"]').select_option('__other'); await c2.locator('[data-po="x"]').fill('Mutual Aid Diver'); await c2.locator('[data-poa="x"]').select_option('DCSO')
        await pg.click('[data-set="risks"] .chip[data-v="Water Movement"]'); await pg.click('[data-set="tested"] .chip[data-v="No"]'); await pg.click('[data-set="prevIssues"] .chip[data-v="None/Unknown"]')
        await pg.fill('#dfNotes', 'Test mission: vehicle check.')
        await pg.click('#dfSave'); await pg.wait_for_timeout(300)
        assert 'certify' in (await pg.inner_text('#toast')).lower()   # must tick the certification box
        await pg.screenshot(path=SHOTS + '/19_diveform.png', full_page=False)
        async with pg.expect_file_chooser() as fc: await pg.click('#dfAddPh')
        await (await fc.value).set_files(['/tmp/test_photo.jpg']); await pg.wait_for_timeout(800)
        assert await pg.locator('#dfPh img').count() == 1
        await pg.check('#dfCert'); await pg.click('#dfSave'); await pg.wait_for_timeout(1200)
        dv = await pg.evaluate("S.dives.find(d=>d.incident==='26-1234')")
        phs = await pg.evaluate(f"photosOf('{dv['id']}')"); assert len(phs) == 1, phs   # uploaded after the save
        w = await pg.evaluate(f"api.getPhoto(photosOf('{dv['id']}')[0].id).then(r=>new Promise(ok=>{{ const i=new Image(); i.onload=()=>ok([i.naturalWidth,i.naturalHeight]); i.src='data:image/jpeg;base64,'+r.data; }}))")
        assert w == [1600, 1067], w   # shrunk from 3000 x 2000
        assert dv['waterTemp'] == 61 and 'Falling (ebb)' in dv['tide'] and dv['wtSource'].startswith('NOAA Test Cooper River Station'), dv
        assert dv and dv['purpose'] == 'Mission' and dv['goals'] == ['Rescue'] and dv['lat'] == 33.2012 and dv['weather'] == ['Partly sunny', 'Windy'], dv
        assert len(dv['people']) == 3 and dv['people'][0]['bottom'] == 22 and dv['people'][0]['equip'] == ['FFM', 'Comms'] and dv['people'][2]['diver'] == 'Mutual Aid Diver (DCSO)', dv['people']
        assert dv['people'][1]['egsCyl'] == '' and dv['people'][1]['depth'] == '', dv['people'][1]   # backup never went in: no air fields kept
        await pg.click(f'[data-dive="{dv["id"]}"]'); await pg.wait_for_timeout(200)
        async with pg.expect_file_chooser() as fc: await pg.click('#dsAddPh')
        await (await fc.value).set_files(['/tmp/test_sketch.png']); await pg.wait_for_timeout(800)
        await pg.fill('[data-cap="0"]', 'Search pattern diagram'); await pg.click('#phGo'); await pg.wait_for_timeout(1200)
        assert len(await pg.evaluate(f"photosOf('{dv['id']}')")) == 2
        assert await pg.locator('#dsPh img').count() == 2
        await pg.locator('#dsPh [data-ph]').nth(1).scroll_into_view_if_needed()
        await pg.screenshot(path=SHOTS + '/20_divesheet.png', full_page=False)
        await pg.locator('#dsPh [data-ph]').nth(1).click(); await pg.wait_for_timeout(400)
        assert 'diagram' in (await pg.inner_text('#sheet h3')).lower()
        assert (await pg.get_attribute('#pvImg', 'src') or '').startswith('data:image/jpeg')
        await pg.screenshot(path=SHOTS + '/22_photo.png', full_page=False)
        await pg.click('#pvBack'); await pg.wait_for_timeout(300)
        await pg.click('#dsEdit'); await pg.fill('#dfSite', 'Test pond (east)'); await pg.check('#dfCert'); await pg.click('#dfSave'); await pg.wait_for_timeout(500)
        assert (await pg.evaluate(f"diveById('{dv['id']}').site")) == 'Test pond (east)'
        await pg.evaluate("go('divestats')"); await pg.wait_for_timeout(200)
        rep = (await pg.inner_text('#view')).lower(); assert 'chris savage' in rep and 'special equipment' in rep and 'cylinder use' in rep, rep[:400]
        await pg.screenshot(path=SHOTS + '/21_report.png', full_page=True)
        u = await pg.evaluate("gearUse(S.gear.find(g=>g.diver==='Ethen Woods'&&g.cat==='Full-face mask'))"); assert u['n'] == 1 and u['m'] == 8, u
        # admin: unlock with practice PIN, add a cylinder
        await pg.evaluate("go('admin')"); await pg.fill("#admPin", "0000"); await pg.click("#admGo"); await pg.wait_for_timeout(200)
        await pg.click("#admAdd"); await pg.fill('[data-k="id"]', "80-7"); await pg.fill('[data-k="label"]', "80 #7"); await pg.fill('[data-k="serial"]', "TEST123")
        await pg.fill('[data-k="hydro"]', "1/2025"); await pg.fill('[data-k="visual"]', "04/2026"); await pg.click("#eSave"); await pg.wait_for_timeout(200)
        assert (await pg.evaluate("cylById('80-7').hydro")) == "01/2025"
        await pg.evaluate("go('share')"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + "/11_share.png")
        # deep link from a QR label
        await pg.goto("file://" + os.getcwd() + "/Index.html?c=P-3"); await pg.wait_for_timeout(500)
        assert "pony #3" in (await pg.inner_text("#view")).lower()
        await b.close()
        print("errors:", errs)
        sys.exit(1 if errs else 0)
asyncio.run(main())
