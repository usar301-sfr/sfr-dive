# Personnel & qualifications (Chief's item 5, 12/19/2026): My Profile, certification verification, skills check, medical clearance
# (admin, status only), approved training days, per-agency requirements, Team readiness, dive-board warnings. Prints "errors: []" when clean.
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
            K = 'Kevin Pool'
            await pg.evaluate("localStorage.setItem('sfrdive_scope','all'); signedIn({name:'Kevin Pool', unit:'', shift:''}); go('profile')"); await pg.wait_for_timeout(300)
            t = await pg.inner_text('#view'); assert 'my profile' in t.lower() and 'Not ready' in t, t[:400]
            for s in ('Certification', 'Annual swim test', 'Training days', 'Annual skills check', 'Medical clearance'): assert s in t, s
            # his own medical clearance – no admin PIN needed (Chief 12/19/2026)
            assert 'Enter my clearance' in await pg.inner_text('#pfMed')
            await pg.click('#pfMed'); await pg.wait_for_timeout(300); assert await pg.locator('#waPin').count() == 0 and await pg.locator('#mdGo').count() == 1
            await pg.click('#mdGo'); await pg.wait_for_timeout(400)
            m0 = await pg.evaluate("S.quals.find(q=>q.kind==='MED'&&q.diver==='Kevin Pool')"); assert m0 and m0['by'] == 'Kevin Pool' and m0['notes'] == '', m0
            assert 'self-reported' in await pg.inner_text('#view')
            # but not someone else's
            await pg.evaluate("medSheet('David Hanley')"); await pg.wait_for_timeout(300); assert await pg.locator('#waPin').count() == 1, 'someone else = admin PIN'
            await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(200)
            # Kevin adds his own card → not verified yet
            await pg.click('#pfCert'); await pg.wait_for_timeout(200); await pg.fill('#cLvl', 'ERD II Diver Technician'); await pg.click('#cGo'); await pg.wait_for_timeout(400)
            c = await pg.evaluate("S.quals.filter(q=>q.kind==='CERT'&&q.diver==='Kevin Pool').sort((a,b)=>b.id.localeCompare(a.id))[0]")
            assert not c.get('verifiedBy'), c
            assert 'not verified yet' in (await pg.inner_text('#view')).lower()
            # swim test + skills check + an approved training day
            await pg.evaluate("swimTestSheet(['Kevin Pool'])"); await pg.wait_for_timeout(200); await pg.click('[data-all="0"]')
            await pg.evaluate("(()=>{ const s=document.querySelector('#sheet [data-f=\"evaluator\"]'); if(s){ s.value='Chris Savage'; s.dispatchEvent(new Event('change')); } })()")
            await pg.click('#swGo'); await pg.wait_for_timeout(400)
            await pg.click('#pfSkills'); await pg.wait_for_timeout(200)
            n_sk = await pg.locator('[data-sk]').count(); assert n_sk >= 8, n_sk
            await pg.evaluate("(()=>{ const s=document.querySelector('#sheet [data-f=\"evaluator\"]'); s.value='Chris Savage'; s.dispatchEvent(new Event('change')); })()")
            await pg.click('#skGo'); await pg.wait_for_timeout(300)
            assert 'still need work' in (await pg.inner_text('#toast')) or await pg.locator('#skGo').count() == 1, 'a fail needs a note'
            await pg.click('#skAll'); await pg.click('#skGo'); await pg.wait_for_timeout(400)
            sk = await pg.evaluate("S.quals.find(q=>q.kind==='SKILLS'&&q.diver==='Kevin Pool')"); assert sk and sk['result'] == 'Pass' and len(sk['items']) == n_sk, sk
            await pg.click('#pfTrain'); await pg.wait_for_timeout(200); await pg.fill('#tdWhat', 'Ice rescue class')
            await pg.evaluate("(()=>{ const s=document.querySelector('#sheet [data-f=\"evaluator\"]'); s.value='Chris Savage'; s.dispatchEvent(new Event('change')); })()")
            await pg.click('#tdGo'); await pg.wait_for_timeout(400)
            tr = await pg.evaluate("readiness('Kevin Pool').items.find(i=>i.k==='train')"); assert tr['have'] >= 1 and any(d['what'] == 'Ice rescue class' for d in tr['days']), tr
            # medical: Kevin isn't an admin → admin PIN prompt; practice admin = Chris Savage / 0000
            await pg.evaluate("signedIn({name:'Chris Savage', unit:'Special Operations', shift:''}); go('profile','Kevin Pool')"); await pg.wait_for_timeout(300)
            await pg.evaluate("medSheet('Kevin Pool')"); await pg.wait_for_timeout(200)
            await pg.fill('#waPin', '0000'); await pg.click('#waGo'); await pg.wait_for_timeout(500)
            sh = await pg.inner_text('#sheet'); assert 'No conditions, restrictions' in sh and await pg.locator('#sheet textarea, #sheet #mdNotes').count() == 0, sh[:300]
            await pg.screenshot(path=SHOTS + '/ready_med.png')
            await pg.click('#mdGo'); await pg.wait_for_timeout(400)
            m = await pg.evaluate("S.quals.filter(q=>q.kind==='MED'&&q.diver==='Kevin Pool').pop()"); assert m['result'] == 'Cleared' and m['notes'] == '' and m['evaluator'] == '' and m['by'] == 'Chris Savage', m
            # admin verifies the card from Team readiness
            await pg.evaluate("go('ready')"); await pg.wait_for_timeout(300)
            await pg.click('#rdVer'); await pg.wait_for_timeout(300)
            await pg.click(f'[data-qver="{c["id"]}"]'); await pg.wait_for_timeout(400)
            c2 = await pg.evaluate(f"S.quals.find(q=>q.id==='{c['id']}')"); assert c2['verifiedBy'] == 'Chris Savage', c2
            await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(200)
            r = await pg.evaluate("readiness('Kevin Pool')")
            assert not r['bad'], r['bad']; assert r['st'] in ('ready', 'warn'), r['st']
            if r['st'] == 'warn': assert [i['k'] for i in r['warn']] == ['train'], r['warn']
            # Team readiness table agrees with the tiles
            await pg.evaluate("go('ready')"); await pg.wait_for_timeout(300)
            tiles = await pg.evaluate("[...document.querySelectorAll('[data-rf] b')].map(b=>+b.textContent)")
            assert sum(tiles) == await pg.evaluate("readyPeople().length") == await pg.locator('tr[data-pf]').count(), tiles
            row = await pg.inner_text('tr[data-pf="Kevin Pool"]'); assert 'Ready' in row and 'Not ready' not in row, row
            await pg.screenshot(path=SHOTS + '/ready_team.png', full_page=True)
            await pg.click('[data-rf="not"]'); await pg.wait_for_timeout(200); assert await pg.locator('tr[data-pf="Kevin Pool"]').count() == 0
            await pg.click('tr[data-pf]'); await pg.wait_for_timeout(300); assert await pg.evaluate("S.route") == 'profile'
            # requirements: BCSO gets its own (no swim test); Kevin's (SFR) still the team default
            await pg.evaluate("reqSheet('BCSO')"); await pg.wait_for_timeout(300)
            await pg.check('#rqOwn'); await pg.uncheck('#rqSwim'); await pg.fill('#rqTd', '6'); await pg.click('#rqGo'); await pg.wait_for_timeout(400)
            rq = await pg.evaluate("S.reqs"); assert rq['BCSO']['swim'] is False and rq['BCSO']['trainDays'] == 6 and 'Summerville' not in rq, rq
            assert await pg.evaluate("reqFor('BCSO').swim") is False and await pg.evaluate("reqFor('Summerville').swim") is True
            assert await pg.evaluate("readiness('Joe Diver (BCSO)').items.some(i=>i.k==='swim')") is False
            await pg.screenshot(path=SHOTS + '/ready_reqs.png')
            await pg.evaluate("reqSheet('BCSO')"); await pg.wait_for_timeout(300); await pg.uncheck('#rqOwn'); await pg.click('#rqGo'); await pg.wait_for_timeout(400)
            assert 'BCSO' not in await pg.evaluate("S.reqs"), 'back to the team default'
            await pg.evaluate("closeSheet()")
            # dive board: a not-ready diver is warned about (never blocked)
            al = await pg.evaluate("diveAlerts({kind:'dive', id:'x', diver:'David Hanley', safety:'Kevin Pool', checks:{}}, {items:[]}).map(a=>a.t)")
            assert any('David Hanley: not ready for dive status' in a for a in al) and not any(a.startswith('Kevin Pool') for a in al), al
            assert await pg.evaluate("diveAlerts({kind:'dive', id:'y', diver:'Someone New (DCSO)', checks:{}}, {items:[]}).length") == 0, 'mutual aid with no records: no warning'
            await pg.evaluate("readyNote(['David Hanley'])"); await pg.wait_for_timeout(100)
            assert 'Not ready for dive status' in await pg.inner_text('#toast')
            # due list shows skills & medical renewals
            ev = await pg.evaluate("dueEvents().filter(e=>e.id==='Kevin Pool').map(e=>e.k)"); assert 'Skills check' in ev and 'Medical' in ev, ev
            # navigation
            assert await pg.evaluate("NAV_TAB.profile") == 'team'
            await pg.evaluate("go('divers')"); await pg.wait_for_timeout(200); assert await pg.locator('[data-nav="ready"]').count() >= 1
            await pg.evaluate("go('profile')"); await pg.wait_for_timeout(300); await pg.screenshot(path=SHOTS + '/ready_profile.png', full_page=True)
        except AssertionError as e:
            import traceback; traceback.print_exc(); errors.append('assert: ' + str(e))
        await b.close()
    print('errors:', errors)
asyncio.run(main())
