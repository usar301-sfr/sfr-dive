# Home quick actions + bottom navigation (Chief 12/19/2026). Run from src/app after build.py.
import asyncio, os
from playwright.async_api import async_playwright
SHOTS='/tmp/sfrdive_shots'; os.makedirs(SHOTS, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); errs=[]
        for name,w,h in [('phone',390,844),('desktop',1440,900)]:
            ctx=await b.new_context(viewport={'width':w,'height':h})
            await ctx.add_init_script("localStorage.setItem('sfrdive_me', JSON.stringify({name:'Chris Savage', unit:'Special Operations'}))")
            pg=await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('file://'+os.path.abspath('Index.html')); await pg.wait_for_timeout(800)
            # on-scene actions are the first thing on the home screen
            first=await pg.evaluate("document.querySelector('#view').firstElementChild.className"); assert first=='quick', first
            assert await pg.locator('#jcIn').count()==1
            assert await pg.is_visible('#bnav'), 'bottom nav hidden'
            await pg.screenshot(path=f'{SHOTS}/60_home_{name}.png')
            for tab,route in [('gear','gear'),('team','divers'),('home','home')]:
                await pg.click(f'[data-bn="{tab}"]'); await pg.wait_for_timeout(200)
                assert await pg.evaluate("S.route")==route, (tab, await pg.evaluate("S.route"))
                assert await pg.evaluate(f"document.querySelector('[data-bn=\"{tab}\"]').classList.contains('on')")
            await pg.click('[data-bn="board"]'); await pg.wait_for_timeout(200); assert await pg.evaluate("S.route")=='forms'   # no board yet -> board list
            await pg.click('[data-bn="home"]'); await pg.click('#hqInc'); await pg.wait_for_timeout(300)
            assert await pg.evaluate("S.route")=='packet' and await pg.evaluate("pktById(S.sel).mode")=='incident'
            await pg.evaluate("""(()=>{ const q=pktById(S.sel); q.items.push(Object.assign(blankItem('dive'),{diver:'Chad Lobo',timeIn:nowHms(),psiIn:'3000'})); putPacket(q); render(); })()""")
            await pg.wait_for_timeout(200); assert (await pg.inner_text('#bnav .nb')).strip()=='1'   # in-the-water count on the Dive Board button
            await pg.click('[data-bn="home"]'); await pg.click('[data-bn="board"]'); await pg.wait_for_timeout(200)
            assert await pg.evaluate("S.route")=='packet'   # one board going -> straight to it
            await pg.click('[data-bn="more"]'); await pg.wait_for_timeout(200); assert await pg.evaluate("$('#drawer').classList.contains('open')")
            await ctx.close()
        print('errors:', errs); await b.close()
asyncio.run(main())
