"""Contact sheet of every movement in the app's core/moves.js with the gear it normally comes with. usage: s10_moves.py male|female [t] [names,..] [out] [cell]"""
import sys, os, json, subprocess; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shoot import *; from PIL import ImageDraw, ImageFont
APP = '/home/claude/forkcast/core/'
specs = json.loads(subprocess.run(['node', '-e', f"""const m=require('{APP}moves.js'),e=require('{APP}exercises.js');const o={{}};const L=e.LIBRARY.map(x=>({{name:x.name||x.n,muscle:x.muscle,equipment:x.equip,others:x.more||[]}}));
for(const x of L){{const s=m.matchSpec(x);if(s&&!o[s.movement])o[s.movement]=s}}for(const k in m.MOVES)if(!o[k])o[k]=m.cleanSpec({{movement:k,load:'none'}});const r={{}};for(const k in m.MOVES)r[k]=o[k];console.log(JSON.stringify(r))"""], capture_output=True, text=True, check=True).stdout)
def main(body, ts=(0, 1), names=None, out=None, w=300):
    s = Shooter(); s.pg.close(); s.pg = s.b.new_page(); s.pg.on('pageerror', lambda e: s.log.append(str(e))); s.pg.goto('file://' + ROOT + '/src/blank.html')
    for f in ('strength.js', 'moves.js'): s.pg.add_script_tag(path=APP + f)
    s.pg.add_script_tag(path=os.environ.get('BODYJS', ROOT + '/body.js')); s.pg.evaluate("async()=>{window.c=document.createElement('canvas');c.width=c.height=64;window.b=await LungeBody.create(c,{preserve:true,both:false,body:'%s'})}" % body)
    names = names or list(specs); cols = min(12, len(names) * len(ts)); h = int(w * 1.15); R = -(-len(names) * len(ts) // cols); im = Image.new('RGB', (cols * w, R * h), '#1c1c1e'); d = ImageDraw.Draw(im); i = 0; f = ImageFont.load_default(max(11, w // 22))
    for n in names:
        for t in ts:
            sp = json.dumps(specs[n])
            a = s.shot(w, h, f"""const S={sp},t={t},J=solvePose(S,t),v=MOVES[S.movement].view,lv={{}};S.main.forEach(m=>lv[m]=1);S.helping.forEach(m=>lv[m]=.45);let lo=[9,9,9],hi=[-9,-9,-9];for(const T of [0,1]){{const q=solvePose(S,T);for(const p of [q.p,q.head,...q.side.flatMap(s=>[s.hand,s.elbow,s.knee,s.foot])])p.forEach((x,i)=>{{lo[i]=Math.min(lo[i],x);hi[i]=Math.max(hi[i],x)}})}}
              const g=gearShapes(S,J);b.setPalette('app').setLevels(lv).setPose(J,LungeBody.hands(S)).setGear(g).setCamera({{az:v[0],el:v[1],target:lo.map((x,i)=>(x+hi[i])/2),dist:7,fov:Math.max(13,2*Math.atan((Math.hypot(...hi.map((x,i)=>x-lo[i]))/2+.12)/7)*57.3)}})""", 2 if w < 500 else 1)
            im.paste(a, (i % cols * w, i // cols * h)); d.text((i % cols * w + 5, i // cols * h + 4), n.replace('_', ' '), fill='#ddd', font=f); i += 1
    im.save(out or f'{ROOT}/tmp/moves-{body}.png'); print([l for l in s.log if 'stall' not in l]); s.close()
if __name__ == '__main__':
    a = sys.argv[1:] + [''] * 5; main(a[0] or 'male', [float(x) for x in a[1].split(',')] if a[1] else (0, 1), a[2].split(',') if a[2] else None, a[3] or None, int(a[4] or 300))
