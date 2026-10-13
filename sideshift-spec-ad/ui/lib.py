"""HTML -> transparent PNG rasteriser for the SideShift "Pitch Changed Hands" UI layers.

Each job = (name, body_html, css, w, h, scale, notes, opts). The page is written to ui/html/<name>.html,
screenshotted by headless Chrome (transparent bg), cropped to w*scale x h*scale, then:
  * [data-hole]   elements are punched out of the alpha (rounded-rect, supersampled AA)
  * [data-anchor] elements are reported in MANIFEST.json (output-pixel coords)
  * opts['nearest'] = k  -> nearest-neighbour upscale by k after render (pixel-era UI)
"""
import json, os, re, subprocess, sys, concurrent.futures as cf
from PIL import Image, ImageDraw

UI = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(UI, 'html'); PNG = os.path.join(UI, 'png'); TMP = os.path.join(UI, '.tmp')
for d in (HTML, PNG, TMP): os.makedirs(d, exist_ok=True)
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

FONTS = """
@font-face{font-family:'Lausanne';src:url(../fonts/lausanne-400.otf);font-weight:400}
@font-face{font-family:'Lausanne';src:url(../fonts/lausanne-500.otf);font-weight:500}
@font-face{font-family:'Lausanne';src:url(../fonts/lausanne-600.otf);font-weight:600}
@font-face{font-family:'Lausanne';src:url(../fonts/lausanne-700.otf);font-weight:700}
@font-face{font-family:'Geist';src:url(../fonts/geist-var.woff2) format('woff2');font-weight:100 900}
@font-face{font-family:'Geist Mono';src:url(../fonts/geistmono-var.woff2) format('woff2');font-weight:100 900}
@font-face{font-family:'OswaldL';src:url(../fonts/oswald-v57-latin-700.ttf);font-weight:700}
"""
BASE = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:transparent}
body{position:relative;overflow:hidden;width:%dpx;height:%dpx}
"""
PROBE = """
<script>
function __probe(){
  const out={anchors:{},holes:[]};
  document.querySelectorAll('[data-anchor]').forEach(e=>{const r=e.getBoundingClientRect();
    out.anchors[e.dataset.anchor]={x:r.left,y:r.top,w:r.width,h:r.height};});
  document.querySelectorAll('[data-hole]').forEach(e=>{const r=e.getBoundingClientRect();
    const rad=parseFloat(getComputedStyle(e).borderTopLeftRadius)||0;
    out.holes.push({x:r.left,y:r.top,w:r.width,h:r.height,r:rad,circle:e.dataset.hole==='circle'});});
  let b=0;[...document.body.children].forEach(e=>{if(e.tagName!=='SCRIPT'&&e.tagName!=='PRE'){b=Math.max(b,e.getBoundingClientRect().bottom)}});out.bottom=b;
  const p=document.createElement('pre');p.id='__probe';p.style.display='none';p.textContent=JSON.stringify(out);document.body.appendChild(p);
}
document.fonts.ready.then(()=>setTimeout(__probe,50));
</script>
"""

MANIFEST = os.path.join(PNG, 'MANIFEST.json')

def page(name, body, css, w, h, extra_head=''):
    doc = f"""<!doctype html><html><head><meta charset="utf-8"><style>{FONTS}{BASE % (w, h)}{css}</style>{extra_head}</head>
<body>{body}{PROBE}</body></html>"""
    p = os.path.join(HTML, name + '.html')
    open(p, 'w').write(doc)
    return p

def chrome(args):
    return subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                           '--default-background-color=00000000', '--allow-file-access-from-files',
                           '--virtual-time-budget=4000', '--font-render-hinting=none'] + args,
                          capture_output=True, text=True, timeout=90)

def punch(im, holes, s):
    """Zero alpha inside each hole (rounded rect / circle), 4x supersampled for clean AA."""
    if not holes: return im
    k = 4
    W, H = im.size
    m = Image.new('L', (W * k, H * k), 0)
    d = ImageDraw.Draw(m)
    for hl in holes:
        x0, y0 = hl['x'] * s * k, hl['y'] * s * k
        x1, y1 = (hl['x'] + hl['w']) * s * k, (hl['y'] + hl['h']) * s * k
        if hl.get('circle'): d.ellipse([x0, y0, x1 - 1, y1 - 1], fill=255)
        else: d.rounded_rectangle([x0, y0, x1 - 1, y1 - 1], radius=hl['r'] * s * k, fill=255)
    m = m.resize((W, H), Image.LANCZOS)
    a = im.getchannel('A')
    from PIL import ImageChops
    a = ImageChops.multiply(a, Image.eval(m, lambda v: 255 - v))
    im.putalpha(a)
    return im, m

def render(job):
    name, body, css, w, h, s = job['name'], job['body'], job.get('css', ''), job['w'], job['h'], job.get('scale', 1)
    if job.get('autoh'): h = 1000
    p = page(name, body, css, w, h, job.get('head', ''))
    ww, wh = max(w, 520), max(h, 300)
    tmp = os.path.join(TMP, name + '.png')
    chrome([f'--force-device-scale-factor={s}', f'--window-size={ww},{wh}', f'--screenshot={tmp}', 'file://' + p])
    dom = chrome([f'--force-device-scale-factor={s}', f'--window-size={ww},{wh}', '--dump-dom', 'file://' + p]).stdout
    mm = re.search(r'<pre id="__probe"[^>]*>(.*?)</pre>', dom, re.S)
    probe = json.loads(mm.group(1).replace('&amp;', '&').replace('&quot;', '"').replace('&lt;', '<').replace('&gt;', '>')) if mm else {'anchors': {}, 'holes': []}
    if not mm: print('!! no probe for', name)
    if job.get('autoh'):
        import math; h = math.ceil(probe['bottom'] + job.get('pad', 0))
    im = Image.open(tmp).convert('RGBA').crop((0, 0, round(w * s), round(h * s)))
    k = job.get('nearest', 1)
    mask = None
    if probe['holes']:
        im, mask = punch(im, probe['holes'], s)
    if job.get('post'): im = job['post'](im)
    if job.get('trim') is not None:
        bb = im.getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox(); mg = round(job['trim'] * s)
        x0, y0 = max(0, bb[0] - mg), max(0, bb[1] - mg); x1, y1 = min(im.width, bb[2] + mg), min(im.height, bb[3] + mg)
        im = im.crop((x0, y0, x1, y1))
        for a in probe['anchors'].values(): a['x'] -= x0 / s; a['y'] -= y0 / s
    if k != 1:
        im = im.resize((im.width * k, im.height * k), Image.NEAREST)
        if mask is not None: mask = mask.resize(im.size, Image.NEAREST)
    out = os.path.join(PNG, name + '.png')
    im.save(out, optimize=False)
    if job.get('mask_name') and mask is not None:
        mk = Image.new('RGBA', im.size, (255, 255, 255, 0)); mk.putalpha(mask)
        mk.save(os.path.join(PNG, job['mask_name'] + '.png'))
    f = s * k
    anchors = {a: {kk: round(v * f, 1) for kk, v in r.items()} for a, r in probe['anchors'].items()}
    entry = {'w': im.width, 'h': im.height, 'notes': job.get('notes', ''), 'css_px': [w, h], 'scale': f}
    if anchors: entry['anchors'] = anchors
    if job.get('extra'): entry.update(job['extra'])
    res = {name + '.png': entry}
    if job.get('mask_name') and mask is not None:
        res[job['mask_name'] + '.png'] = {'w': im.width, 'h': im.height, 'scale': f,
            'notes': f'Matte for {name}.png: white where the hole is, transparent elsewhere (use as Alpha Matte).'}
    return res

def run(jobs, only=None):
    if only: jobs = [j for j in jobs if any(re.search(o, j['name']) for o in only)]
    man = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {}
    with cf.ThreadPoolExecutor(6) as ex:
        for res in ex.map(render, jobs):
            for k, v in res.items():
                man[k] = v; print(k, v['w'], 'x', v['h'], ('anchors:' + ','.join(v.get('anchors', {}))) if v.get('anchors') else '')
    man = dict(sorted(man.items()))
    json.dump(man, open(MANIFEST, 'w'), indent=1)

def add_manifest(name, entry):
    man = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {}
    man[name] = entry
    json.dump(dict(sorted(man.items())), open(MANIFEST, 'w'), indent=1)
