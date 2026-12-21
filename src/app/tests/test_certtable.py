# Instructor-portal Certifications table → several certs in one scan (Chief 12/21/2026). Prints "errors: []" when clean.
# All names, numbers, dates and emails here are MADE UP – never put a real portal screenshot's data in this public repo.
import asyncio, os
from playwright.async_api import async_playwright
SHOTS = os.environ.get('SHOTS', '/tmp/sfrdive_shots'); os.makedirs(SHOTS, exist_ok=True)

TOP = "User ID\nName\nUsername\nDOB\nMember Number\nEmail\n700001\nDavid Charles\nHanley\ndhanley00\n1980-01-01\nsample@example.com\nShowing 1 to 1 of 1 entries\nProfile\nAddresses\nPhones\nAffiliations\nCertifications\nReports\nCertification Information\nNeed Help?\nLearn about A4 & Letter Diploma Formats\nUser Certs\nShow\n10\nentries\nSearch:\n"
WANT = [('4000001', 'ERD 1 Diver Technician', 'Pat Example', '2024-06-21', 'ERDI'),
        ('4000002', 'VIP Inspector', 'Sam Placeholder', '2025-03-11', ''),
        ('4000003', 'Rescue Diver', 'Lee Testperson', '2025-07-17', 'SDI')]
LAYOUTS = {
  'rows':    TOP + "Number Course Instructor Date\n" + "\n".join(f"{n} {c} {i} {d}" for n, c, i, d, _ in WANT),
  'cells':   TOP + "Number\nCourse\nInstructor\nDate\n" + "\n".join(f"{n}\n{c}\n{i}\n{d}" for n, c, i, d, _ in WANT),
  'columns': TOP + "Number\n" + "\n".join(w[0] for w in WANT) + "\nCourse\n" + "\n".join(w[1] for w in WANT) + "\nInstructor\n" + "\n".join(w[2] for w in WANT) + "\nDate\n" + "\n".join(w[3] for w in WANT),
}

async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto('file://' + os.path.abspath('Index.html')); await pg.wait_for_timeout(600)
        try:
            for name, text in LAYOUTS.items():
                rows = await pg.evaluate('t=>scanCertTable(t)', text)
                if len(rows) != 3: errors.append(f'{name}: {len(rows)} rows {rows}'); continue
                for r, (n, c, i, d, a) in zip(rows, WANT):
                    got = (r['number'], r['level'], r['instructor'], r['date'], r['agency'])
                    if got != (n, c, i, d, a): errors.append(f'{name}: got {got} want {(n, c, i, d, a)}')
                dv = await pg.evaluate('t=>scanCert(t).diver', text)
                if dv != 'David Hanley': errors.append(f'{name}: diver {dv}')
            # a single card is not a table
            one = await pg.evaluate('t=>scanCertTable(t)', "SDI\nChad Lobo\nMember: #40001\nDivemaster SDI\nDate: 2026-06-01")
            if one: errors.append(f'single card read as table: {one}')
            # UI: scan → review list → untick one → save two
            await pg.evaluate("signedIn({name:'Kevin Pool', unit:'', shift:''})")
            await pg.evaluate(f"DEMO_SCAN.cert = {LAYOUTS['rows']!r}") if await pg.evaluate("typeof DEMO_SCAN==='object'") else None
            before = await pg.evaluate("S.quals.filter(q=>q.kind==='CERT'&&q.diver==='David Hanley').length")
            await pg.evaluate("certTableSheet(scanCertTable(%r), 'David Hanley')" % LAYOUTS['rows']); await pg.wait_for_timeout(300)
            sh = await pg.inner_text('#sheet'); assert '3 certifications found' in sh.lower() and "isn't kept" in sh, sh[:200]
            await pg.screenshot(path=SHOTS + '/certtable.png', full_page=True)
            # VIP Inspector has no agency yet → saving asks for it
            await pg.click('#ctGo'); await pg.wait_for_timeout(200)
            assert 'Pick the agency' in await pg.inner_text('#toast'), 'agency needed'
            await pg.uncheck('[data-ctok="1"]'); await pg.wait_for_timeout(100)
            assert 'Save 2' in await pg.inner_text('#ctGo')
            await pg.click('#ctGo'); await pg.wait_for_timeout(500)
            after = await pg.evaluate("S.quals.filter(q=>q.kind==='CERT'&&q.diver==='David Hanley')")
            new = [q for q in after][before:] if False else [q for q in after if q.get('number') in ('4000001', '4000003')]
            assert len(new) == 2 and {q['agency'] for q in new} == {'ERDI', 'SDI'}, new
            assert all(q['instructor'] for q in new), new
            # scan again → both now marked already on file and unticked
            await pg.evaluate("certTableSheet(scanCertTable(%r), 'David Hanley')" % LAYOUTS['rows']); await pg.wait_for_timeout(300)
            sh = await pg.inner_text('#sheet'); assert sh.count('already on file') == 2, sh
            assert 'Save 1' in await pg.inner_text('#ctGo')
            await pg.evaluate("closeSheet()")
        except Exception as e:
            errors.append('FAIL: ' + repr(e)); await pg.screenshot(path=SHOTS + '/certtable_fail.png')
        await b.close()
    print('errors:', errors)
asyncio.run(main())
