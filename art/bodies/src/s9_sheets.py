"""Step 9. The three sheets, rendered by body.js itself."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shoot import *; from PIL import ImageDraw, ImageFont
import glob
FT = next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf', recursive=True) + glob.glob('/usr/share/fonts/**/*Sans*Regular*.ttf', recursive=True)), None); font = lambda s: ImageFont.truetype(FT, s) if FT else ImageFont.load_default(s)
LV = '{Chest:1,Triceps:.55,Shoulders:.35,Quads:.8,Glutes:.6,Lats:.9,Biceps:.2,Calves:.3}'
def label(im, cells, cw, y, col):
    d = ImageDraw.Draw(im)
    for i, t in enumerate(cells): f = font(30); d.text((i * cw + (cw - d.textlength(t, font=f)) / 2, y), t, fill=col, font=f)
def bodies(s, out, pal, lv, bg, fg):
    w, h = 800, 1720; ims = []
    for b in ('male', 'female'):
        for az in (0, 180): ims.append(s.shot(w, h, f"await b.setBody('{b}');b.setSize(1).setPalette('{pal}').setLevels({lv}).setPose(LungeBody.poses.relaxed(0)).setCamera({{az:{az},el:3,dist:7,fov:16.2,target:[0,.885,0]}})"))
    im = Image.new('RGB', (w * 4, h + 90), bg); im.paste(row(ims), (0, 90)); label(im, ['Male, front', 'Male, back', 'Female, front', 'Female, back'], w, 34, fg); im.save(ROOT + '/' + out)
def g(movement, t, main, helping='', **k): sp = json.dumps(dict(dict(movement=movement, load='barbell', grip='normal', bench='default', main=main, helping=[]), **k)); return f"(()=>{{const S={sp},J=solvePose(S,{t});b.setGear(gearShapes(S,J));return [J,LungeBody.hands(S)]}})()"
P = [('Relaxed', '[LungeBody.poses.relaxed(0)]', 25, 5, '{}', [0, .9, 0]), ('Bicep curl', g('curl', .8, ['Biceps']), 40, 8, '{Biceps:1,Forearms:.4}', [0, .9, 0]), ('Squat', g('squat', 1, ['Quads']), 48, 8, '{Quads:1,Glutes:.8,Hamstrings:.4,Core:.3}', [0, .8, 0]),
     ('Bench press', g('bench_press', .4, ['Chest'], grip='wide', bench='flat'), 42, 20, '{Chest:1,Triceps:.6,Shoulders:.4}', [0, .6, -.1]), ('Lat pulldown', g('pulldown', .45, ['Lats'], load='cable_bar', grip='wide'), 145, 10, "{Lats:1,'Upper back':.6,Biceps:.4}", [0, 1.05, .1]),
     ('Pointing at you', '[LungeBody.poses.point(0,1)]', 0, 4, '{}', [0, .9, 0]), ('Thumbs up', '[LungeBody.poses.thumbsUp(0,1)]', 0, 4, '{}', [0, .9, 0]), ('Flex', '[LungeBody.poses.flex(.45,1)]', 0, 4, '{Biceps:.7}', [0, .98, 0]), ('Wave', '[LungeBody.poses.wave(.25,1)]', 0, 4, '{}', [0, .9, 0])]
def poses(s):
    w, h = 560, 860; rows = []
    for b in ('male', 'female'):
        ims = []
        for name, p, az, el, lv, tg in P: ims.append(s.shot(w, h, f"await b.setBody('{b}');b.setSize(null).setGear(null).setPalette('app').setLevels({lv});b.setPose(...{p}).setCamera({{az:{az},el:{el},dist:7,fov:18.5,target:{json.dumps(tg)}}})"))
        im = Image.new('RGB', (w * len(P), h + 70), '#1c1c1e'); im.paste(row(ims), (0, 70)); label(im, [('Male: ' if b == 'male' else 'Female: ') + x[0].lower() for x in P], w, 26, '#e8e8ea'); rows.append(im)
    o = Image.new('RGB', (rows[0].width, rows[0].height * 2)); o.paste(rows[0], (0, 0)); o.paste(rows[1], (0, rows[0].height)); o.save(ROOT + '/sheet-poses.png')
if __name__ == '__main__':
    s = Shooter(); k = sys.argv[1:] or ['bodies', 'natural', 'poses']
    if 'bodies' in k: bodies(s, 'sheet-bodies.png', 'app', LV, '#1c1c1e', '#e8e8ea')
    if 'natural' in k: bodies(s, 'sheet-natural.png', 'natural', '{}', '#f3f1ee', '#333')
    if 'poses' in k: poses(s)
    print([l for l in s.log if 'stall' not in l]); s.close()
