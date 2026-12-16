#!/usr/bin/env python3
"""Inline src/ into a single dist/index.html (plus PWA extras for static hosting)."""
import json, pathlib, re
root = pathlib.Path(__file__).parent
src, dist = root / 'src', root / 'dist'
dist.mkdir(exist_ok=True)
html = (src / 'index.html').read_text()
css = (src / 'app.css').read_text()
# PP Pangram Sans Rounded is licensed per user: only link the files when they were added to src/fonts
import re as _re
for w in (500, 700, 800):
    if not (src / 'fonts' / f'pangram-{w}.woff2').exists():
        css = css.replace(f',url(fonts/pangram-{w}.woff2) format("woff2")', '')
js = '\n'.join(f'<script id="src-{f[:-3]}">\n' + (src / f).read_text() + '\n</script>' for f in ['board.js', 'game.js', 'vision.js', 'app.js'])
icons = ('<link rel="manifest" href="manifest.webmanifest">\n'
         '<link rel="apple-touch-icon" href="icons/icon-180.png">\n'
         '<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">')
html = html.replace('/*CSS*/', css).replace('<!--SCRIPTS-->', js).replace('<!--ICONS-->', icons)
(dist / 'index.html').write_text(html)
(dist / 'manifest.webmanifest').write_text(json.dumps({
    'name': 'Darts Pro', 'short_name': 'Darts Pro', 'start_url': './', 'scope': './', 'display': 'standalone',
    'orientation': 'portrait', 'background_color': '#141415', 'theme_color': '#141415', 'lang': 'hu',
    'icons': [{'src': 'icons/icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
              {'src': 'icons/icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}]}, indent=1))
(dist / 'sw.js').write_text("""const C='dartspro-v7';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','./index.html','./manifest.webmanifest','./icons/icon-192.png','./fonts/mplus-500-latin.woff2','./fonts/mplus-800-latin.woff2'])).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request)))});
""")
import shutil
(dist / 'fonts').mkdir(exist_ok=True)
for f in (src / 'fonts').glob('*.woff2'): shutil.copy(f, dist / 'fonts' / f.name)
# GitHub Pages copy (Settings > Pages > main /docs)
docs = root / 'docs'
if docs.exists(): shutil.rmtree(docs)
shutil.copytree(dist, docs)
(docs / '.nojekyll').write_text('')
print('built', len(html), 'bytes')
