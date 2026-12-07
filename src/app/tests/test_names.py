# Phones saved before a roster spelling fix (Ethan -> Ethen) must not list the diver under Other agencies.
# Run from src/app after build.py.
import asyncio, os, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page()
        url='file://'+os.path.abspath('Index.html')
        await pg.goto(url); await pg.wait_for_timeout(600)
        # phone saved before the spelling fix: practice roster says Ethan, a board says Ethen, a guest says Ethan
        await pg.evaluate("""(()=>{ const d=demo.load(); d.divers=d.divers.map(n=>n==='Ethen Woods'?'Ethan Woods':n); d.cyls.forEach(c=>{ if(c.diver==='Ethen Woods') c.diver='Ethan Woods'; }); demo.save(d);
          localStorage.setItem('sfrdive_guests', JSON.stringify(['Ethan Woods','Joe Diver (BCSO)']));
          localStorage.setItem(PKT_KEY, JSON.stringify([{id:'P1',created:new Date().toISOString(),updated:new Date().toISOString(),items:[{id:'i1',kind:'dive',diver:'Ethan Woods',supervisor:'Ethen Woods'}]}])); })()""")
        await pg.reload(); await pg.wait_for_timeout(800)
        r=await pg.evaluate("({divers:S.divers, guests:guestList(), pkt:packets()[0].items[0], pony:S.cyls.filter(c=>/Woods/.test(c.diver)).map(c=>c.diver)})")
        print(json.dumps(r))
        assert 'Ethen Woods' in r['divers'] and 'Ethan Woods' not in r['divers']
        assert r['guests']==['Joe Diver (BCSO)'], r['guests']
        assert r['pkt']['diver']=='Ethen Woods'
        print('ok'); await b.close()
asyncio.run(main())
