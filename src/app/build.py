"""Builds the Dive Team app.
  Index.html             – Apps Script copy (paste into the Apps Script project as the HTML file "Index") and local preview
  github/index.html      – GitHub Pages copy (live, reads config.js for the Apps Script URL)
  github/sandbox/        – practice copy at its own address (never touches the Google Sheet)
Then: cp github/index.html ../../index.html && cp github/sandbox/* ../../sandbox/
"""
import os, time
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('github/sandbox', exist_ok=True)
rd = lambda f: open(f).read().strip()
t = open('Index.template.html').read()
t = (t.replace('/*__QRLIB__*/', open('qrcode.js').read())
      .replace('__PATCH_BCEMS__', rd('patch_bcems_b64.txt')).replace('__PATCH_BCSO__', rd('patch_bcso_b64.txt')).replace('__PATCH__', rd('patch_b64.txt')).replace('__FAVICON__', rd('favicon_b64.txt'))
      .replace('__SEED__', rd('seed.json')).replace('__GEAR__', rd('gear_seed.json')).replace('__DIVES__', rd('dives_seed.json')).replace('__SOG__', rd('sog.json')).replace('__DIVERS__', rd('divers.json')).replace('__CREW__', rd('crew.json')).replace('__LOCATIONS__', rd('locations_seed.json')))
assert '__' + 'SEED__' not in t and '__PATCH' + '__' not in t
open('Index.html', 'w').write(t.replace('__GH_HEAD__', ''))

BUILD = str(int(time.time()))
UPD = """<script>window.SFRDIVE_BUILD=\"%s\";
(function(){ // auto-update: if a newer version is on GitHub, load it (skips while a pop-up is open or a diver is in the water)
  function busy(){ return !!document.querySelector('#sheet.open')||(window.diversIn&&diversIn()); }
  function chk(){ try{ if(location.protocol!=='https:'||busy()) return; var u=location.pathname;
    fetch(u+'?nc='+Date.now(),{cache:'no-store'}).then(function(r){return r.text();}).then(function(t){ var m=t.match(/SFRDIVE_BUILD=\"(\\d+)\"/);
      if(m&&m[1]!==window.SFRDIVE_BUILD&&!busy()&&!sessionStorage.getItem('sfrdive_upd_'+m[1])){ sessionStorage.setItem('sfrdive_upd_'+m[1],'1'); var c=(location.search.match(/[?&]c=[^&]+/)||[''])[0].replace(/^[?&]/,'&'); location.replace(u+'?v='+m[1]+c); } }).catch(function(){}); }catch(e){} }
  window.addEventListener('load',chk); document.addEventListener('visibilitychange',function(){ if(!document.hidden) chk(); });
})();</script>
""" % BUILD
gh = t.replace('__GH_HEAD__', '<script src="config.js"></script>\n' + UPD)
gh = gh.replace('<link rel="apple-touch-icon" href="data:image/png;base64,', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="x-old-touch-icon" href="data:image/png;base64,', 1)
_sb = "const SANDBOX = /[?&]sandbox/i.test(location.search);"
_t = '<meta name="apple-mobile-web-app-title" content="Dive Team">'
assert gh.count(_sb) == 1 and gh.count(_t) == 1
sb = (gh.replace(_sb, "const SANDBOX = true; // sandbox/ build")
        .replace('<script src="config.js"></script>\n', '')
        .replace('href="manifest.webmanifest"', 'href="manifest.webmanifest?v=%s"' % BUILD)
        .replace('href="apple-touch-icon.png"', 'href="../apple-touch-icon.png"')
        .replace(_t, '<meta name="apple-mobile-web-app-title" content="Dive Sandbox">')
        .replace('<title>SFR Dive Team</title>', '<title>Dive Team Sandbox</title>'))
open('github/sandbox/index.html', 'w').write(sb)
open('github/sandbox/manifest.webmanifest', 'w').write("""{
  "id": "./",
  "name": "SFR Dive Team Sandbox (practice)",
  "short_name": "Dive Sandbox",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "background_color": "#eceef1",
  "theme_color": "#21409a",
  "icons": [
    {"src": "../icon-192.png", "sizes": "192x192", "type": "image/png"},
    {"src": "../icon-512.png", "sizes": "512x512", "type": "image/png"}
  ]
}
""")
# old ?sandbox=1 links forward to sandbox/
gh = gh.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>if(/[?&]sandbox/i.test(location.search)) location.replace(location.pathname.replace(/[^/]*$/,"")+"sandbox/");</script>', 1)
open('github/index.html', 'w').write(gh)
# Code.gs: the backend, with the cylinder rules copied from the page so both follow the same rules
import re
shared = '\n'.join(re.findall(r'/\*<SHARED>\*/\n(.*?)/\*</SHARED>\*/', open('Index.template.html').read(), re.S))
assert 'function applyEntry' in shared and 'function cleanCyl' in shared
open('Code.gs', 'w').write(open('Code.template.gs').read().replace('/*__SHARED__*/', shared).replace('/*__CREW__*/', rd('crew.json')))
print('built', BUILD, len(gh) // 1024, 'KB')
