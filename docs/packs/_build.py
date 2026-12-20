# Builds every pack page: _base.html + themes/NN-slug.css + packs.json -> NN-slug.html, plus index.html.
# ponytail: plain string replace, no template engine. Run: python docs/packs/_build.py
import json, html, pathlib
D = pathlib.Path(__file__).parent
base = (D / '_base.html').read_text(encoding='utf-8')
packs = json.loads((D / 'packs.json').read_text(encoding='utf-8'))
files = [f"{p['n']:02d}-{p['slug']}.html" for p in packs]

# Background menu (pack 18, Carl 18 Dec): copy each pack's background rules (.app / .fx and the keyframes they use)
# and scope them to #dash.bg-<name>, so the dashboard, its slide-out and the menu itself can wear any of them.
# ponytail: tiny brace scanner, fine for these hand-written theme files.
import re
BGS = [('aurora', 18), ('winter', 1), ('space', 3), ('nightsky', 10), ('doodles', 14), ('miami', 15)]
def blocks(css):
    out, i = [], 0
    while (j := css.find('{', i)) != -1:
        d, k = 1, j + 1
        while d: d += {'{': 1, '}': -1}.get(css[k], 0); k += 1
        out.append((re.sub(r'/\*.*?\*/', '', css[i:j], flags=re.S).strip(), css[j:k])); i = k
    return out
def bg_css():
    out = []
    for name, n in BGS:
        css = next((D / 'themes').glob(f'{n:02d}-*.css')).read_text(encoding='utf-8')
        S = f'#dash.bg-{name}'
        rules = [(s, b) for s, b in blocks(css) if s and all(re.fullmatch(r'\.(app|fx)(::(before|after))?', x.strip()) for x in s.split(','))]
        used = set(re.findall(r'animation[^;}]*', ''.join(b for _, b in rules)))
        kf = [(s, b) for s, b in blocks(css) if s.startswith('@keyframes') and any(re.search(r'\b' + re.escape(s.split()[1]) + r'\b', u) for u in used)]
        ren = lambda t: re.sub(r'\b(' + '|'.join(re.escape(s.split()[1]) for s, _ in kf) + r')\b', r'\1_' + name, t) if kf else t
        out.append(f'{S} .fx{{display:block;inset:0;animation:none;filter:none;opacity:1;background:none}}'
                   f'{S} .fx::before,{S} .fx::after{{content:none;animation:none;background:none;filter:none}}')
        for s, b in rules:
            sel = ','.join(f'{S},{S} .bgl,{S} .pnl' if x.strip() == '.app' else f'{S} {x.strip()}' for x in s.split(','))
            out.append(sel + ren(b))
        out += [ren(s) + b for s, b in kf]
    return '\n'.join(out)
bodies = []
BGCSS = bg_css() + '''
/* Winter is white: dark writing on every pack so it can be read (same as pack 1) */
#dash.bg-winter .dh,#dash.bg-winter .pnl{color:#123a52}
#dash.bg-winter .foot a,#dash.bg-winter .foot span{color:#3d5566}
#dash.bg-winter .foot{border-color:rgba(18,58,82,.15)}
#dash.bg-winter .biz-name,#dash.bg-winter .biz-tag{text-shadow:0 1px 2px rgba(0,40,60,.55)}
#dash.bg-winter .bgl button{color:#123a52}
#dash.bg-winter .bgl{border-color:rgba(18,58,82,.2)}
'''  # background menu on every pack (Carl, 18 Dec)
for i, p in enumerate(packs):
    t = D / 'themes' / f"{p['n']:02d}-{p['slug']}.css"
    theme = t.read_text(encoding='utf-8') if t.exists() else ''
    nav = ['<a href="index.html">← All packs</a>']
    if i: nav.append(f'<a href="{files[i-1]}">‹ Previous</a>')
    if i < len(packs) - 1: nav.append(f'<a href="{files[i+1]}">Next ›</a>')
    out = (base.replace('{{THEME}}', theme + '\n' + BGCSS).replace('{{BG}}', dict((n, k) for k, n in BGS)[p['n']]).replace('{{NUM}}', str(p['n']))
           .replace('{{NAME}}', html.escape(p['name'])).replace('{{FROM}}', html.escape(p['from']))
           .replace('{{WHY}}', html.escape(p['why'])).replace('{{NAV}}', ''.join(nav)))
    (D / files[i]).write_text(out, encoding='utf-8')
    bodies.append(out.replace(''.join(nav), ''))  # the one-file version has its own buttons, so no page links
rows = ''.join(f'<a class="pk" href="{f}"><b>{p["n"]}. {html.escape(p["name"])}</b><span>{html.escape(p["why"])}</span></a>' for p, f in zip(packs, files))
(D / 'index.html').write_text(f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>CallMagnet — style packs</title><style>
body{{margin:0;background:#0b0d10;color:#e9edf1;font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}}
main{{max-width:1000px;margin:auto;padding:30px 20px 60px}} h1{{margin:0 0 6px}} p{{color:#aab3bd}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;margin-top:20px}}
.pk{{display:block;padding:16px;border-radius:16px;background:#12161a;border:1px solid #20262c;color:inherit;text-decoration:none}}
.pk:hover{{border-color:#06D6A0}} .pk b{{display:block;color:#06D6A0;margin-bottom:4px}} .pk span{{color:#aab3bd;font-size:13px}}
</style></head><body><main><h1>CallMagnet — style packs</h1>
<p>Each pack shows the same three screens in one style: the app login, the dashboard tiles with the slide-out, and a light admin page. These are the ones you kept from the best 20 (they keep their original numbers). Mock-ups only: nothing signs in or sends.</p>
<div class="grid">{rows}</div></main></body></html>''', encoding='utf-8')
# ONE FILE WITH EVERYTHING (Carl, 18 Dec): all finished packs in a single HTML, a button per pack at the top; each pack
# runs in its own frame (srcdoc) so their styles and moving parts never mix. ponytail: no zip, no server, one file.
tabs = ''.join(f'<button data-i="{i}"{" class=on" if not i else ""}>{p["n"]}. {html.escape(p["name"])}</button>' for i, p in enumerate(packs))
# only the pack on screen is loaded: the others are emptied, so their moving backgrounds cannot slow the one you look at
frames = ''.join(f'<iframe title="{html.escape(p["name"])}"{"" if not i else " hidden"} data-doc="{html.escape(bodies[i], quote=True)}"></iframe>' for i, p in enumerate(packs))
done = ['Phone frames are real iPhone 17 size', 'No dark strip behind the ★ CallMagnet logo; tiles fade softly under it when you scroll',
        'No Socials tiles (Socials is reported by email only)', 'No "Messages sent" counter and no Reset counter button',
        'Renewal box: bright red writing and border, pulses red; in the real app it shows only in the last 3 days before renewal',
        'The X on every slide-out card: brightest red on white',
        'Client management buttons: green centre light, office-grey ring, press in and back up, words go red for 2 seconds',
        'Pack 1: white snowstorm, Arctic rock tiles, 3D polar bear walking round the edge',
        'Pack 3: bubble pop in random tile colours; slide-out waits 0.7s then springs in over 1s',
        'Pack 10: night sky with randomly twinkling stars; slide-out falls from the top like paper',
        'Pack 14: doodle grid with boats, cars, planes, rockets and a T-rex; tiles spin; same 0.7s wait and 1s spring',
        'Pack 15: Miami sunset island with birds; slide-out falls from the top like paper',
        'Pack 18: aurora with white lines drawn by an invisible pen',
        'Every pack: 3-line background menu under Sign out (Aurora, Winter, Space, Night Sky, Doodles, Miami); each pack starts on its own; the menu changes the background only, every pack keeps its own tiles',
        'No Missed call patterns on the dashboard (moves to reporting)',
        'No "Pull every customer back" under the business name',
        'Month sits centred at the bottom of every tile (ready for a weekly or monthly choice: weekly shows "This week")',
        'Pack 1: tile words brighter and bold, very thin white outline round every letter (works for any wording set in admin)',
        'Pack 15: tile words bold, lifted toward white with a glow in their own colour, easy to read on the glass',
        'Packs 3, 10, 14, 18: email and links at the bottom in brighter white',
        'Up to 20 tiles: packs 1, 3 and 14 scroll at a full 60 frames a second (pack 1 snow made lighter); pack 10 54-60; packs 15 and 18 not yet proven']
(D.parent / 'CallMagnet-Style-Packs-Final.html').write_text(f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>CallMagnet — finished style packs</title><style>
html,body{{margin:0;height:100%;background:#0b0d10;color:#e9edf1;font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}}
body{{display:flex;flex-direction:column}} header{{padding:16px 20px 10px;border-bottom:1px solid #20262c}}
h1{{margin:0 0 4px;font-size:22px}} details{{margin:6px 0 10px;color:#aab3bd;font-size:13px}} summary{{cursor:pointer;color:#06D6A0}}
ul{{margin:6px 0 0;padding-left:20px}} nav{{display:flex;flex-wrap:wrap;gap:8px}}
nav button{{padding:8px 14px;border-radius:999px;border:1px solid #2a3138;background:#12161a;color:#e9edf1;font:600 14px system-ui,sans-serif;cursor:pointer}}
nav button.on{{background:#06D6A0;border-color:#06D6A0;color:#06231a}} iframe{{flex:1;width:100%;border:0}}
</style></head><body><header><h1>CallMagnet — finished style packs</h1>
<details><summary>Everything that is finished (mock-ups only: nothing signs in or sends)</summary><ul>{''.join(f'<li>{html.escape(x)}</li>' for x in done)}</ul></details>
<nav>{tabs}</nav></header>{frames}
<script>const show=n=>{{document.querySelectorAll('nav button').forEach((x,i)=>x.classList.toggle('on',i==n));
document.querySelectorAll('iframe').forEach((f,i)=>{{f.hidden=i!=n; if(i==n)f.srcdoc=f.dataset.doc; else f.removeAttribute('srcdoc')}})}};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(b.dataset.i)); show(0)</script></body></html>''', encoding='utf-8')
print(f'built {len(packs)} packs + index.html + CallMagnet-Style-Packs-Final.html')
