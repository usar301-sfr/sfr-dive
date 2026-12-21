# Admin to-do list on Home (Chief 12/20/2026): shown only to admins, items clear themselves when done. Prints "errors: []" when clean.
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
            # a non-admin never sees it
            await pg.evaluate("signedIn({name:'Kevin Pool', unit:'', shift:''}); go('home')"); await pg.wait_for_timeout(300)
            assert await pg.locator('#adTodo').count() == 0, 'diver sees admin to-do'
            # Kevin adds an unverified card → becomes a to-do for the admin
            await pg.evaluate("go('profile')"); await pg.wait_for_timeout(300)
            await pg.click('#pfCert'); await pg.wait_for_timeout(200); await pg.fill('#cLvl', 'ERD II Diver Technician'); await pg.click('#cGo'); await pg.wait_for_timeout(400)
            # admin signs in → toast + card, before any PIN
            await pg.evaluate("signedIn({name:'Chris Savage', unit:'Special Operations', shift:''}); go('home')"); await pg.wait_for_timeout(300)
            toast = await pg.inner_text('#toast'); assert 'admin to-do' in toast, toast
            t = await pg.inner_text('#adTodo'); assert 'Admin to-do' in t and 'to verify' in t and 'Kevin Pool' in t, t
            assert 'PIN asked when you act' in t
            n0 = await pg.locator('[data-todo]').count(); assert n0 >= 2, n0
            await pg.screenshot(path=SHOTS + '/todo_home.png', full_page=False)
            # tap the verify item → PIN → verify list → verify Kevin's card
            await pg.click('[data-todo="verify"]'); await pg.wait_for_timeout(300)
            await pg.fill('#waPin', '0000'); await pg.click('#waGo'); await pg.wait_for_timeout(500)
            for _ in range(20):
                btn = pg.locator('#sheet [data-qver]')
                if await btn.count() == 0: break
                await btn.first.click(); await pg.wait_for_timeout(350)
            await pg.evaluate("closeSheet(); go('home')"); await pg.wait_for_timeout(300)
            assert await pg.locator('[data-todo="verify"]').count() == 0, 'verify item should clear when all are verified'
            # other actions route to the right screen
            if await pg.locator('[data-todo="over"]').count():
                await pg.click('[data-todo="over"]'); await pg.wait_for_timeout(300); assert await pg.evaluate("S.route") == 'due'
                await pg.evaluate("go('home')"); await pg.wait_for_timeout(200)
            if await pg.locator('[data-todo="ready"]').count():
                await pg.click('[data-todo="ready"]'); await pg.wait_for_timeout(300); assert await pg.evaluate("S.route") == 'ready'
                await pg.evaluate("go('home')"); await pg.wait_for_timeout(200)
            # old server → paste Code.gs item (live only, faked here)
            has = await pg.evaluate("(()=>{ const L=LIVE; S.apiV=20; return adminTodos().some(x=>x.k==='api') || !L; })()"); assert has
            # same list on the Admin screen once unlocked
            await pg.evaluate("go('admin')"); await pg.wait_for_timeout(300)
            assert await pg.locator('#adTodo').count() == 1
            await pg.screenshot(path=SHOTS + '/todo_admin.png')
        except Exception as e:
            errors.append('FAIL: ' + repr(e)); await pg.screenshot(path=SHOTS + '/todo_fail.png')
        await b.close()
    print('errors:', errors)
asyncio.run(main())
