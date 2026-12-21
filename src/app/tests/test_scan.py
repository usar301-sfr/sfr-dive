# 📷 Scan (12/18/2026): card / label text → form fields, then the person checks and saves; card photo kept with the record.
# Run from src/app after build.py. Prints "errors: []" when clean.
import asyncio, os, json
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)
IMG = '/tmp/test_photo.jpg'
CARDS = [  # (text as Drive might read it, expected fields)
  ("International Training\nEmergency Response Diving International\nERD II Diver Technician\nKEVIN POOL\nCert #: 123456\nCert Date: 06/10/2025\nInstructor: Jane Doe #4411\nFacility: Summerville Fire-Rescue",
   {'agency': 'ERDI', 'level': 'ERD II Diver Technician', 'number': '123456', 'date': '2025-06-10', 'instructor': 'Jane Doe #4411', 'facility': 'Summerville Fire-Rescue', 'diver': 'Kevin Pool'}),
  ("SDI\nScuba Diving International\nRYAN HOWLETT\nRescue Diver\nCertification Number\n778899\nIssued\nMar 3, 2024\nDive Center: Charleston Scuba",
   {'agency': 'SDI', 'level': 'Rescue Diver', 'number': '778899', 'date': '2024-03-03', 'facility': 'Charleston Scuba', 'diver': 'Ryan Howlett'}),
  ("PADI\nOPEN WATER DIVER\nHanley, David\nDiver No. 0705AB1234\nDate 12 Aug 2019",
   {'agency': 'PADI', 'level': 'OPEN WATER DIVER', 'number': '0705AB1234', 'date': '2019-08-12', 'diver': 'David Hanley'}),
  ("DAN\nDivers Alert Network\nMember ID: 3344556\nExpires: 05/31/2030\nChad Lobo",
   {'agency': 'DAN', 'number': '3344556', 'expires': '2030-05-31', 'diver': 'Chad Lobo'}),
  ("ERDI\nERD I\nDiver Technician\nJames Maloney\n# A-55120\n2/14/25",
   {'agency': 'ERDI', 'level': 'ERD 1 Diver Technician', 'number': 'A-55120', 'date': '2025-02-14', 'diver': 'James Maloney'}),
    # SDI app "Digital Certification Card" screenshot (Chief 12/19/2026, Chad's card) – two reading orders
    ("Digital Certification Card\nSDI SCUBA DIVING INTERNATIONAL\nDIVEMASTER\ntdisdi.com\nChad Lobo\nHas completed the course requirements for the\nrating of:\nMember: #40001\nDate: 2026-06-01\nDivemaster SDI\nFacility: Summerville Fire-Rescue\nSummerville, SC, South Carolina United States\nInst: Jane Sample Member: #10001\nRSTC Member | EUF/ISO #9001 Certified | www.tdisdi.com",
     {'agency': 'SDI', 'level': 'Divemaster SDI', 'number': '40001', 'date': '2026-06-01', 'facility': 'Summerville Fire-Rescue', 'instructor': 'Jane Sample Member: #10001', 'diver': 'Chad Lobo'}),
    ("15:09\nDigital Certification Card\nSDI\nSCUBA\nDIVING\nINTERNATIONAL\nDIVEMASTER\ntdisdi.com\nMember: #40001\nDate: 2026-06-01\nChad Lobo\nHas completed the course requirements for the rating of:\nDivemaster SDI\nFacility: Summerville Fire-Rescue\nInst: Jane Sample Member: #10001\nSummerville, SC, South Carolina United States\nRSTC Member | EUF/ISO #9001 Certified | www.tdisdi.com",
     {'agency': 'SDI', 'level': 'Divemaster SDI', 'number': '40001', 'date': '2026-06-01', 'facility': 'Summerville Fire-Rescue', 'instructor': 'Jane Sample Member: #10001', 'diver': 'Chad Lobo'}),
    # Google's reader mangling the SDI card's instructor line (Chief 12/20/2026) – made-up names and numbers
    ("Digital Certification Card\nSDI\nChad Lobo\nMember: #40001\nDate: 2026-06-01\nDivemaster SDI\nFacility: Summerville Fire-Rescue\nlnst: Jane Sample Member: #10001",
     {'agency': 'SDI', 'level': 'Divemaster SDI', 'number': '40001', 'facility': 'Summerville Fire-Rescue', 'instructor': 'Jane Sample Member: #10001', 'diver': 'Chad Lobo'}),
    ("SDI\nChad Lobo\nMember: #40001\nDivemaster SDI\nFacility: Summerville Fire-Rescue\nInst.\nJane Sample\nMember: #10001",
     {'agency': 'SDI', 'level': 'Divemaster SDI', 'number': '40001', 'facility': 'Summerville Fire-Rescue', 'instructor': 'Jane Sample Member: #10001', 'diver': 'Chad Lobo'}),
    ("SDI\nChad Lobo\nMember: #40001\nDivemaster SDI\nFacility: Summerville Fire-Rescue Inst: Jane Sample Member: #10001",
     {'agency': 'SDI', 'level': 'Divemaster SDI', 'number': '40001', 'facility': 'Summerville Fire-Rescue', 'instructor': 'Jane Sample Member: #10001', 'diver': 'Chad Lobo'}),
    ("SDI DIVEMASTER\nInst: Jane Sample\nMember: #10001\nFacility: Summerville Fire-Rescue\nChad Lobo\nMember: #40001\nDivemaster SDI",
     {'agency': 'SDI', 'level': 'Divemaster SDI', 'number': '40001', 'facility': 'Summerville Fire-Rescue', 'instructor': 'Jane Sample Member: #10001', 'diver': 'Chad Lobo'}),
    ("SDI\nCHAD LOBO\nMember #40001\nDivemaster SDI\nFacility: Summerville Fire-Rescue\nINSTRUCTOR: Jane Sample Member #10001",
     {'agency': 'SDI', 'level': 'Divemaster SDI', 'number': '40001', 'facility': 'Summerville Fire-Rescue', 'instructor': 'Jane Sample Member #10001', 'diver': 'Chad Lobo'}),
    # PADI cards (Chief 12/20/2026: number hard to find) – made-up numbers
    ("PADI\nADVANCED OPEN WATER DIVER\nDAVID HANLEY\nCert. Date Diver No. Instructor No.\n12 Aug 2019 0705AB1234 123456",
     {'agency': 'PADI', 'number': '0705AB1234', 'diver': 'David Hanley'}),
    ("PADI\nRescue Diver\nDavid Hanley\nDiver No.\nO705 AB 1234",
     {'agency': 'PADI', 'number': '0705AB1234'}),
    ("PADI\nOpen Water Diver\nDavid Hanley\nDiver N° 1811CD0042",
     {'agency': 'PADI', 'number': '1811CD0042'}),
    ("PADI eCard\nDavid Hanley\nOpen Water Diver\nPADI # 2203XY5678\nCertification Date 03/2022",
     {'agency': 'PADI', 'number': '2203XY5678'}),
    ("PADI\nEnriched Air Diver\nDavid Hanley\nInstructor No. 123456\nStore No. S-12345\nDiver No. 1811CD0042",
     {'agency': 'PADI', 'number': '1811CD0042'}),
    ("PROFESSIONAL ASSOCIATION OF DIVING INSTRUCTORS\nOpen Water Diver\nHANLEY, DAVID\nDiver No. Birth Date\n1811CDOO42 01 Jan 1980",
     {'agency': 'PADI', 'number': '1811CD0042', 'diver': 'David Hanley'}),
    # PADI app card page (Chief's screenshot 12/20/2026 – layout only; name/number/dates here are made up)
    ("1:04\nMail\nPADI\nPADI\nKEVIN C POOL\nedit photo\nCOMPLETION DATE\n14-June-2001\nBIRTHDATE\n02-March-1980\nPADI NO\n0123456789\nBuy Cert. Card\nAA\nlearning.padi.com",
     {'agency': 'PADI', 'number': '0123456789', 'date': '2001-06-14', 'diver': 'Kevin Pool'}),
    # same page with the labels read in a different order, birthdate first
    ("PADI\nKEVIN C POOL\nBIRTH DATE\n02-March-1980\nCOMPLETION DATE\n14-June-2001\nPADI NO\n0123456789",
     {'agency': 'PADI', 'number': '0123456789', 'date': '2001-06-14', 'diver': 'Kevin Pool'}),
]
LABELS = [
  ("HOG\nD3 SECOND STAGE\nMODEL: D3\nS/N: T24050394\nMADE IN TAIWAN", {'make': 'HOG', 'model': 'D3', 'serial': 'T24050394', 'cat': 'Regulator'}),
  ("ZEAGLE\nRanger LTD\nSIZE: XL\nSerial No. ZR-88213\nBUOYANCY COMPENSATOR", {'make': 'Zeagle', 'serial': 'ZR-88213', 'size': 'XL', 'cat': 'BCD / harness'}),
  ("OCEAN TECHNOLOGY SYSTEMS\nGUARDIAN FULL FACE MASK\nP/N 100-1234\nSN 22-0456", {'make': 'OTS', 'model': '100-1234', 'serial': '22-0456', 'cat': 'Full-face mask'}),
]
async def main():
    errors = []
    if not os.path.exists(IMG):
        from PIL import Image; Image.new('RGB', (1200, 800), (200, 210, 230)).save(IMG)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto('file://' + os.path.abspath('Index.html')); await pg.wait_for_timeout(600)
        try:
            for text, want in CARDS:
                got = await pg.evaluate('t=>scanCert(t)', text)
                for k, v in want.items():
                    if got.get(k) != v: errors.append(f'cert {k}: got {got.get(k)!r} want {v!r} in {text[:30]!r}')
            for text, want in LABELS:
                got = await pg.evaluate('t=>scanGear(t)', text)
                for k, v in want.items():
                    if got.get(k) != v: errors.append(f'gear {k}: got {got.get(k)!r} want {v!r} in {text[:30]!r}')
            assert (await pg.evaluate("scanCert('ERDI Public Safety Diver Level 2')")).get('level') != 'ERD 1 Diver Technician'
            # iPhone fix: the hidden file input stays in the page until the photo comes back
            async with pg.expect_file_chooser() as fc:
                await pg.evaluate("window.__pk = pickOne(); 0")
            assert await pg.evaluate("!!(window.__sfrPick && document.body.contains(window.__sfrPick))"), 'picker input must be in the page'
            await (await fc.value).set_files(IMG); await pg.wait_for_timeout(200)
            assert await pg.evaluate("window.__pk.then(f=>!!f && f.size>0)"), 'picked photo came back'
            assert await pg.evaluate("window.__sfrPick===null")
            # UI: scan a card in the practice copy, check, save – photo kept with the record
            await pg.evaluate("signedIn({name:'Chris Savage', unit:'Special Operations', shift:''})"); await pg.wait_for_timeout(300)
            await pg.evaluate("certSheet('')"); await pg.wait_for_timeout(200)
            async with pg.expect_file_chooser() as fc: await pg.click('#cScan')
            await (await fc.value).set_files(IMG); await pg.wait_for_timeout(1500)
            assert await pg.input_value('#cLvl') == 'ERD II Diver Technician'
            assert await pg.input_value('#cNum') == 'DEMO-12345' and await pg.input_value('#cDate') == '2025-06-10'
            assert await pg.evaluate("document.querySelector('#sheet [data-f=diver]').value") == 'Kevin Pool'
            assert 'Filled in' in await pg.inner_text('#cScanOut')
            await pg.screenshot(path=SHOTS + '/scan_cert.png', full_page=False)
            n0 = await pg.evaluate("S.quals.length")
            await pg.click('#cGo'); await pg.wait_for_timeout(1200)
            q = await pg.evaluate("S.quals[S.quals.length-1]")
            assert await pg.evaluate("S.quals.length") == n0 + 1 and q['number'] == 'DEMO-12345', q
            assert await pg.evaluate(f"photosOf('{q['id']}').length") == 1
            await pg.wait_for_timeout(500); await pg.screenshot(path=SHOTS + '/scan_saved.png', full_page=True)
            assert await pg.locator(f'[data-qph="{q["id"]}"] img').count() == 1
            # gear label
            await pg.evaluate("closeSheet()"); await pg.wait_for_timeout(300)
            await pg.evaluate("gearForm(null,'Kevin Pool')"); await pg.wait_for_timeout(200)
            async with pg.expect_file_chooser() as fc: await pg.click('#gScan')
            await (await fc.value).set_files(IMG); await pg.wait_for_timeout(1200)
            assert await pg.input_value('[data-g="serial"]') == 'DEMO-24050394' and await pg.input_value('[data-g="make"]') == 'HOG'
            assert await pg.input_value('[data-g="cat"]') == 'Regulator'
            await pg.screenshot(path=SHOTS + '/scan_gear.png')
        except AssertionError as e:
            import traceback; errors.append('assert line ' + str(traceback.extract_tb(e.__traceback__)[-1].lineno) + ' ' + str(e)[:300]); await pg.screenshot(path=SHOTS + '/scan_fail.png')
        await b.close()
    print('errors:', errors)
asyncio.run(main())
