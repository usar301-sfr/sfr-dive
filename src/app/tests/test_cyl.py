"""Phone-screen walk-through of the cylinder screens. Run from src/app: python3 tests/test_cyl.py"""
import asyncio, os, sys
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("file://" + os.getcwd() + "/Index.html"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=SHOTS + "/0_signin.png")
        await pg.click("#soIn"); await pg.click("#siManual"); await pg.fill("#siName", "Chris Savage"); await pg.fill("#siUnit", "Special Operations")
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
        await pg.evaluate("go('divers')"); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-diver]').count() == 8   # 7 divers + team stock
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
        await pg.evaluate(f"gearSheet(gearById('{gid}'))"); await pg.click('#gTurn'); await pg.click('#gGo'); await pg.wait_for_timeout(300)
        assert (await pg.evaluate(f"gearById('{gid}').status")) == 'In Stock'
        await pg.evaluate("go('issue','Ryan Howlett')"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + '/17_issue.png', full_page=True)
        await pg.evaluate("go('due')"); await pg.wait_for_timeout(200)
        assert 'Service' in await pg.inner_text('#view')
        # ---- team dive log ----
        await pg.evaluate("go('dives')"); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-dive]').count() == 3
        await pg.screenshot(path=SHOTS + '/18_dives.png', full_page=True)
        await pg.click('#dvNew'); await pg.wait_for_timeout(200)
        assert await pg.locator('.pcard').count() == 1   # signed-in diver pre-filled
        await pg.select_option('#dfType', 'Call'); await pg.fill('#dfSite', 'Test pond'); await pg.fill('#dfInc', '26-1234'); await pg.fill('#dfTemp', '68')
        await pg.locator('.pcard [data-p="depth"]').first.fill('18'); await pg.locator('.pcard [data-p="bottom"]').first.fill('22')
        await pg.click('#dfAdd'); await pg.locator('.pcard [data-p="role"]').nth(1).select_option('Backup diver'); await pg.locator('.pcard [data-p="diver"]').nth(1).select_option('James Maloney')
        assert (await pg.locator('.pcard [data-p="cyl"]').nth(1).input_value()) == 'P-5'   # his pony filled in
        await pg.click('#dfAdd'); await pg.locator('.pcard [data-p="diver"]').nth(2).select_option('__other'); await pg.locator('.pcard [data-p="other"]').nth(2).fill('Mutual Aid Diver')
        await pg.screenshot(path=SHOTS + '/19_diveform.png', full_page=False)
        await pg.click('#dfSave'); await pg.wait_for_timeout(400)
        dv = await pg.evaluate("S.dives.find(d=>d.site==='Test pond')")
        assert dv and len(dv['people']) == 3 and dv['people'][0]['depth'] == 18 and dv['people'][2]['diver'] == 'Mutual Aid Diver', dv
        await pg.click(f'[data-dive="{dv["id"]}"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + '/20_divesheet.png')
        await pg.click('#dsEdit'); await pg.fill('#dfSite', 'Test pond (east)'); await pg.click('#dfSave'); await pg.wait_for_timeout(400)
        assert (await pg.evaluate(f"diveById('{dv['id']}').site")) == 'Test pond (east)'
        await pg.evaluate("go('diver','Kevin Pool')"); await pg.wait_for_timeout(200)
        assert 'Last 12 months' in await pg.inner_text('#view')
        await pg.screenshot(path=SHOTS + '/21_diver_dives.png', full_page=True)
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
