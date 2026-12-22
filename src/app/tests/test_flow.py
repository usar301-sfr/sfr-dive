"""No-shortcut flow (12/21/2026): the right way is the quick way, and nothing skipped gets lost. Time In / Time Out are never blocked.
Run from src/app after build.py: python3 tests/test_flow.py   (prints "errors: []" when clean)"""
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
        async def fresh(view='compact', divers=('Kevin Pool', 'Chad Lobo')):
            c = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2); await c.route(lambda u: u.startswith('http'), lambda r: r.abort())
            g = await c.new_page(); g.set_default_timeout(4000); g.on("pageerror", lambda e: errs.append(str(e)))
            await g.goto('file://' + os.path.abspath('github/sandbox/index.html')); await g.wait_for_timeout(500)
            await g.evaluate("([v,ds])=>{ S.me={name:'Chris Savage',unit:'Special Operations'}; localStorage.setItem('sfrdive_boardview',v); window.T=[]; const o=toast; toast=m=>{T.push(m);o(m)}; startBoard('incident'); const q=pktById(S.sel); ds.forEach((d,i)=>q.items.push(Object.assign(blankItem('dive'),{id:'d'+i,diver:d,tag:String(i+1),checks:{}}))); putPacket(q); render(); }", [view, list(divers)])
            await g.wait_for_timeout(300); return g
        async def step(name, fn):
            try: await fn()
            except Exception as e: check(False, name + ' – ' + str(e).split('\n')[0][:110])
        it = lambda i=0: f"pktById(S.sel).items.find(x=>x.id==='d{i}')"
        groups = "document.querySelectorAll('#sheet [data-ckgrp]').forEach(b=>b.click())"
        async def do_check(g, i=0, psi='3000', sup='David Hanley'):
            await g.evaluate(f"checkSheet(pktById(S.sel), {it(i)})"); await g.wait_for_timeout(150); await g.evaluate(groups); await g.fill('#sheet [data-f="airPsi"]', psi); await g.select_option('#sheet [data-f="supervisor"]', sup)
        async def one():   # the check itself
            g = await fresh(); await g.click('[data-brow="d0"] [data-rchk]'); await g.wait_for_timeout(150)
            check(await g.locator('#sheet [data-ckall]').count() == 1 and await g.locator('#sheet [data-ckgrp]').count() == 3, 'Check all is there, plus the three groups')
            await g.click('#sheet [data-ckall]'); check(await g.evaluate("[...document.querySelectorAll('#sheet [data-ck]')].every(c=>c.checked) && document.activeElement.dataset.f==='airPsi'"), 'Check all ticks all 12 and puts the cursor in tank PSI')
            check('left' in await g.inner_text('#ckSave') or 'PSI' in await g.inner_text('#ckSave') or 'cleared' in await g.inner_text('#ckSave'), 'Check all alone doesn’t finish the check')
            check(await g.evaluate("CHECKS.length===12 && document.querySelectorAll('#sheet [data-ck]').length===12"), 'all 12 SOG items are still there')
            check('unlock Time In' not in await g.inner_text('#sheet'), 'the old "unlock Time In" wording is gone')
            await g.evaluate(groups); await g.select_option('#sheet [data-f="supervisor"]', 'David Hanley'); check('PSI' in await g.inner_text('#ckSave'), 'the save button says tank PSI is still needed')
            await g.click('#ckSave'); await g.wait_for_timeout(150); check(await g.evaluate(f"!checkedOK({it()})"), 'no tank pressure = check not complete')
            await do_check(g, sup='Kevin Pool'); await g.click('#ckSave'); await g.wait_for_timeout(150)
            check(await g.locator('#sheet.open').count() == 1 and await g.evaluate(f"!checkedOK({it()})"), 'a diver can’t clear himself')
            await g.select_option('#sheet [data-f="supervisor"]', 'David Hanley'); check('ready' in (await g.inner_text('#ckSave')).lower(), 'the save button says ready when everything is in')
            await g.fill('#sheet [data-f="airPsi"]', '9000'); await g.click('#ckSave'); await g.wait_for_timeout(100); check(await g.locator('#sheet.open').count() == 1, '9000 psi is refused')
            await g.fill('#sheet [data-f="airPsi"]', '5'); await g.click('#ckSave'); await g.wait_for_timeout(100); check(await g.locator('#sheet.open').count() == 1, '5 psi asks first')
            await g.fill('#sheet [data-f="airPsi"]', '3000'); await g.click('#ckSave'); await g.wait_for_timeout(200)
            check(await g.evaluate(f"diveState({it()})==='ready' && {it()}.checkBy==='Chris Savage' && !!{it()}.checkAt"), 'complete check = ready, with who and when')
            check(await g.evaluate("pktById(S.sel).sup") == 'David Hanley', 'the person who cleared him becomes the supervisor when none was set')
        async def two():   # save and go to the next diver
            g = await fresh(); await do_check(g); await g.click('#ckNext'); await g.wait_for_timeout(500)
            check('CHAD LOBO' in (await g.inner_text('#sheet h3')).upper(), '"Save & check next" opens the next diver'); check(await g.evaluate(f"checkedOK({it(0)})"), 'and the first one is saved')
        async def three():   # skipped the check, went in anyway
            for view, root in (('compact', '[data-brow="d0"]'), ('cards', '[data-bc="d0"]')):
                g = await fresh(view)
                w = lambda s: g.evaluate(f"(()=>{{const r=document.querySelector({(root+' '+s)!r}).getBoundingClientRect(); return r.width*r.height}})()")
                if view == 'compact': check(await w('[data-rchk]') > await w('[data-rstamp="timeIn"]'), 'Check is the big button, In is the small one')
                await g.click(root + (' [data-rstamp="timeIn"]' if view == 'compact' else ' [data-stamp="timeIn"]')); await g.wait_for_timeout(200)
                check(await g.evaluate(f"diveState({it()})") == 'in', f'{view}: Time In still works with no check'); check(await g.locator('#sheet.open').count() == 0, f'{view}: no pop-up in the way of the next diver going in')
                t = await g.inner_text(root + ' [data-fix]'); check('0/12' in t, f'{view}: a "finish check" button stays while in the water: {t!r}')
                await g.click(root + ' [data-fix]'); await g.wait_for_timeout(200); check('PRE-DIVE CHECK' in (await g.inner_text('#sheet h3')).upper(), f'{view}: it opens the check')
                await g.evaluate(groups); await g.fill('#sheet [data-f="airPsi"]', '3000'); await g.select_option('#sheet [data-f="supervisor"]', 'David Hanley'); await g.click('#ckSave'); await g.wait_for_timeout(200)
                check(await g.locator(root + ' [data-fix]').count() == 0, f'{view}: the button goes away once finished'); check(await g.evaluate(f"/0\\/12/.test({it()}.entryGaps) && !!{it()}.checkLate"), f'{view}: the record still says he went in unchecked, and when it was finished')
        async def four():   # out: PSI and depth together
            g = await fresh(); await g.evaluate(f"stampDive(pktById(S.sel),'d0','timeIn')"); await g.click('[data-brow="d0"] [data-rstamp="timeOut"]'); await g.wait_for_timeout(200)
            await g.fill('#toPsi', '1200'); await g.fill('#toDepth', '32'); await g.click('#toGo'); await g.wait_for_timeout(200); check(await g.evaluate(f"[{it()}.psiOut,{it()}.maxDepth].join()") == '1200,32', 'PSI out and max depth go in together')
        async def out2():   # nothing in the way
            g = await fresh(divers=('Kevin Pool','Chad Lobo','Ryan Howlett','James Maloney')); await g.evaluate("stampDive(pktById(S.sel),'d0','timeIn')"); await g.wait_for_timeout(1200)
            h = await g.evaluate("document.querySelector('.dbar').getBoundingClientRect().height"); check(h <= 190, f'the bar at the top stays short with 3 divers on the surface ({h:.0f} px)')
            await g.click('[data-brow="d0"] [data-rstamp="timeOut"]'); await g.wait_for_timeout(300)
            check(await g.evaluate("(()=>{const r=$('#toGo').getBoundingClientRect(), e=document.elementFromPoint(r.x+r.width/2, r.y+r.height/2); return e===$('#toGo')})()"), 'nothing covers the Save button after Time Out')
        async def five():   # supervisor in one tap
            g = await fresh(); await g.click('#supMe'); await g.wait_for_timeout(200); check(await g.evaluate("pktById(S.sel).sup") == 'Chris Savage', 'one tap: I’m the supervisor')
        async def six():   # what's left
            g = await fresh(); await g.evaluate(f"stampDive(pktById(S.sel),'d0','timeIn'); stampDive(pktById(S.sel),'d0','timeOut'); closeSheet()"); await g.wait_for_timeout(200)
            t = await g.inner_text('#pkLeft'); print('     ', t.replace('\n', ' | '))
            check(all(x in t.lower() for x in ('case #', 'location', 'supervisor', 'pool k.', 'check', 'psi out', 'max depth')), '"Left to do" lists everything skipped')
            await g.click('#pkLeft [data-left^="loc"]'); await g.wait_for_timeout(300); check(await g.evaluate("document.activeElement.id") == 'pkLoc', 'tapping an item goes straight to it')
            await g.evaluate("document.activeElement.blur()"); await g.click('#pkPdf'); await g.wait_for_timeout(500); check('left' in (await g.inner_text('#sheet h3')).lower(), 'making the PDF shows what’s missing first')
            await g.click('#finAny'); await g.wait_for_timeout(900); check('PDF READY' in (await g.inner_text('#sheet')).upper(), 'and still lets you make it'); await g.evaluate("closeSheet()"); await g.wait_for_timeout(200)
        async def seven():   # ending a board
            g = await fresh(); await g.evaluate(f"stampDive(pktById(S.sel),'d0','timeIn')"); await g.click('#pkEnd'); await g.wait_for_timeout(200)
            check(await g.locator('#endGo').count() == 0 and any('in the water' in x for x in await g.evaluate("T")), 'can’t start to end a board with someone in the water')
            await g.evaluate(f"stampDive(pktById(S.sel),'d0','timeOut'); closeSheet()"); await g.wait_for_timeout(200); await g.click('#pkEnd'); await g.wait_for_timeout(300)
            check('No PDF' in await g.inner_text('#sheet') and await g.locator('#endPdf').count() == 1, 'ending warns that no PDF was made and offers it first')
            await g.click('#endGo'); await g.wait_for_timeout(200); check(await g.evaluate("packets().length") == 1, 'one tap doesn’t end it'); await g.click('#endGo'); await g.wait_for_timeout(500); check(await g.evaluate("packets().length") == 0, 'a second tap does')
        async def eight():   # done right: nothing nags
            g = await fresh(divers=('Kevin Pool',)); await g.evaluate("(()=>{const q=pktById(S.sel);q.caseNo='26-1';q.location='Lake';putPacket(q)})()"); await do_check(g); await g.click('#ckSave'); await g.wait_for_timeout(200)
            await g.click('[data-rstamp="timeIn"]'); await g.click('[data-rstamp="timeOut"]'); await g.wait_for_timeout(200); await g.fill('#toPsi', '1200'); await g.fill('#toDepth', '20'); await g.click('#toGo'); await g.wait_for_timeout(200)
            check('nothing left' in (await g.inner_text('#pkLeft')).lower(), 'done right: "Nothing left to do"'); await g.click('#pkPdf'); await g.wait_for_timeout(900); check('PDF READY' in (await g.inner_text('#sheet')).upper(), 'and the PDF opens with no extra step')
        for n, f in (('check', one), ('next diver', two), ('skipped check', three), ('time out', four), ('nothing in the way', out2), ('supervisor', five), ('left to do', six), ('ending', seven), ('done right', eight)): await step(n, f)
        await b.close()
    print('errors:', errs + FAILS)
    if errs or FAILS: sys.exit(1)
asyncio.run(main())
