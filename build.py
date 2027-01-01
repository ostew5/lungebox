"""Builds both apps from one codebase.   python3 build.py [web] [android] [dev] [beta]   BUILD_VERSION, such as 2.30.0-beta.2, names a dev or beta build
   core/ logic · ui/ screens · connectors/ what each platform adds · version.json one version for both"""
import hashlib, json, os, pathlib, re, shutil, struct, subprocess, sys, zipfile
root = pathlib.Path(__file__).resolve().parent; dist = root / 'dist'
VERSION = json.loads((root / 'version.json').read_text())
def commit():
    """The short code of the commit this is built from, with a + if files have been changed since."""
    git = lambda *a: subprocess.run(['git', *a], cwd=root, capture_output=True, text=True).stdout.strip()
    try: return git('rev-parse', '--short=7', 'HEAD') + ('+' if git('status', '--porcelain') else '')
    except OSError: return ''
SCRIPTS = ['preact.js', 'connector.js', 'common.js', 'foods.js', 'nutrition.js', 'providers.js', 'stats.js', 'weight.js', 'carry.js', 'body.js', 'exercises.js', 'strength.js', 'reps.js', 'gear.js', 'clips.js', 'clip-match.js', 'moves.js', 'checks.js', 'newmove.js', 'workout.js', 'training.js', 'import.js', 'coach.js', 'xlsx.js', 'diary.js', 'stages.js', 'stages-net.js', 'record.js', 'bar.js', 'sleep.js', 'sport.js', 'gym.js', 'logged.js', 'readout.js', 'report.js', 'ranks.js', 'history.js', 'place.js', 'next.js', 'glance.js', 'tips.js', 'data.js', 'backup.js', 'pick.js',
           'ui-base.js', 'ui-food.js', 'ui-pick.js', 'ui-sport.js', 'routine.js', 'looks.js', 'figure.js', 'ui-train.js', 'ui-gear.js', 'ui-move.js', 'body-art.js', 'ui-muscles.js', 'ui-report.js', 'ui-goals.js', 'ui-body.js', 'ui-sleep.js', 'ui-record.js', 'ui-bar.js', 'ui-count.js', 'ui-progress.js', 'ui-me.js', 'ui-history.js', 'ui-cheat.js', 'ui-home.js', 'ui-wide.js', 'ui-settings.js', 'app.js']  # load order
SHARED = SCRIPTS + ['person.js', 'app.css', 'figtree.woff2', 'figtree-LICENSE.txt']

def shared(out):
    shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
    for f in SHARED: shutil.copy(next(p for p in (root / 'core' / f, root / 'ui' / f) if p.exists()), out)
    shutil.copytree(root / 'motion', out / 'motion')   # imported movements and machines, each loaded when a figure needs it
    p = out / 'connector.js'; p.write_text(p.read_text() + f"window.APP_VERSION = '{VERSION['name']}'; window.APP_COMMIT = '{commit()}';\n")

def web():
    from PIL import Image
    src, out = root / 'connectors/web', dist / 'web'
    shared(out)
    for f in ('index.html', 'web.css', 'manifest.webmanifest', 'latch.mp3'): shutil.copy(src / f, out)
    (out / 'web.js').write_text((src / 'web.js').read_text().replace('__SCRIPTS__', json.dumps(SCRIPTS)))
    (out / '.nojekyll').write_text('')
    art = Image.open(src / 'icon.webp').convert('RGB')   # the loaded bar in Classic, made by art/icon
    for n, s, i in (('icon-180.png', 180, .92), ('icon-192.png', 192, .92), ('icon-512.png', 512, .92), ('icon-maskable.png', 512, .8)):   # i leaves room for a cut to a circle
        im = Image.new('RGB', (s, s)); w = round(s * i); im.paste(art.resize((w, w), Image.LANCZOS), ((s - w) // 2, (s - w) // 2)); im.save(out / n)
    files = ['./'] + sorted(f.name for f in out.iterdir() if f.suffix in ('.js', '.css', '.woff2', '.webmanifest', '.png', '.mp3'))
    sw, h = (src / 'sw.src.js').read_text(), hashlib.sha256()
    files += sorted(f.relative_to(out).as_posix() for f in (out / 'motion').rglob('*.js'))
    for f in sorted(out.rglob('*')):
        if f.is_file(): h.update(f.read_bytes())
    h.update(sw.encode())
    (out / 'sw.js').write_text(sw.replace('__HASH__', h.hexdigest()[:12]).replace('__FILES__', json.dumps(files)))
    print('web', VERSION['name'], sum(f.stat().st_size for f in out.rglob('*') if f.is_file()) // 1024, 'KB')

def newer_attributes(data):
    """Android 14 needs foregroundServiceType on services, and an alarm that survives a restart needs directBootAware. Both are newer than the SDK Ubuntu packages. Android finds
    attributes by number, so the manifest is compiled with stand-ins (priority and multiprocess, used nowhere else) and their numbers are swapped for the real ones.
    Android also expects each element's attributes in order of number, so a stand-in must come after every ordinary attribute on its element."""
    b = bytearray(data); pool = struct.unpack_from('<I', b, 12)[0]; ids = 8 + pool
    kind, _, size = struct.unpack_from('<HHI', b, ids); assert kind == 0x0180, 'no attribute table'
    for stand_in, real in ((0x0101001c, 0x01010599), (0x01010013, 0x01010505)):
        at = [i for i in range(ids + 8, ids + size, 4) if struct.unpack_from('<I', b, i)[0] == stand_in]; assert len(at) == 1, (hex(stand_in), at)
        struct.pack_into('<I', b, at[0], real)
    return bytes(b)

def staged(stage):
    """The name and Android version code of a dev or beta build. The code grows with every number, so each build installs over the last."""
    name = os.environ.get('BUILD_VERSION') or f"{VERSION['name']}-{stage}.untagged"
    m = re.fullmatch(rf'(\d+)\.(\d+)\.(\d+)-{stage}\.(\d+|untagged)', name)
    if not m: sys.exit(f'BUILD_VERSION is {name}, which is no {stage} version. It looks like {VERSION["name"]}-{stage}.1')
    major, minor, patch, build = (int(x) if x.isdigit() else 0 for x in m.groups())
    if not (major <= 20 and minor < 100 and patch < 100 and build < 10000): sys.exit(f'{name} has a number too big for an Android version code.')
    return name, major * 100000000 + minor * 1000000 + patch * 10000 + build

DEFAULT_ICON = 'classic_3'   # what the app has until someone picks. Icons.java has it too
def icons(src, res, stage):
    """Every icon someone can have: each look and the rank's own metal, with a plate a side for each rank (art/icon draws them). A dev or beta build has its pill in all of them, purple or orange.
    Android can only switch between icons that are ways in to the app listed in the manifest, so each gets one. The one called MainActivity is the default, as home screens know the app by that
    name. NEVER rename or drop one of these: someone using it would have no icon left to open the app with."""
    art = src / 'icons' / ('pill' if stage else 'full'); out = []
    (res / 'mipmap-anydpi-v26').mkdir()
    for f in art.glob('*.webp'): shutil.copy(f, res / 'drawable-nodpi')
    shutil.copy(src / 'icons/full/mono_3.webp', res / 'drawable-nodpi/logo.webp')   # for the glow (GlowActivity.java)
    item = lambda name: f'<item android:drawable="@drawable/{name}"/>'
    if stage:
        tint = {'beta': 'E8590C', 'dev': '7B3FE4'}[stage]; word = json.loads((src / 'icon-words.json').read_text())[stage]   # Dev and Beta in Figtree, as shapes
        pill = lambda color, x, y, w, h: f'  <path android:fillColor="{color}" android:pathData="M{x + h / 2},{y}h{w - h}a{h / 2},{h / 2} 0 0 1 0,{h}h{h - w}a{h / 2},{h / 2} 0 0 1 0,-{h}z"/>\n'
        head = '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n'
        text = f'  <path android:fillColor="#FFFFFFFF" android:pathData="{word}"/>\n</vector>\n'
        (res / 'drawable/pill.xml').write_text(head + pill('#FF000000', 31.5, 61.5, 45, 22) + pill('#FF' + tint, 34, 64, 40, 17) + text)
        (res / 'drawable/pill_mono.xml').write_text(head + pill('#50FFFFFF', 34, 64, 40, 17) + text)
    def layers(name, over):
        """The art alone, or with the pill over it."""
        if not stage: return name
        (res / f'drawable/{name}_on.xml').write_text(f'<layer-list xmlns:android="http://schemas.android.com/apk/res/android">{item(name)}{item(over)}</layer-list>\n'); return f'{name}_on'
    for f in sorted(art.glob('bar_*.webp')):
        name = f.stem[4:]; default = name == DEFAULT_ICON; file = 'ic_launcher' if default else f'icon_{name}'
        (res / f'mipmap-anydpi-v26/{file}.xml').write_text(f'''<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/{'icon_paper' if name.startswith('pop_') else 'icon'}"/>
  <foreground android:drawable="@drawable/{layers(f.stem, 'pill')}"/>
  <monochrome android:drawable="@drawable/{layers('mono_' + name[-1], 'pill_mono')}"/>
</adaptive-icon>
''')
        out.append(f'''<activity-alias android:name=".{'MainActivity' if default else 'Icon_' + name}" android:targetActivity=".Home" android:exported="true" android:enabled="{str(default).lower()}" android:icon="@mipmap/{file}">
      <intent-filter>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
      </intent-filter>
    </activity-alias>''')
    return '\n    '.join(out)

def android(stage=None):
    """Needs Ubuntu packages aapt apksigner zipalign dalvik-exchange android-sdk-platform-23, and a JDK."""
    src, tmp, jar = root / 'connectors/android', dist / 'android', '/usr/lib/android-sdk/platforms/android-23/android.jar'
    # Three stages: dev (rough daily builds), beta (carried and used), release. Dev and beta are apps of their own (app.servings.dev, app.servings.beta) beside the real one, each with
    # its own data, signed with the beta key so neither can be taken for a release. Stage.java puts a pill saying which at the top of every screen, taking no room
    key, apk = (pathlib.Path(os.environ.get('BETA_KEY', root / 'beta.keystore')), dist / f'Lungebox-{stage.title()}.apk') if stage else (root / 'servings.keystore', dist / 'Lungebox.apk')
    if stage and not key.exists(): sys.exit('The beta key is missing. Set BETA_KEY to where it is kept: a new one means removing the dev and beta apps before the next can go on.')
    if not key.exists(): sys.exit('servings.keystore is missing. Never make a new one: phones refuse an update signed with a different key.')
    name, code = staged(stage) if stage else (VERSION['name'], VERSION['code']); shutil.rmtree(tmp, ignore_errors=True); shared(tmp / 'assets')
    if stage: p = tmp / 'assets/connector.js'; p.write_text(p.read_text() + f"window.APP_VERSION = '{name}';\n")
    res = shutil.copytree(src / 'res', tmp / 'res'); aliases = icons(src, res, stage)
    for f in (src / 'fonts').iterdir(): shutil.copy(f, tmp / 'assets')
    (tmp / 'assets/index.html').write_text('''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'none'">
<title>Lungebox</title><link rel="stylesheet" href="app.css"></head><body><div id="app"></div>
''' + ''.join(f'<script src="{s}"></script>\n' for s in SCRIPTS) + '</body></html>\n')
    (tmp / 'classes').mkdir(); (tmp / 'gen').mkdir()
    man = tmp / 'AndroidManifest.xml'
    man.write_text((src / 'AndroidManifest.xml').read_text().replace('__CODE__', str(code)).replace('__NAME__', name).replace('<!-- __ICONS__ -->', aliases))
    if stage: man.write_text(man.read_text().replace('<application android:label="Lungebox"', f'<application android:label="Lungebox {stage.title()}"'))
    env = {k: v for k, v in os.environ.items() if k != 'JAVA_TOOL_OPTIONS'}
    run = lambda *a, cwd=root: subprocess.run([str(x) for x in a], check=True, cwd=cwd, env=env, stdout=subprocess.DEVNULL)
    pack = ['aapt', 'package', '-f', '-M', man, '-S', res, '-I', jar]
    run(*pack, '-m', '-J', tmp / 'gen')
    run('javac', '-nowarn', '-Xlint:-options', '-source', '8', '-target', '8', '-bootclasspath', jar, '-d', tmp / 'classes', *src.glob('src/app/servings/*.java'), tmp / 'gen/app/servings/R.java')
    run('dalvik-exchange', '--dex', '--min-sdk-version=26', f"--output={tmp / 'classes.dex'}", tmp / 'classes')
    run(*pack, *(['--rename-manifest-package', f'app.servings.{stage}'] if stage else []), '-A', tmp / 'assets', '-F', tmp / 'raw.apk')
    with zipfile.ZipFile(tmp / 'raw.apk') as old, zipfile.ZipFile(tmp / 'new.apk', 'w') as new:
        for f in old.infolist():
            out = zipfile.ZipInfo(f.filename, (2009, 1, 1, 0, 0, 0)); out.compress_type = f.compress_type
            new.writestr(out, newer_attributes(old.read(f)) if f.filename == 'AndroidManifest.xml' else old.read(f))
        new.write(tmp / 'classes.dex', 'classes.dex', zipfile.ZIP_DEFLATED)
    run('zipalign', '-f', '-p', '4', tmp / 'new.apk', tmp / 'aligned.apk')
    run('apksigner', 'sign', '--ks', key, '--ks-pass', 'pass:servings', '--v4-signing-enabled', 'false', '--out', apk, tmp / 'aligned.apk')
    run('apksigner', 'verify', '--min-sdk-version', '26', apk)
    print(stage or 'android', name, apk.stat().st_size // 1024, 'KB')

for t in sys.argv[1:] or ['web', 'android']: {'web': web, 'android': android, 'dev': lambda: android('dev'), 'beta': lambda: android('beta')}[t]()
