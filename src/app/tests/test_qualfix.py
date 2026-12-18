# Fix a saved swim test / certification (12/17/2026): wrong date entered → ✏️ Fix this record keeps the same ID,
# swim status follows the corrected date, only the person who entered it or an admin can fix it. Prints "errors: []" when clean.
import asyncio, os
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)
async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto('file://' + os.path.abspath('Index.html')); await pg.wait_for_timeout(600)
        try:
            await pg.evaluate("signedIn({name:'Chris Savage', unit:'Special Operations', shift:''}); go('quals')"); await pg.wait_for_timeout(300)
            # record a swim test for Kevin Pool with the wrong date (today, the default)
            await pg.evaluate("swimTestSheet(['Kevin Pool'])"); await pg.wait_for_timeout(200)
            await pg.click('[data-all="0"]'); await pg.click('#swGo'); await pg.wait_for_timeout(400)
            q = await pg.evaluate("S.quals.filter(q=>q.diver==='Kevin Pool'&&q.kind==='SWIM').sort((a,b)=>b.id.localeCompare(a.id))[0]")
            qid = q['id']; n0 = await pg.evaluate("S.quals.length")
            # not the owner, not admin → no Fix button
            await pg.evaluate("signedIn({name:'Kevin Pool', unit:'', shift:''})"); await pg.wait_for_timeout(300)
            await pg.evaluate("qualSheet('Kevin Pool')"); await pg.wait_for_timeout(200)
            assert await pg.locator(f'[data-qedit="{qid}"]').count() == 0, (await pg.evaluate("[S.me.name, isAdmin(), JSON.stringify(S.adm)]"), q)
            # owner fixes the date
            await pg.evaluate("closeSheet(); signedIn({name:'Chris Savage', unit:'Special Operations', shift:''})"); await pg.wait_for_timeout(300)
            await pg.evaluate("qualSheet('Kevin Pool')"); await pg.wait_for_timeout(200)
            await pg.click(f'[data-qedit="{qid}"]'); await pg.wait_for_timeout(200)
            assert 'fix this swim test' in (await pg.inner_text('#sheet')).lower()
            await pg.fill('#seDate', '2025-03-14'); await pg.screenshot(path=SHOTS + '/qualfix_swim.png')
            await pg.click('#seGo'); await pg.wait_for_timeout(400)
            q2 = await pg.evaluate(f"S.quals.find(q=>q.id==='{qid}')")
            assert q2 and q2['date'] == '2025-03-14' and 'edited by Chris Savage' in q2['by'], q2
            assert await pg.evaluate("S.quals.length") == n0, 'fix must not add a record'
            st = await pg.evaluate("swimState('Kevin Pool')")
            assert st['last']['date'] == '2025-03-14' or st['last']['id'] != qid, st
            # future date refused
            await pg.click(f'[data-qedit="{qid}"]'); await pg.wait_for_timeout(200)
            await pg.evaluate("document.querySelector('#seDate').value='2099-01-01'"); await pg.click('#seGo'); await pg.wait_for_timeout(300)
            assert (await pg.evaluate(f"S.quals.find(q=>q.id==='{qid}').date")) == '2025-03-14'
            await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(300)
            # certification: fix the date and rating
            await pg.evaluate("certSheet('Kevin Pool')"); await pg.wait_for_timeout(200)
            await pg.fill('#cLvl', 'ERD 1 Diver Technician'); await pg.click('#cGo'); await pg.wait_for_timeout(400)
            cid = await pg.evaluate("S.quals.filter(q=>q.kind==='CERT'&&q.diver==='Kevin Pool').sort((a,b)=>b.id.localeCompare(a.id))[0].id")
            await pg.click(f'[data-qedit="{cid}"]'); await pg.wait_for_timeout(200)
            assert await pg.input_value('#cLvl') == 'ERD 1 Diver Technician' and await pg.locator('#cMore').count() == 0
            await pg.fill('#cLvl', 'ERD II Diver Technician'); await pg.fill('#cDate', '2024-05-02'); await pg.click('#cGo'); await pg.wait_for_timeout(400)
            c = await pg.evaluate(f"S.quals.find(q=>q.id==='{cid}')")
            assert c['level'] == 'ERD II Diver Technician' and c['date'] == '2024-05-02', c
            # admin can fix someone else's record
            await pg.evaluate("closeSheet(); signedIn({name:'Kevin Pool', unit:'', shift:''})"); await pg.wait_for_timeout(300)
            await pg.evaluate("swimTestSheet(['Kevin Pool'])"); await pg.wait_for_timeout(200)
            await pg.evaluate("document.querySelector('#swDate').value='2025-01-02'"); await pg.click('[data-all="0"]'); await pg.click('#swGo'); await pg.wait_for_timeout(400)
            kid = await pg.evaluate("S.quals.filter(q=>q.by==='Kevin Pool').sort((a,b)=>b.id.localeCompare(a.id))[0].id")
            await pg.evaluate("signedIn({name:'Chris Savage', unit:'Special Operations', shift:''}); S.adm={n:'Chris Savage',pin:'0000',ok:true}"); await pg.wait_for_timeout(300)
            await pg.evaluate("qualSheet('Kevin Pool')"); await pg.wait_for_timeout(200)
            await pg.click(f'[data-qedit="{kid}"]'); await pg.wait_for_timeout(200); await pg.fill('#seDate', '2025-01-03'); await pg.click('#seGo'); await pg.wait_for_timeout(400)
            assert (await pg.evaluate(f"S.quals.find(q=>q.id==='{kid}').date")) == '2025-01-03'
            await pg.screenshot(path=SHOTS + '/qualfix_sheet.png', full_page=True)
        except AssertionError as e:
            import traceback; errors.append('assert: ' + str(e) + ' line ' + str(traceback.extract_tb(e.__traceback__)[-1].lineno)); await pg.screenshot(path=SHOTS + '/qualfix_fail.png')
        await b.close()
    print('errors:', errors)
asyncio.run(main())
