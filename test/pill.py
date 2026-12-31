"""The Beta pill on a real Android window: it takes no room, so every page is laid out as in the release, and it stays clear of a phone's camera. Used by the phone job on GitHub.
   python3 test/pill.py OUTDIR   needs a booted emulator that allows adb root, dist/Lungebox.apk and dist/Lungebox-Beta.apk"""
import base64, html, io, json, pathlib, re, subprocess, sys, time
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); CUT = 'com.android.internal.display.cutout.emulation.'
def adb(*a): return subprocess.run(['adb', *a], capture_output=True).stdout.decode(errors='replace')
sh = lambda c: adb('shell', c)
def shot(n):
    b = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout; (out / f'{n}.png').write_bytes(b)
    from PIL import Image; j = io.BytesIO(); i = Image.open(io.BytesIO(b)).convert('RGB'); i.crop((0, 0, i.width, i.height // 3)).save(j, 'JPEG', quality=70); print(f'IMG {n} {base64.b64encode(j.getvalue()).decode()}', flush=True)
def words():
    """Every word on the screen and where it is."""
    sh('uiautomator dump /sdcard/u.xml'); x = html.unescape(sh('cat /sdcard/u.xml')); return {m[0]: tuple(map(int, m[1:])) for m in re.findall(r' text="([^"]+)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x)}
def opened(pkg, n):
    sh('am force-stop app.servings'); sh('am force-stop app.servings.beta'); sh(f'am start -W -n {pkg}/app.servings.MainActivity'); w = {}
    for _ in range(30):
        w = words()
        if 'Log food' in w or any('Log food' in k for k in w): break
        time.sleep(1)
    else: shot('pill-stuck'); raise SystemExit(f'{pkg} never opened: {list(w)[:20]}')
    time.sleep(2); w = words(); shot(n); return w
adb('root'); time.sleep(3); adb('wait-for-device'); print(adb('install', '-r', '-g', 'dist/Lungebox-Beta.apk'))
(out / 'put.json').write_text(json.dumps(dict(notice=1, setupDone=True, goals=dict(energy_kcal=2800)))); adb('push', str(out / 'put.json'), '/data/local/tmp/put.json')
for pkg in ('app.servings', 'app.servings.beta'):
    sh(f'pm clear {pkg}'); home = f'/data/data/{pkg}'; sh(f'mkdir -p {home}/files/data && cp /data/local/tmp/put.json {home}/files/data/settings.json && chown -R $(stat -c %U:%G {home}) {home}/files'); sh(f'restorecon -R {home}')
seen = {}
def cuts(want):
    # The emulated phone has a camera of its own, set the same way, so that goes off first
    for o in re.findall(r'\[x\] (com\.android\.internal\.(?:display\.cutout\.)?emulation\.\S+)', sh('cmd overlay list')): sh(f'cmd overlay disable --user 0 {o}')
    if want: print(sh(f'cmd overlay enable --user 0 {CUT}{want}'))
    time.sleep(6); print(want, re.findall(r'\[x\] (\S*emulation\S*)', sh('cmd overlay list')), flush=True)
try:
    for cut in ('own', None, 'hole', 'corner', 'tall'):
        if cut != 'own': cuts(cut)
        plain, beta = opened('app.servings', f'pill-{cut}-release'), opened('app.servings.beta', f'pill-{cut}-beta'); at = beta.pop('Beta', None)
        same = [k for k in plain if k in beta]; print(cut, 'pill', at, 'shared words', len(same), flush=True)
        assert at and 'Beta' not in plain and len(same) >= 6
        assert all(plain[k] == beta[k] for k in same), ('something moved', [(k, plain[k], beta[k]) for k in same if plain[k] != beta[k]])
        assert at[1] >= 0 and at[2] <= 1080
        seen[cut] = at
        if cut != 'tall': assert not any(a < at[2] and c > at[0] and b < at[3] and d > at[1] for k, (a, b, c, d) in beta.items()), 'it covers a word'
finally: cuts(None)
assert abs(seen[None][0] + seen[None][2] - 1080) < 60, ('in the middle when nothing is there', seen); assert seen['own'][0] > 540 and len(set(seen.values())) >= 3, ('it makes way for a camera', seen)
log = adb('logcat', '-d', '-s', 'AndroidRuntime:E'); assert 'app.servings.beta' not in log, log[-3000:]
print('pill ok')
