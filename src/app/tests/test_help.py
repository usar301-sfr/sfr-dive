# Help & suggestions (12/17/2026): send from the footer link, see it under My reports, admin marks + replies, sender sees the reply,
# offline reports wait on the phone and send later. Run from src/app after build.py. Prints "errors: []" when clean.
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
        await pg.evaluate("localStorage.removeItem('sfrdive_demo_fb'); localStorage.removeItem('sfrdive_fbq'); 0")
        bem = await pg.evaluate("S.divers.find(n=>/\\(Berkeley EMS\\)$/.test(n))")
        await pg.evaluate(f"signedIn({{name:{bem!r}, unit:'Berkeley County EMS', shift:''}}); go('divestats')"); await pg.wait_for_timeout(300)
        # footer link on a normal screen opens the form with that screen picked
        await pg.click('[data-helpfoot]'); await pg.wait_for_timeout(200)
        assert await pg.input_value('#fbScr') == 'Time reports'
        await pg.click('[data-fbt="Suggestion"]'); await pg.fill('#fbMsg', 'Add a column for night dives'); await pg.screenshot(path=SHOTS + '/help_form.png')
        await pg.click('#fbGo'); await pg.wait_for_timeout(300)
        l = await pg.evaluate("demoFb.load()")
        assert len(l) == 1 and l[0]['type'] == 'Suggestion' and l[0]['screen'] == 'Time reports' and l[0]['name'] == bem and l[0]['agency'] == 'Berkeley County EMS' and l[0]['device'], l
        # offline: queued, then sent
        await pg.evaluate("window.__realSend=api.sendFeedback; api.sendFeedback=async()=>{ throw new Error(OFFLINE_MSG); }; 0")
        await pg.evaluate("go('help')"); await pg.wait_for_timeout(300)
        await pg.click('[data-fbnew="Problem"]'); await pg.fill('#fbMsg', 'Time Out button hard to hit with gloves'); await pg.click('#fbGo'); await pg.wait_for_timeout(300)
        assert await pg.evaluate("fbQueue().length") == 1
        await pg.evaluate("api.sendFeedback=window.__realSend; 0"); await pg.evaluate("go('help')"); await pg.wait_for_timeout(200)
        await pg.click('#fbRetry'); await pg.wait_for_timeout(400)
        assert await pg.evaluate("fbQueue().length") == 0 and await pg.evaluate("demoFb.load().length") == 2
        await pg.evaluate("S.fbMine=null; go('help')"); await pg.wait_for_timeout(400)
        t = await pg.inner_text('#view'); assert 'night dives' in t and 'gloves' in t, t[:600]
        await pg.screenshot(path=SHOTS + '/help_page.png', full_page=True)
        # admin: Summerville admin sees both, replies
        await pg.evaluate("signedIn({name:'Chris Savage', unit:'Special Operations', shift:''}); S.adm={n:'Chris Savage',pin:'0000',ok:true}; load().then(()=>go('home'))"); await pg.wait_for_timeout(500)
        assert '2 new help reports' in await pg.inner_text('#view')
        await pg.evaluate("go('fbadmin')"); await pg.wait_for_timeout(400)
        assert await pg.locator('[data-fb]').count() == 2
        await pg.screenshot(path=SHOTS + '/help_admin.png', full_page=True)
        fid = await pg.evaluate("demoFb.load().find(f=>/gloves/.test(f.message)).id")
        await pg.click(f'[data-fb="{fid}"]'); await pg.wait_for_timeout(200)
        await pg.click('[data-fbs="Planned"]'); await pg.fill('#fbRep', 'Bigger Time Out button coming next week'); await pg.click('#fbSave'); await pg.wait_for_timeout(300)
        f = await pg.evaluate(f"demoFb.load().find(f=>f.id==='{fid}')")
        assert f['status'] == 'Planned' and f['reply'].startswith('Bigger') and f['updatedBy'] == 'Chris Savage', f
        await pg.click('[data-fbf="Planned"]'); await pg.wait_for_timeout(200); assert await pg.locator('[data-fb]').count() == 1
        # sender sees the reply
        await pg.evaluate(f"S.adm={{}}; signedIn({{name:{bem!r}, unit:'Berkeley County EMS', shift:''}}); S.fbMine=null; go('help')"); await pg.wait_for_timeout(400)
        t = await pg.inner_text('#view'); assert 'Bigger Time Out button' in t and 'Planned' in t, t[:800]
        await b.close()
    print('errors:', errors)
asyncio.run(main())
