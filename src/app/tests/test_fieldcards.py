"""Field cards: dive briefing, DCS check, neuro exams, board link, PDFs. Run from src/app: python3 tests/test_fieldcards.py"""
import asyncio, os, base64
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("file://" + os.getcwd() + "/Index.html"); await pg.wait_for_timeout(600)
        await pg.evaluate("localStorage.setItem('sfrdive_boardview','cards'); S.me={name:'Chris Savage',unit:'Special Operations'}; go('forms')"); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-go2="fieldcards"]').count() == 1
        # a training board with two divers, one dive finished
        await pg.click('#pkNewT'); await pg.wait_for_timeout(200)
        await pg.evaluate("""(()=>{ const q=packets()[0]; q.shared=false; q.location='Lake Moultrie'; q.items=[
            {id:'d1',kind:'dive',diver:'Chad Lobo',numDives:1,timeIn:'10:00:00',timeOut:'10:38:00',bottom:'38',maxDepth:'42',psiIn:'3000',psiOut:'900',checks:{}},
            {id:'d2',kind:'dive',diver:'Ryan Howlett',numDives:1,checks:{}}]; putPacket(q); render(); })()""")
        pid = await pg.evaluate("packets()[0].id")
        # briefing from the board
        await pg.click('#pkBrief'); await pg.wait_for_timeout(200)
        assert await pg.evaluate("S.route") == 'fcard'
        assert await pg.input_value('[data-cf="site"]') == 'Lake Moultrie'
        await pg.check('[data-bi="intro"]'); await pg.wait_for_timeout(100)
        assert '1 of 12' in await pg.inner_text('#bfCount')
        await pg.fill('[data-cf="inWater"]', '35'); await pg.dispatch_event('[data-cf="inWater"]', 'change')
        await pg.click('#bfAll'); await pg.wait_for_timeout(150)
        assert '12 of 12' in await pg.inner_text('#bfCount')
        await pg.click('#bfPlan'); await pg.wait_for_timeout(100)
        assert await pg.evaluate("pktById('%s').items.find(i=>i.id==='d2').planMin" % pid) == '35'
        assert await pg.evaluate("pktById('%s').items.find(i=>i.id==='d1').planMin||''" % pid) == ''   # already dived – untouched
        await pg.screenshot(path=SHOTS + '/fc_brief.png', full_page=True)
        # 📍 Use my location: GPS saved; a site name someone typed is kept; the board gets the GPS if it had none
        await ctx.grant_permissions(['geolocation']); await ctx.set_geolocation({'latitude': 33.18234, 'longitude': -80.08765})
        await pg.evaluate("window.__gc=getConditions; getConditions=async()=>({place:'Test Landing'}); 0")
        await pg.click('#bfGps'); await pg.wait_for_timeout(600)
        br = await pg.evaluate("fcards().find(c=>c.kind==='brief')")
        assert br['lat'] == 33.18234 and br['lng'] == -80.08765 and br['site'] == 'Lake Moultrie', br
        assert await pg.evaluate("pktById('%s').lat" % pid) == 33.18234
        assert 'Open in Maps' in await pg.inner_text('#view')
        bid = await pg.evaluate("newFc('brief').id"); await pg.evaluate("go('fcard','%s')" % bid); await pg.wait_for_timeout(200)
        await pg.click('#bfGps'); await pg.wait_for_timeout(600)
        assert await pg.input_value('[data-cf="site"]') == 'Test Landing'
        await pg.evaluate("saveFcards(fcards().filter(c=>c.id!=='%s')); getConditions=window.__gc; go('fcard', fcards().find(c=>c.kind==='brief').id)" % bid); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + '/fc_brief_gps.png')
        # back to the board: only one briefing per board
        await pg.evaluate("go('packet','%s')" % pid); await pg.wait_for_timeout(150)
        assert '12/12' in await pg.inner_text('#pkBrief')
        await pg.click('#pkBrief'); await pg.wait_for_timeout(100)
        assert await pg.evaluate("fcards().filter(c=>c.kind==='brief').length") == 1
        # DCS check from the board
        await pg.evaluate("go('packet','%s')" % pid); await pg.wait_for_timeout(150)
        await pg.click('#pkDcs'); await pg.wait_for_timeout(200)
        await pg.select_option('[data-f="person"]', 'Chad Lobo'); await pg.wait_for_timeout(200)
        await pg.click('#dcProf'); await pg.wait_for_timeout(150)
        prof = await pg.input_value('[data-cf="profiles"]')
        assert 'max 42 ft' in prof and '3000→900 psi' in prof, prof
        await pg.click('[data-aid="o2"]'); await pg.wait_for_timeout(100)
        await pg.click('[data-cset="signs"] [data-v="Joint or limb pain"]')
        await pg.click('[data-cseg="gas"] [data-v="Nitrox"]'); await pg.wait_for_timeout(100)
        assert await pg.locator('[data-cf="o2"]').count() == 1
        c = await pg.evaluate("fcards().find(c=>c.kind==='dcs')")
        assert c['person'] == 'Chad Lobo' and c['aid']['o2'] and c['signs'] == ['Joint or limb pain'] and c['gas'] == 'Nitrox', c
        # neuro exam: one abnormal, rest normal
        await pg.click('#nxStart'); await pg.wait_for_timeout(200)
        await pg.click('[data-nk="arms"] [data-nv="abn"]'); await pg.click('[data-nk="arms"] [data-ns="Left"]')
        await pg.fill('[data-nk="arms"] [data-nn]', 'weak grip'); await pg.click('#nxOk'); await pg.click('#nxSave'); await pg.wait_for_timeout(200)
        cell = await pg.inner_text('table.ngrid')
        assert 'Left · weak grip' in cell, cell
        assert 'Next exam in' in await pg.inner_text('#nxDue')
        # due: pretend the exam was 16 min ago
        await pg.evaluate("(()=>{ const c=fcards().find(c=>c.kind==='dcs'); c.neuro[0].at=new Date(Date.now()-16*6e4).toISOString(); putFc(c); })()"); await pg.wait_for_timeout(1300)
        assert 'Time to repeat' in await pg.inner_text('#nxDue')
        await pg.click('#nxStart'); await pg.wait_for_timeout(200)
        assert 'Last: Left · weak grip' in await pg.inner_text('[data-nk="arms"]')
        await pg.click('#nxOk'); await pg.click('#nxSave'); await pg.wait_for_timeout(200)
        assert await pg.evaluate("fcards().find(c=>c.kind==='dcs').neuro.length") == 2
        await pg.screenshot(path=SHOTS + '/fc_dcs.png', full_page=True)
        # PDFs: the card alone, and the board PDF includes it; a Send to divers never does
        n1 = await pg.evaluate("(async()=>{ const b=await fcPdf(fcards().find(c=>c.kind==='dcs')); const t=await b.text(); return [(t.match(/\\/Type \\/Page /g)||[]).length, t.includes('weak'), t.includes('DCS FIELD EVALUATION')]; })()")
        assert n1 == [2, True, True], n1
        n2 = await pg.evaluate("(async()=>{ const p=pktById('%s'); const all=await (await packetPdf(p)).text(), send=await (await packetPdf(p,{items:p.items.filter(i=>i.kind==='dive'),roster:true,info:false,vitals:false,cards:false})).text(); return [all.includes('DCS FIELD EVALUATION'), all.includes('DIVE BRIEFING'), send.includes('DCS FIELD'), send.includes('DIVE BRIEFING')]; })()" % pid)
        assert n2 == [True, True, False, False], n2
        pdf = await pg.evaluate("(async()=>{ const b=await fcPdf(fcards().find(c=>c.kind==='dcs')); const r=new FileReader(); return await new Promise(ok=>{ r.onload=()=>ok(r.result.split(',')[1]); r.readAsDataURL(b); }); })()")
        open(SHOTS + '/fc_dcs.pdf', 'wb').write(base64.b64decode(pdf))
        pdf = await pg.evaluate("(async()=>{ const b=await fcPdf(fcards().find(c=>c.kind==='brief')); const r=new FileReader(); return await new Promise(ok=>{ r.onload=()=>ok(r.result.split(',')[1]); r.readAsDataURL(b); }); })()")
        open(SHOTS + '/fc_brief.pdf', 'wb').write(base64.b64decode(pdf))
        # board never syncs field cards
        assert await pg.evaluate("JSON.stringify(boardOf(pktById('%s'))).includes('weak grip')" % pid) is False
        # stand-alone screen + guide
        await pg.evaluate("go('fieldcards')"); await pg.wait_for_timeout(150)
        assert await pg.locator('[data-fc]').count() == 2
        await pg.click('#fcGuide'); await pg.wait_for_timeout(150)
        assert 'Heel-to-toe walk' in await pg.inner_text('#sheet')
        await pg.evaluate("closeSheet()"); await pg.click('#fcDcs'); await pg.wait_for_timeout(150)
        assert await pg.evaluate("fcById(S.sel).pid") == ''
        await pg.evaluate("document.documentElement.dataset.theme='dark'"); await pg.screenshot(path=SHOTS + '/fc_dcs_dark.png')
        await pg.evaluate("document.documentElement.dataset.theme=''")
        await pg.click('#fcDel'); await pg.click('#fcDel'); await pg.wait_for_timeout(150)
        assert await pg.evaluate("fcards().length") == 2 and await pg.evaluate("S.route") == 'fieldcards'
        await pg.screenshot(path=SHOTS + '/fc_home.png', full_page=True)
        # sandbox key is separate from live
        assert await pg.evaluate("FC_KEY") in ('sfrdive_cards_v1', 'sfrdive_sbx_cards_v1')
        print('errors:', errs); await b.close()
asyncio.run(main())
