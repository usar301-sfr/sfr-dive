"""On-scene packet, dive board gate, forms → PDF, SOG screen. Run from src/app: python3 tests/test_forms.py"""
import asyncio, os, sys, base64, json, datetime as dt
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, geolocation={"latitude": 32.7911, "longitude": -79.9412}, permissions=["geolocation"])
        now = dt.datetime.now(dt.timezone.utc); stamp = lambda d: d.strftime('%Y-%m-%d %H:%M')
        async def fake(route):
            u = route.request.url
            body = ({"stations": [{"id": "8665530", "name": "Charleston, Cooper River Entrance", "state": "SC", "lat": 32.7808, "lng": -79.9236}]} if "stations.json" in u else
                    {"data": [{"t": stamp(now - dt.timedelta(minutes=6)), "v": "58.6"}]} if "product=water_temperature" in u else
                    {"predictions": [{"t": stamp(now - dt.timedelta(hours=2)), "v": "5.20", "type": "H"}, {"t": stamp(now + dt.timedelta(hours=4)), "v": "0.30", "type": "L"}]} if "product=predictions" in u else
                    {"properties": {"observationStations": "https://api.weather.gov/gridpoints/CHS/1,1/stations"}} if "/points/" in u else
                    {"features": [{"properties": {"stationIdentifier": "KCHS", "name": "Charleston Intl"}}]} if "/gridpoints/" in u else
                    {"features": [{"properties": {"timestamp": (now - dt.timedelta(minutes=10)).isoformat(), "textDescription": "Mostly Cloudy", "temperature": {"value": 14}, "windSpeed": {"value": 22}, "windDirection": {"value": 225}}}]} if "/observations" in u else
                    {"name": "Brittlebank Park", "address": {"road": "Lockwood Dr", "city": "Charleston"}})
            await route.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps(body))
        for host in ("https://api.weather.gov/**", "https://nominatim.openstreetmap.org/**", "https://api.tidesandcurrents.noaa.gov/**"): await ctx.route(host, fake)
        pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("file://" + os.getcwd() + "/Index.html"); await pg.wait_for_timeout(600)
        await pg.evaluate("localStorage.setItem('sfrdive_boardview','cards')")   # most checks below use the full cards; compact view tested on its own
        await pg.evaluate("S.me={name:'Chris Savage',unit:'Special Operations'}; go('forms')"); await pg.wait_for_timeout(200)
        await pg.click('#pkNew'); await pg.wait_for_timeout(200)
        await pg.evaluate("(()=>{ const q=packets()[0]; q.shared=false; savePackets(packets().map(x=>x.id===q.id?q:x)); render(); })()")   # one-phone test; sharing is tested in test_share.py
        await pg.fill('#pkCase', '26-004512'); await pg.dispatch_event('#pkCase', 'change')
        await pg.click('#pkGps'); await pg.wait_for_timeout(1500)
        assert 'Brittlebank Park' in await pg.input_value('#pkLoc')
        # board: add diver, Time In locked until check + PSI
        await pg.click('#pkAddDiver'); await pg.select_option('#sheet [data-f="diver"]', 'Kevin Pool'); assert await pg.locator('#adTank').count() == 0
        await pg.select_option('#sheet [data-f="tender"]', 'Ryan Howlett'); await pg.select_option('#sheet [data-f="safety"]', 'Chad Lobo'); await pg.click('#adGo'); await pg.wait_for_timeout(300)
        # GPS on the packet filled weather / NOAA into the new diver's Dive Log, and they carry to the team log draft
        k = await pg.evaluate("packets()[0].items[0]"); assert k['airTemp'] == 57 and k['waterTemp'] not in ('', None) and 'Cloudy' in k['weather'] and k['tide'] and k['highTide'], k
        dr = await pg.evaluate("diveFromForm(packets()[0], packets()[0].items[0])"); assert dr['weather'] == k['weather'] and dr['tide'] == k['tide'] and dr['wtSource'] and dr['site'].startswith('Brittlebank Park') and dr['lat'] == 32.7911, dr
        # export for personal dive apps: UDDF (SI units) + CSV + text
        ex = await pg.evaluate("""(()=>{ const d={id:'DV-0042', date:'2026-12-03', time:'09:30', purpose:'Training', goals:['Evidence Search'], incident:'', site:'Brittlebank Park', lat:32.7911, lng:-79.9412, water:'Saltwater', entry:'Shore',
            weather:['Cloudy'], wxSource:'NWS KCHS: Mostly Cloudy', airTemp:'61', waterTemp:'58', current:'0.5', vis:'3', tide:'Rising (flood)', wtSource:'NOAA 8665530', notes:'Grid search & recovery <drill>', people:[
            {diver:'Kevin Pool', role:'Primary diver', depth:'22', bottom:'34', surfInt:'60', cyl:'80-2', gasUsed:'1800', egsCyl:'', egsUsed:'', equip:['FFM','Comms'], exposure:'No', exposureHow:[]},
            {diver:'Chad Lobo', role:'Safety diver', depth:'15', bottom:'10', surfInt:'', cyl:'80-3', gasUsed:'500', egsCyl:'', egsUsed:'', equip:[], exposure:'No', exposureHow:[]},
            {diver:'Ryan Howlett', role:'Tender', depth:'', bottom:'', surfInt:'', cyl:'', gasUsed:'', egsCyl:'', egsUsed:'', equip:[], exposure:'', exposureHow:[]}]};
          const rows=[expRow(d,'Kevin Pool')], x=toUddf('Kevin Pool', rows, true), doc=new DOMParser().parseFromString(x,'application/xml');
          const g=t=>{ const e=doc.getElementsByTagName(t)[0]; return e? e.textContent : null; };
          window.EXD=d; return {err: doc.getElementsByTagName('parsererror').length, depth:g('greatestdepth'), dur:g('diveduration'), wt:g('lowesttemperature'), at:g('airtemperature'), si:g('passedtime'), lat:g('latitude'), site:g('name'),
            buddy:doc.getElementsByTagName('buddy').length, notes:g('notes'), dt:g('datetime'), csv:toCsv(rows,false), txt:toText(rows,true)}; })()""")
        assert ex['err'] == 0 and ex['depth'] == '6.71' and ex['dur'] == '2040' and ex['si'] == '3600' and ex['lat'] == '32.7911' and ex['buddy'] == 1, ex
        assert ex['wt'] == '287.59' and ex['at'] == '289.26', ex
        assert 'Tide: Rising (flood)' in ex['notes'] and 'Cloudy' in ex['notes'] and 'Ryan Howlett (Tender)' in ex['notes'] and '<drill>' in ex['notes'], ex['notes']
        hdr = ex['csv'].lstrip('\ufeff').split('\r\n')[0].split(','); row = ex['csv'].split('\r\n')[1]
        assert len(hdr) == 31 and row.startswith('2026-12-03,09:30,Brittlebank Park,32.7911,-79.9412,22,34,60,58,61,3,Cloudy') and 'Grid search' not in ex['csv'], row
        assert 'Max depth: 22 ft' in ex['txt'] and 'Grid search' in ex['txt']
        await pg.evaluate("exportSheet([EXD], 'Kevin Pool')"); await pg.wait_for_timeout(200)
        sh = await pg.inner_text('#sheet'); assert '1 dive' in sh and 'UDDF' in sh and 'Max depth: 22 ft' in sh, sh[:300]
        await pg.screenshot(path=SHOTS + '/40_export.png')
        await pg.select_option('#exWho', 'Chad Lobo'); await pg.wait_for_timeout(150); assert 'Max depth: 15 ft' in await pg.inner_text('#sheet')
        await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(250); await pg.click('.bcard [data-chk]'); await pg.wait_for_timeout(250)
        # check sheet opened: tick 11 of 12 → still locked
        boxes = pg.locator('#sheet [data-ck]'); n = await boxes.count(); assert n == 12
        await pg.evaluate("document.querySelectorAll('#sheet [data-ckgrp]').forEach(b=>b.click())"); await pg.wait_for_timeout(150)   # Check all → every box ticked, cursor lands in the first empty PSI/weight box
        assert await pg.evaluate("[...document.querySelectorAll('#sheet [data-ck]')].every(c=>c.checked)")
        assert await pg.evaluate("document.activeElement.dataset.f") == 'airPsi'
        await pg.screenshot(path=SHOTS + '/29_check_all.png')
        await boxes.nth(11).uncheck()
        for i in range(11): await boxes.nth(i).check()
        await pg.fill('#sheet [data-f="airPsi"]', '3200'); await pg.fill('#sheet [data-f="bpSys"]', '128'); await pg.fill('#sheet [data-f="bpDia"]', '82'); await pg.fill('#sheet [data-f="pulse"]', '76')
        await pg.click('#ckSave'); await pg.wait_for_timeout(300)
        assert not await pg.locator('[data-stamp="timeIn"]').is_disabled() and 'Not finished yet' in await pg.inner_text('.bcard')   # never locked (12/19/2026) – gaps shown instead
        assert '11/12' in await pg.inner_text('.bcard')
        await pg.click('.bcard [data-chk]')
        assert await pg.locator('#sheet [data-na]').count() == 9   # assembled, air on, primary reg can't be N/A
        await pg.click('#sheet [data-na="safetyLine"]'); await pg.evaluate("document.querySelector('#sheet [data-ckrow=\"safetyLine\"]').scrollIntoView()"); await pg.screenshot(path=SHOTS + '/29b_na.png')   # no tending line this dive → N/A counts as done
        assert await pg.locator('#sheet [data-ck="safetyLine"]').is_disabled()
        await pg.click('#sheet [data-na="watch"]'); await pg.click('#sheet [data-na="watch"]')   # toggles back off
        assert not await pg.locator('#sheet [data-ck="watch"]').is_disabled()
        await pg.locator('#sheet [data-ck="watch"]').check()   # N/A off leaves it to be ticked again
        assert await pg.input_value('#sheet [data-f="supervisor"]') == ''   # not the person filling out the board – must be picked
        assert await pg.input_value('#pkStaff') == 'Chris Savage' if await pg.locator('#pkStaff').count() else True
        await pg.click('#ckSave'); await pg.wait_for_timeout(200)
        assert await pg.locator('#sheet.open').count() == 1 and not await pg.evaluate("checkedOK(packets()[0].items[0])")   # no supervisor, no clearance
        await pg.select_option('#sheet [data-f="supervisor"]', 'David Hanley'); await pg.click('#ckSave'); await pg.wait_for_timeout(300)
        assert await pg.evaluate("packets()[0].items[0].checks.safetyLine") == 'na' and await pg.evaluate("checkedOK(packets()[0].items[0])")
        assert 'Not used (N/A): Safety Line Attached' in await pg.evaluate("diveFromForm(packets()[0], packets()[0].items[0]).notes")
        assert await pg.evaluate("packets()[0].items[0].supervisor") == 'David Hanley' and 'Supervisor: David Hanley' in await pg.inner_text('.bcard')
        assert await pg.evaluate("packets()[0].lastSup") == 'David Hanley'   # next diver's check starts with the last supervisor picked
        vt = (await pg.text_content('#view')).lower(); assert 'filled out by' in vt and 'staff / supervisor' not in vt
        assert await pg.input_value('.bcard [data-bpsi="psiIn"]') == '3200'   # from the "Air On" tank pressure
        assert not await pg.locator('[data-stamp="timeIn"]').is_disabled()
        await pg.screenshot(path=SHOTS + '/30_board_ready.png', full_page=True)
        await pg.click('[data-stamp="timeIn"]'); await pg.wait_for_timeout(2300)
        clk = await pg.inner_text('.bcard [data-since]'); assert clk.startswith('0:00:0') and clk != '0:00:00', clk   # live timer ticking
        assert 'in the water' in (await pg.inner_text('#view')).lower()
        await pg.screenshot(path=SHOTS + '/31_board_in.png', full_page=True)
        # pretend 23 minutes went by, then stamp out
        await pg.evaluate("(()=>{ const q=packets()[0]; const it=q.items[0]; const d=new Date(Date.now()-23*60e3-5e3); it.timeIn=[d.getHours(),d.getMinutes(),d.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':'); putPacket(q); render(); })()")
        await pg.fill('.bcard [data-bpsi="psiOut"]', '1400'); await pg.dispatch_event('.bcard [data-bpsi="psiOut"]', 'change'); await pg.wait_for_timeout(200)
        await pg.click('[data-stamp="timeOut"]'); await pg.wait_for_timeout(300)
        it = await pg.evaluate("packets()[0].items[0]"); assert it['bottom'] == '23' and it['psiOut'] == '1400', it
        # depth on the card, then send this dive to the diver: PDF + UDDF via the share menu
        await pg.fill('.bcard [data-bpsi="maxDepth"]', '6'); await pg.dispatch_event('.bcard [data-bpsi="maxDepth"]', 'change'); await pg.wait_for_timeout(200)
        await pg.evaluate("window.SHARED=[]; navigator.canShare=()=>true; navigator.share=async d=>{ SHARED.push(await Promise.all((d.files||[]).map(async f=>({name:f.name, type:f.type, text:await f.text()})))); }; 0")
        await pg.click('.bcard [data-send]'); await pg.wait_for_timeout(250)
        assert await pg.is_checked('#sdVit') and 'This dive' in await pg.inner_text('#sheet')
        await pg.click('#sdGo'); await pg.wait_for_timeout(900)
        sh1 = await pg.evaluate("SHARED[0]"); assert [f['name'].split('.')[-1] for f in sh1] == ['pdf', 'uddf'], [f['name'] for f in sh1]
        assert '<greatestdepth>1.83</greatestdepth>' in sh1[1]['text'] and '<diveduration>1380</diveduration>' in sh1[1]['text'] and 'Kevin' in sh1[1]['text'], sh1[1]['text'][:600]
        assert sh1[0]['text'].count('/Type /Page ') == 1 and 'Vitals: left off' not in sh1[0]['text']
        # whole board: roster + every dive log, vitals off by default, no UDDF
        await pg.click('[data-sc="all"]'); await pg.wait_for_timeout(150); assert not await pg.is_checked('#sdVit')
        await pg.click('#sdGo'); await pg.wait_for_timeout(900)
        sh2 = await pg.evaluate("SHARED[1]"); assert len(sh2) == 1 and sh2[0]['text'].count('/Type /Page ') == 2 and 'Vitals: left off this copy.' in sh2[0]['text'] and 'DIVE ROSTER' in sh2[0]['text'], len(sh2)
        await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(250)
        # next dive: new check needed, SI from previous time out
        await pg.click('.bcard [data-next]'); await pg.wait_for_timeout(300)
        assert '1400 psi' in await pg.inner_text('#sheet') and await pg.locator('#ndTank').count() == 0   # no tank picking; last dive's ending psi shown
        # path 1: quick check → everything carries over; "Same tank" fills what was left; ready for Time In
        assert await pg.input_value('#ndPsi') == '' and await pg.is_checked('input[name="ndC"][value="quick"]')
        await pg.click('#ndGo'); await pg.wait_for_timeout(200); assert await pg.locator('.bcard').count() == 1   # needs the tank pressure
        await pg.click('#ndSame'); assert await pg.input_value('#ndPsi') == '1400'
        await pg.click('#ndGo'); await pg.wait_for_timeout(400)
        q1 = await pg.evaluate("packets()[0].items[1]"); assert q1['supervisor'] == 'David Hanley', q1
        assert q1['checkMode'] == 'quick' and q1['psiIn'] == '1400' and all(q1['checks'].values()), q1
        assert not await pg.locator('.bcard').nth(1).locator('[data-stamp="timeIn"]').is_disabled() and 'quick' in await pg.inner_text('.bcard >> nth=1')
        await pg.evaluate("(()=>{ const q=packets()[0]; q.items.splice(1,1); putPacket(q); render(); })()")
        # path 2: different tank + something changed (weights, mask) → only those unchecked, check sheet opens on them
        await pg.click('.bcard [data-next]'); await pg.wait_for_timeout(300)
        await pg.check('input[name="ndC"][value="changed"]'); await pg.click('[data-chg="weights"]'); await pg.click('[data-chg="mask"]')
        await pg.fill('#ndLbs', '16'); await pg.fill('#ndPsi', '3100'); await pg.click('#ndGo'); await pg.wait_for_timeout(600)
        it2 = await pg.evaluate("packets()[0].items[1]")
        assert it2['psiIn'] == '3100' and it2['numDives'] == '2' and it2['weightLbs'] == '16' and it2['checkMode'] == 'changed', it2
        assert not it2['checks']['weights'] and not it2['checks']['mask'] and it2['checks']['airOn'] and it2['checks']['fins'], it2['checks']
        assert 'Changed since dive 1: Weights, Mask' in await pg.inner_text('#sheet')
        await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(250)
        assert await pg.locator('.bcard').count() == 2 and 'Not finished yet' in await pg.inner_text('.bcard >> nth=1')
        assert await pg.locator('.bcard [data-tank]').count() == 0   # no tank picker on the cards
        # surface-supplied air is picked under Gas: no PSI needed for Time In
        await pg.evaluate("(()=>{ const q=packets()[0]; const it=q.items[1]; CHECKS.forEach(([k])=>{ it.checks[k]=true; }); it.psiIn=''; putPacket(q); render(); })()")
        assert 'no PSI in' in await pg.inner_text('.bcard >> nth=1')
        await pg.locator('.bcard').nth(1).locator('[data-gas]').select_option('SSA'); await pg.wait_for_timeout(200)
        assert await pg.evaluate("packets()[0].items[1].tank") == 'SSA' and not await pg.locator('.bcard').nth(1).locator('[data-stamp="timeIn"]').is_disabled()
        await pg.locator('.bcard').nth(1).locator('[data-gas]').select_option('21'); await pg.wait_for_timeout(200)
        assert await pg.evaluate("packets()[0].items[1].tank") == ''
        # planned dive time: two divers in at once, warning + alarm, status bar, silence, +5
        await pg.evaluate("""(()=>{ window.VIB=[]; navigator.vibrate=x=>{ VIB.push(x); return true; };
          const ago=m=>{ const d=new Date(Date.now()-m*60000); return [d.getHours(),d.getMinutes(),d.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':'); };
          const q=packets()[0]; const mk=(d,t,plan,m)=>{ const it=Object.assign(blankItem('dive'),{diver:d,tank:t,checks:{},psiIn:'3000',planMin:String(plan),timeIn:ago(m)}); CHECKS.forEach(([k])=>it.checks[k]=true); return it; };
          q.items.push(mk('Ethen Woods','80-5',30,27), mk('David Hanley','80-6',20,21)); putPacket(q); render(); })()""")
        await pg.wait_for_timeout(1300)
        assert await pg.locator('#diveBar .dchip').count() == 2, await pg.inner_text('#diveBar')
        assert await pg.locator('#diveBar .dchip.warn').count() == 1 and await pg.locator('#diveBar .dchip.over').count() == 1
        assert 'OVER' in await pg.inner_text('#diveBar .dchip.over') and 'left' in await pg.inner_text('#diveBar .dchip.warn')
        assert await pg.locator('.bcard.over').count() == 1 and await pg.locator('.bcard.warn').count() == 1
        assert len(await pg.evaluate("VIB")) == 2, await pg.evaluate("VIB")   # one warning + one alarm
        assert 'Pool K.' in await pg.inner_text('#diveBar')   # divers out of the water listed too
        await pg.screenshot(path=SHOTS + '/36_timer_bar.png')
        await pg.click('#diveBar .ackb'); await pg.wait_for_timeout(300)
        assert await pg.locator('#diveBar .ackb').count() == 0 and await pg.locator('.bcard.over.acked').count() == 1
        david = pg.locator('.bcard.over'); await david.locator('[data-ext]').click(); await pg.wait_for_timeout(1200)
        it = await pg.evaluate("packets()[0].items.find(i=>i.diver==='David Hanley')"); assert it['planMin'] == '27', it
        assert await pg.locator('.bcard.over').count() == 0
        # bar follows you to other screens while divers are in
        await pg.evaluate("go('home')"); await pg.wait_for_timeout(1200)
        assert await pg.locator('#diveBar .dchip').count() == 2
        await pg.click('#diveBar .dchip >> nth=0'); await pg.wait_for_timeout(400)
        assert await pg.evaluate("S.route") == 'packet'
        await pg.evaluate("(()=>{ const q=packets()[0]; q.items=q.items.filter(i=>!['Ethen Woods','David Hanley'].includes(i.diver)); putPacket(q); render(); })()")
        await pg.evaluate("(()=>{ const q=packets()[0]; const it=q.items[1]; CHECKS.forEach(([k])=>{ it.checks[k]=true; }); it.psiIn='3100'; const d=new Date(Date.now()-60e3*0); it.prevOut=(x=>{ x.setMinutes(x.getMinutes()-15); return [x.getHours(),x.getMinutes(),x.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':'); })(new Date()); putPacket(q); render(); })()")
        await pg.locator('.bcard').nth(1).locator('[data-stamp="timeIn"]').click(); await pg.wait_for_timeout(200)
        it2 = await pg.evaluate("packets()[0].items[1]"); assert it2['numDives'] == '2' and it2['si'] == '15', it2
        # full dive log form: conditions from weather + NOAA
        await pg.locator('.bcard').nth(0).locator('[data-det]').click(); await pg.wait_for_timeout(200)
        await pg.click('#fWx'); await pg.wait_for_timeout(1500)
        assert await pg.input_value('#sheet [data-f="windDir"]') == 'SW' and await pg.input_value('#sheet [data-f="waterTemp"]') == '59'
        assert 'PM' in await pg.input_value('#sheet [data-f="lowTide"]') or 'AM' in await pg.input_value('#sheet [data-f="lowTide"]')
        await pg.locator('#sheet [data-set="bottomType"] .chip[data-v="Silt"]').click(); await pg.locator('#sheet [data-set="waterKind"] .chip[data-v="Contaminated"]').click()
        await pg.fill('#sheet [data-f="vis"]', '2'); await pg.fill('#sheet [data-f="contaminant"]', 'Fuel sheen'); await pg.fill('#sheet [data-f="maxDepth"]', '18'); await pg.fill('#sheet [data-f="avgDepth"]', '12')
        await pg.click('#fSave'); await pg.wait_for_timeout(200)
        # witness + victim
        await pg.click('[data-add="witness"]'); await pg.fill('#sheet [data-f="name"]', 'Test Witness'); await pg.fill('#sheet [data-f="ssn"]', '000-00-0000'); await pg.fill('#sheet [data-f="saw"]', 'Saw the kayak flip about 40 yards off the dock, person went under near the pilings.'); await pg.click('#fSave')
        await pg.click('[data-add="victim"]'); await pg.fill('#sheet [data-f="name"]', 'Test Victim'); await pg.fill('#sheet [data-f="clothes"]', 'Blue life vest (not worn), red shorts'); await pg.fill('#sheet [data-f="swim"]', 'Weak'); await pg.click('#fSave'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS + '/32_packet.png', full_page=True)
        # nothing from the packet reached the (practice) Sheet data
        d1 = await pg.evaluate("packets()[0].items[0]")
        assert len([k for k,v in d1['checks'].items() if v]) == 12 and d1['bottomType'] == ['Silt'] and d1['waterKind'] == ['Contaminated'] and 'name' not in d1, d1   # other forms didn't overwrite it
        store = await pg.evaluate("JSON.stringify(demo.load())"); assert 'Test Witness' not in store and '000-00-0000' not in store
        # PDF
        b64 = await pg.evaluate("packetPdf(packets()[0]).then(b=>b.arrayBuffer()).then(a=>{ let s=''; new Uint8Array(a).forEach(c=>s+=String.fromCharCode(c)); return btoa(s); })")
        open('/tmp/sfrdive_packet.pdf', 'wb').write(base64.b64decode(b64))
        await pg.click('#pkPdf'); await pg.wait_for_timeout(250); await (pg.click('#finAny') if await pg.locator('#finAny').count() else asyncio.sleep(0)); await pg.wait_for_timeout(800)
        assert 'pdf ready' in (await pg.inner_text('#sheet')).lower(); assert await pg.locator('#pdSave').count() == 1
        await pg.screenshot(path=SHOTS + '/33_pdf_ready.png')
        # team dive log from the on-scene form (no vitals)
        await pg.evaluate("closeSheet()"); await pg.locator('.bcard').nth(0).locator('[data-det]').click(); await pg.wait_for_timeout(200); await pg.click('#fLog'); await pg.wait_for_timeout(300)
        assert await pg.input_value('#dfInc') == '26-004512' and 'Brittlebank' in await pg.input_value('#dfSite')
        c0 = pg.locator('.pcard').nth(0); assert await c0.locator('[data-p="depth"]').input_value() == '18' and await c0.locator('[data-p="gasUsed"]').input_value() == '1800'
        assert await pg.locator('.pcard').count() == 4 and 'David Hanley' in await pg.locator('.pcard').nth(3).inner_text()
        await pg.evaluate("closeSheet()")
        # SOG
        await pg.evaluate("go('sog')"); await pg.wait_for_timeout(200)
        assert 'Come to the Surface' in await pg.inner_text('#view')
        await pg.screenshot(path=SHOTS + '/34_sog.png')
        await pg.fill('#sogq', '3000 psi'); await pg.wait_for_timeout(200); t = await pg.inner_text('#view'); assert 'Equipment' in t or 'EQUIPMENT' in t, t[:300]
        assert await pg.locator('mark').count() >= 1
        # delete packet
        await pg.evaluate("go('packet', packets()[0].id)"); await pg.wait_for_timeout(150); await pg.click('#pkDel'); await pg.click('#pkDel'); await pg.wait_for_timeout(200)
        assert await pg.evaluate("packets().length") == 0
        # training packet: dive board + dive logs only, no witness/victim, Training purpose
        await pg.evaluate("go('forms')"); await pg.wait_for_timeout(150); await pg.click('#pkNewT'); await pg.wait_for_timeout(200)
        await pg.fill('#pkTitle', 'Search patterns'); await pg.dispatch_event('#pkTitle', 'change')
        v = await pg.inner_text('#view'); assert 'Training' in v and 'Witnesses' not in v and 'Victims' not in v, v[:400]
        assert await pg.locator('[data-add="witness"]').count() == 0
        pk = await pg.evaluate("packets()[0]"); assert pk['mode'] == 'training' and pk['title'] == 'Search patterns'
        assert (await pg.evaluate("pdfName(packets()[0])")).startswith('SFR Dive Training Search-patterns')
        assert await pg.evaluate("diveFromForm(packets()[0], Object.assign(blankItem('dive'),{diver:'Kevin Pool'})).purpose") == 'Training'
        await pg.evaluate("(()=>{ const q=packets()[0]; q.items.push(Object.assign(blankItem('dive'),{diver:'Kevin Pool',tank:'80-2',checks:{}})); putPacket(q); })()")
        blob_n = await pg.evaluate("packetPdf(packets()[0]).then(b=>b.text()).then(t=>(t.match(/\\/Type \\/Page\\b/g)||[]).length)"); assert blob_n == 3, blob_n   # roster + 1 dive log + board history (12/19/2026)
        # DAN-roster style: add a group, tags in order (no team letters)
        await pg.evaluate("render()"); await pg.wait_for_timeout(150)
        await pg.click('#pkAddDiver'); await pg.wait_for_timeout(200); await pg.click('#adGroup'); await pg.wait_for_timeout(200)
        for n in ('Chad Lobo', 'Ethen Woods', 'James Maloney'): await pg.check(f'[data-gd="{n}"]')
        await pg.fill('#gdOther', 'Lampkin'); await pg.click('#gdGo'); await pg.wait_for_timeout(200)
        assert await pg.locator('#sheet.open').count() == 1   # outside divers need an agency
        await pg.select_option('#gdAg', 'BCSO'); await pg.click('#gdGo'); await pg.wait_for_timeout(300)
        g = await pg.evaluate("packets()[0].items.filter(i=>i.kind==='dive').map(i=>[i.diver,i.tag,i.team||''])")
        assert g[1:] == [['Chad Lobo','1',''],['Ethen Woods','2',''],['James Maloney','3',''],['Lampkin (BCSO)','4','']], g
        assert await pg.locator('[data-bf="team"]').count() == 0
        # weight on a card applies to that diver
        await pg.locator('.bcard').nth(1).locator('[data-bf="weightLbs"]').fill('14'); await pg.locator('.bcard').nth(1).locator('[data-bf="weightLbs"]').dispatch_event('change'); await pg.wait_for_timeout(200)
        assert await pg.evaluate("packets()[0].items[1].weightLbs") == '14'
        # staff / water / vis on the packet flow into the cards
        await pg.evaluate("document.querySelectorAll('#view details[data-fold]').forEach(d=>{ if(!d.open) d.querySelector('summary').click(); })"); await pg.wait_for_timeout(150)   # case details and settings fold once there is a diver (12/21/2026)
        await pg.fill('#pkWT', '77'); await pg.dispatch_event('#pkWT', 'change'); await pg.fill('#pkVis', '5'); await pg.dispatch_event('#pkVis', 'change'); await pg.wait_for_timeout(150)
        assert await pg.evaluate("packets()[0].items.filter(i=>i.kind==='dive').every(i=>i.vis==='5')")
        # air check + reminder
        await pg.evaluate("""(()=>{ const q=packets()[0], it=q.items[1]; const d=new Date(Date.now()-6*60000); CHECKS.forEach(([k])=>{ it.checks[k]=true; }); it.psiIn='3000'; it.tank='80-5';
          it.timeIn=[d.getHours(),d.getMinutes(),d.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':'); q.acMin='5'; putPacket(q); render(); })()""")
        await pg.wait_for_timeout(1300); assert 'Air check due' in await pg.inner_text('.bcard >> nth=1'), await pg.inner_text('.bcard >> nth=1')
        assert 'air check due' in await pg.inner_text('#diveBar')
        await pg.locator('.bcard').nth(1).locator('[data-air]').click(); await pg.wait_for_timeout(250); await pg.fill('#acPsi', '2200'); await pg.click('#acGo'); await pg.wait_for_timeout(1300)
        assert (await pg.evaluate("packets()[0].items[1].airChecks"))[0]['psi'] == '2200'
        t = await pg.inner_text('.bcard >> nth=1'); assert '2200 psi' in t and 'Next air check in' in t, t
        assert '2200 psi' in await pg.inner_text('#diveBar')
        await pg.click('#pkRoster'); await pg.wait_for_timeout(200); r = await pg.inner_text('#sheet')
        assert 'Lampkin' in r and 'Chad Lobo' in r and '3000' in r and 'Vis 5 ft' in r, r
        await pg.screenshot(path=SHOTS + '/41_roster.png'); await pg.evaluate("closeSheet()")
        # compact board: one line per diver, live timer, one action button; tapping the name opens the full card
        await pg.click('[data-bview="compact"]'); await pg.wait_for_timeout(200)
        nd = await pg.evaluate("packets()[0].items.filter(i=>i.kind==='dive').length"); assert await pg.locator('[data-brow]').count() == nd
        r1 = pg.locator('[data-brow]').nth(1); assert await r1.locator('[data-rstamp="timeOut"]').count() == 1
        t0 = await r1.locator('.btm').inner_text()
        for _ in range(15):   # timer ticking (polled: a fixed 1.2 s wait was flaky on a busy machine)
            await pg.wait_for_timeout(200)
            if await r1.locator('.btm').inner_text() != t0: break
        assert await r1.locator('.btm').inner_text() != t0
        await pg.screenshot(path=SHOTS + '/52_compact.png', full_page=True)
        await r1.locator('[data-ropen]').click(); await pg.wait_for_timeout(200)
        assert await pg.locator('.bcard[data-bc]').count() == 1 and await pg.locator('[data-brow]').count() == nd-1
        await pg.click('[data-rclose]'); await pg.click('[data-bview="cards"]'); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-brow]').count() == 0
        dr = await pg.evaluate("diveFromForm(packets()[0], packets()[0].items[1])"); assert 'Air checks: ' in dr['notes'] and 'Weight: 14 lbs' in dr['notes'] and 'Tag #1' in dr['notes'] and 'Team' not in dr['notes'], dr['notes']
        await pg.evaluate("packetPdf(packets()[0]).then(b=>b.arrayBuffer()).then(a=>{ window.PDFB=btoa(String.fromCharCode(...new Uint8Array(a))); })"); await pg.wait_for_timeout(500)
        open('/tmp/sfrdive_shots/roster.pdf','wb').write(base64.b64decode(await pg.evaluate("PDFB")))
        await pg.evaluate("(()=>{ const q=packets()[0]; q.items[1].timeOut=nowHms(); putPacket(q); render(); })()")
        await pg.click('#pkMode'); await pg.wait_for_timeout(200)
        assert await pg.locator('[data-add="witness"]').count() == 1 and await pg.evaluate("packets()[0].mode") == 'incident'
        await pg.evaluate("go('forms')"); await pg.wait_for_timeout(150); assert 'Incident' in await pg.inner_text('#view')
        # dark mode: menu switch, saved, readable cards
        await pg.click('#menuBtn'); await pg.wait_for_timeout(250); await pg.click('[data-theme-set="dark"]'); await pg.wait_for_timeout(150)
        assert await pg.evaluate("document.documentElement.dataset.theme") == 'dark' and await pg.evaluate("localStorage.getItem('sfrdive_theme')") == 'dark'
        await pg.evaluate("closeDrawer()"); await pg.evaluate("go('packet', packets()[0].id)"); await pg.wait_for_timeout(300)
        bg = await pg.evaluate("getComputedStyle(document.querySelector('.bcard')).backgroundColor"); assert bg == 'rgb(24, 32, 42)', bg
        await pg.screenshot(path=SHOTS + '/37_dark_board.png')
        await pg.evaluate("go('home')"); await pg.wait_for_timeout(300); await pg.screenshot(path=SHOTS + '/38_dark_home.png')
        await pg.evaluate("go('cyls')"); await pg.wait_for_timeout(300); await pg.screenshot(path=SHOTS + '/39_dark_cyls.png')
        await pg.emulate_media(media='print'); bgp = await pg.evaluate("getComputedStyle(document.body).backgroundColor"); await pg.emulate_media(media='screen')
        assert bgp != 'rgb(14, 19, 25)', bgp   # printouts stay light
        await pg.evaluate("localStorage.setItem('sfrdive_theme','auto'); applyTheme()")
        await pg.evaluate("savePackets(packets().filter(x=>x.mode!=='training' && x.title!=='Search patterns'))")
        # nitrox math (fsw, 33 fsw/atm): MOD rounds down, EAD rounds up
        m = await pg.evaluate("[modFt(.32,1.4), modFt(.32,1.6), modFt(.36,1.4), modFt(.36,1.6), eadFt(.32,100), eadFt(.36,90), po2At(.32,111), eadFt(.21,60)]")
        assert m == [111, 132, 95, 113, 82, 67, 1.4, 60], m
        g = await pg.evaluate("""[gasAlerts({o2:'32',maxDepth:'100'}).length, gasAlerts({o2:'32',maxDepth:'120'})[0].lvl, gasAlerts({o2:'32',maxDepth:'140'})[0].lvl, gasAlerts({o2:'21',maxDepth:'190'}).length]""")
        assert g == [0, 1, 2, 0], g
        # surface-supplied air: no PSI needed to unlock Time In; under-10-minute surface interval flagged
        st = await pg.evaluate("""(()=>{ const it={kind:'dive',tank:'SSA',checks:{}}; CHECKS.forEach(([k])=>it.checks[k]=true); const d=new Date(Date.now()-5*60000);
            const prev=[d.getHours(),d.getMinutes(),d.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':');
            return [diveState(it), diveState(Object.assign({},it,{tank:'80-1'})), siAlerts({prevOut:prev}).length, siAlerts({prevOut:'00:00:00', timeIn:'00:30:00'}).length]; })()""")
        assert st == ['ready', 'check', 1, 0], st
        # on a card: pick EAN32, enter 120 ft → warning shown with MOD
        await pg.evaluate("""(()=>{ const q=putPacket({id:'pg', mode:'training', title:'Gas', created:new Date().toISOString(), date:todayIso(), location:'', lat:'', lng:'', items:[], by:'Chris Savage'});
            const it=Object.assign(blankItem('dive'),{diver:'Kevin Pool', tank:'80-1', checks:{}, psiIn:'3000', timeIn:nowHms()}); CHECKS.forEach(([k])=>it.checks[k]=true); q.items.push(it); putPacket(q); go('packet','pg'); })()""")
        await pg.wait_for_timeout(200)
        await pg.evaluate("(()=>{ const q=pktById('pg'); q.items[0].timeIn=''; putPacket(q); render(); })()"); await pg.wait_for_timeout(150)
        await pg.select_option('.bcard [data-gas]', '32'); await pg.wait_for_timeout(200)
        assert 'MOD 111 ft (1.4)' in await pg.inner_text('.bcard')
        await pg.fill('.bcard [data-bpsi="maxDepth"]', '120'); await pg.dispatch_event('.bcard [data-bpsi="maxDepth"]', 'change'); await pg.wait_for_timeout(200)
        t = await pg.inner_text('.bcard [data-alerts]'); assert 'PO2 1.48 at 120 ft' in t and 'working limit' in t, t
        assert 'EAN32' in (await pg.evaluate("diveFromForm(pktById('pg'), pktById('pg').items[0]).notes")) and await pg.evaluate("diveFromForm(pktById('pg'), pktById('pg').items[0]).people[0].equip") == ['Nitrox']
        await pg.screenshot(path=SHOTS + '/44_nitrox.png')
        await pg.evaluate("savePackets(packets().filter(x=>x.id!=='pg'))")
        # ERDI certifications + annual swim test
        await pg.evaluate("go('home')"); await pg.wait_for_timeout(200)
        assert 'no erdi swim test on file' in (await pg.inner_text('#view')).lower()
        await pg.evaluate("setScope('all'); go('quals')"); await pg.wait_for_timeout(200); await pg.click('#qSwim'); await pg.wait_for_timeout(300)
        k = pg.locator('.swd[data-n="Kevin Pool"]'); await k.locator('[data-all]').click(); await k.locator('[data-tm="s500"]').fill('11:20')
        c = pg.locator('.swd[data-n="Chad Lobo"]'); await c.locator('[data-ev="s500"]').check(); await c.locator('[data-ev="tread"]').check()
        await pg.click('#swGo'); await pg.wait_for_timeout(300)
        assert await pg.locator('#sheet.open').count() == 1 and 'wasn’t met' in await pg.inner_text('#toast')   # a fail needs a note
        await c.locator('[data-nt]').fill('Did not finish the 800 – retest'); await pg.click('#swGo'); await pg.wait_for_timeout(500)
        q = await pg.evaluate("S.quals.map(x=>[x.diver,x.kind,x.result])"); assert ['Kevin Pool','SWIM','Pass'] in q and ['Chad Lobo','SWIM','Fail'] in q and len(q) == 2, q
        v = await pg.inner_text('#view'); assert 'Current' in v and 'No swim test on file' in v and 'Last test not passed' in v, v[:500]
        # a certification for a Berkeley County diver
        await pg.click('#qCert'); await pg.wait_for_timeout(200); await pg.select_option('#sheet [data-f="diver"]', '__other')
        await pg.fill('#sheet [data-o="diver"]', 'Mike Jones'); await pg.select_option('#sheet [data-oa="diver"]', 'BCSO')
        await pg.fill('#cLvl', 'ERD Supervisor'); await pg.fill('#cNum', 'T-555'); await pg.fill('#cFac', 'Berkeley County Sheriff’s Office'); await pg.fill('#cInst', 'Test Instructor #1')
        await pg.click('#cMore'); await pg.wait_for_timeout(400)   # save and add another for the same diver
        assert await pg.input_value('#sheet [data-o="diver"]') == 'Mike Jones' or await pg.input_value('#sheet [data-f="diver"]') == 'Mike Jones (BCSO)'
        await pg.click('[data-ag="SDI"]'); await pg.fill('#cLvl', 'Rescue Diver'); await pg.fill('#cNum', 'S-1'); await pg.click('#cGo'); await pg.wait_for_timeout(400)
        shq = (await pg.inner_text('#sheet')).lower()
        assert 'erd supervisor' in shq and 'rescue diver' in shq and 'mike jones (bcso)' in shq and 't-555' in shq and 'certifications · 2' in shq and 'instructor: test instructor #1' in shq, shq[:500]
        q2 = await pg.evaluate("S.quals.filter(x=>x.kind==='CERT').map(x=>[x.agency,x.level,x.facility])"); assert ['SDI','Rescue Diver',''] in q2 and ['ERDI','ERD Supervisor','Berkeley County Sheriff’s Office'] in q2, q2
        await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(200); vq = await pg.inner_text('#view'); assert 'Mike Jones (BCSO)' in vq and 'ERD Supervisor · +1 more' in vq, vq[-600:]
        await pg.screenshot(path=SHOTS + '/51_quals.png')
        # diver page shows it; the dive board warns when a diver has no current swim test
        await pg.evaluate("go('diver','Kevin Pool')"); await pg.wait_for_timeout(200); assert 'Current' in await pg.inner_text('#view')
        al = await pg.evaluate("[swimAlerts({diver:'Kevin Pool'}).length, swimAlerts({diver:'Chad Lobo'})[0].t, swimAlerts({diver:'Sam Diver (SCDNR)'}).length]")
        assert al[0] == 0 and 'not passed' in al[1] and al[2] == 0, al
        await pg.evaluate("go('home')"); await pg.wait_for_timeout(200); assert 'Chad Lobo' in await pg.inner_text('.warn.over')
        # time report shows training days
        await pg.evaluate("go('divestats')"); await pg.wait_for_timeout(200); assert 'training days' in (await pg.inner_text('#view')).lower()
        await b.close(); print("errors:", errs); sys.exit(1 if errs else 0)
asyncio.run(main())
