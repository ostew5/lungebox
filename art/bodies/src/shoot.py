"""Renders body.js in Chromium through the real WebGL shader. Used by the sheets and for checking."""
import base64, io, os, json; from PIL import Image; from playwright.sync_api import sync_playwright
APP = '/home/claude/forkcast/core/'   # the app's own pose and gear code, read only
ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/..')
class Shooter:
    def __init__(s):
        s.p = sync_playwright().start(); s.b = s.p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files']); s.pg = s.b.new_page(); s.log = []
        s.pg.on('console', lambda m: s.log.append(m.text)); s.pg.on('pageerror', lambda e: s.log.append(str(e))); s.pg.goto('file://' + ROOT + '/src/blank.html'); [s.pg.add_script_tag(path=APP + f) for f in ('strength.js', 'moves.js')]; s.pg.add_script_tag(path=os.environ.get('BODYJS', ROOT + '/body.js'))
        s.pg.evaluate("async()=>{window.c=document.createElement('canvas');c.width=c.height=64;window.b=await LungeBody.create(c,{preserve:true})}")
    def shot(s, w, h, code, ss=2):
        """code: JavaScript that sets up b. Rendered ss times larger and reduced."""
        u = s.pg.evaluate("async([w,h,code])=>{c.width=w;c.height=h;await (new Function('b','return (async()=>{'+code+'})()'))(b);b.draw();return c.toDataURL('image/png')}", [w * ss, h * ss, code]); im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'); return im.resize((w, h), Image.LANCZOS) if ss > 1 else im
    def close(s): s.b.close(); s.p.stop()
def row(ims, bg=(28, 28, 30)):
    o = Image.new('RGB', (sum(i.width for i in ims), max(i.height for i in ims)), bg); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width
    return o
