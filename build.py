"""Builds both apps from one codebase.   python3 build.py [web] [android]
   core/ logic · ui/ screens · connectors/ what each platform adds · version.json one version for both"""
import hashlib, json, os, pathlib, shutil, struct, subprocess, sys, zipfile
root = pathlib.Path(__file__).resolve().parent; dist = root / 'dist'
VERSION = json.loads((root / 'version.json').read_text())
SCRIPTS = ['preact.js', 'connector.js', 'nutrition.js', 'providers.js', 'stats.js', 'weight.js', 'carry.js', 'body.js', 'exercises.js', 'strength.js', 'gear.js', 'workout.js', 'training.js', 'import.js', 'coach.js', 'xlsx.js', 'diary.js', 'gym.js', 'data.js',
           'ui-base.js', 'ui-food.js', 'ui-train.js', 'ui-gear.js', 'ui-body.js', 'ui-progress.js', 'ui-settings.js', 'app.js']  # load order
SHARED = SCRIPTS + ['app.css', 'figtree.woff2', 'figtree-LICENSE.txt']

def shared(out):
    shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
    for f in SHARED: shutil.copy(next(p for p in (root / 'core' / f, root / 'ui' / f) if p.exists()), out)
    p = out / 'connector.js'; p.write_text(p.read_text() + f"window.APP_VERSION = '{VERSION['name']}';\n")

def web():
    from PIL import Image, ImageDraw
    src, out = root / 'connectors/web', dist / 'web'
    shared(out)
    for f in ('index.html', 'web.css', 'manifest.webmanifest'): shutil.copy(src / f, out)
    (out / 'web.js').write_text((src / 'web.js').read_text().replace('__SCRIPTS__', json.dumps(SCRIPTS)))
    (out / '.nojekyll').write_text('')
    def icon(name, size, inset):
        """The logo: a fork whose tines rise like a chart. Same shape as connectors/android/res/drawable/ic_fg.xml, on a 108 grid."""
        S = 1024; im = Image.new('RGB', (S, S), '#0088FF'); d = ImageDraw.Draw(im); u = S / 108 * inset; o = S / 2 - 54 * u
        p = lambda x, y: (o + x * u, o + y * u)
        def line(x, y0, y1, w):
            r = w * u / 2
            for y in (y0, y1): cx, cy = p(x, y); d.ellipse((cx - r, cy - r, cx + r, cy + r), fill='white')
            d.rectangle((p(x, y0)[0] - r, p(x, y0)[1], p(x, y0)[0] + r, p(x, y1)[1]), fill='white')
        for x, top in ((39, 42), (49, 36.5), (59, 31), (69, 25.5)): line(x, top, 53, 5)
        curve = lambda a, b, c, e: [tuple((1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * e[k] for k in (0, 1)) for t in [n / 30 for n in range(31)]]
        d.polygon([p(*q) for q in [(36.5, 50), (71.5, 50)] + curve((71.5, 54), (71.5, 63), (62, 66), (57.5, 69)) + curve((50.5, 69), (46, 66), (36.5, 63), (36.5, 54))], fill='white')
        line(54, 66, 82, 7)
        im.resize((size, size), Image.LANCZOS).save(out / name)
    for n, s, i in (('icon-180.png', 180, 1.35), ('icon-192.png', 192, 1.35), ('icon-512.png', 512, 1.35), ('icon-maskable.png', 512, 1.1)): icon(n, s, i)
    files = ['./'] + sorted(f.name for f in out.iterdir() if f.suffix in ('.js', '.css', '.woff2', '.webmanifest', '.png'))
    sw, h = (src / 'sw.src.js').read_text(), hashlib.sha256()
    for f in sorted(out.iterdir()): h.update(f.read_bytes())
    h.update(sw.encode())
    (out / 'sw.js').write_text(sw.replace('__HASH__', h.hexdigest()[:12]).replace('__FILES__', json.dumps(files)))
    print('web', VERSION['name'], sum(f.stat().st_size for f in out.iterdir()) // 1024, 'KB')

def service_type(data):
    """Android 14 needs foregroundServiceType on the workout service, an attribute newer than the SDK Ubuntu packages. Android finds attributes by
    number, so the manifest is compiled with a stand-in (priority, used nowhere else) and its number is swapped for the real one."""
    b = bytearray(data); pool = struct.unpack_from('<I', b, 12)[0]; ids = 8 + pool
    kind, _, size = struct.unpack_from('<HHI', b, ids); assert kind == 0x0180, 'no attribute table'
    at = [i for i in range(ids + 8, ids + size, 4) if struct.unpack_from('<I', b, i)[0] == 0x0101001c]; assert len(at) == 1, at
    struct.pack_into('<I', b, at[0], 0x01010599); return bytes(b)

def android():
    """Needs Ubuntu packages aapt apksigner zipalign dalvik-exchange android-sdk-platform-23, and a JDK."""
    src, tmp, jar = root / 'connectors/android', dist / 'android', '/usr/lib/android-sdk/platforms/android-23/android.jar'
    key, apk = root / 'servings.keystore', dist / 'Forkcast.apk'
    if not key.exists(): sys.exit('servings.keystore is missing. Never make a new one: phones refuse an update signed with a different key.')
    shutil.rmtree(tmp, ignore_errors=True); shared(tmp / 'assets')
    for f in (src / 'fonts').iterdir(): shutil.copy(f, tmp / 'assets')
    (tmp / 'assets/index.html').write_text('''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'">
<title>Forkcast</title><link rel="stylesheet" href="app.css"></head><body><div id="app"></div>
''' + ''.join(f'<script src="{s}"></script>\n' for s in SCRIPTS) + '</body></html>\n')
    (tmp / 'classes').mkdir(); (tmp / 'gen').mkdir()
    man = tmp / 'AndroidManifest.xml'
    man.write_text((src / 'AndroidManifest.xml').read_text().replace('__CODE__', str(VERSION['code'])).replace('__NAME__', VERSION['name']))
    env = {k: v for k, v in os.environ.items() if k != 'JAVA_TOOL_OPTIONS'}
    run = lambda *a, cwd=root: subprocess.run([str(x) for x in a], check=True, cwd=cwd, env=env, stdout=subprocess.DEVNULL)
    pack = ['aapt', 'package', '-f', '-M', man, '-S', src / 'res', '-I', jar]
    run(*pack, '-m', '-J', tmp / 'gen')
    run('javac', '-nowarn', '-Xlint:-options', '-source', '8', '-target', '8', '-bootclasspath', jar, '-d', tmp / 'classes', *src.glob('src/app/servings/*.java'), tmp / 'gen/app/servings/R.java')
    run('dalvik-exchange', '--dex', '--min-sdk-version=26', f"--output={tmp / 'classes.dex'}", tmp / 'classes')
    run(*pack, '-A', tmp / 'assets', '-F', tmp / 'raw.apk')
    with zipfile.ZipFile(tmp / 'raw.apk') as old, zipfile.ZipFile(tmp / 'new.apk', 'w') as new:
        for f in old.infolist():
            out = zipfile.ZipInfo(f.filename, (2009, 1, 1, 0, 0, 0)); out.compress_type = f.compress_type
            new.writestr(out, service_type(old.read(f)) if f.filename == 'AndroidManifest.xml' else old.read(f))
        new.write(tmp / 'classes.dex', 'classes.dex', zipfile.ZIP_DEFLATED)
    run('zipalign', '-f', '-p', '4', tmp / 'new.apk', tmp / 'aligned.apk')
    run('apksigner', 'sign', '--ks', key, '--ks-pass', 'pass:servings', '--v4-signing-enabled', 'false', '--out', apk, tmp / 'aligned.apk')
    run('apksigner', 'verify', '--min-sdk-version', '26', apk)
    print('android', VERSION['name'], f"(code {VERSION['code']})", apk.stat().st_size // 1024, 'KB')

for t in sys.argv[1:] or ['web', 'android']: {'web': web, 'android': android}[t]()
