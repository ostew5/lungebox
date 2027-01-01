"""Runs the real app on an Android emulator: it opens, the rest timer lights a locked phone, a tap clears it, and widgets draw. Used by the phone job on GitHub.
   python3 test/phone.py OUTDIR   needs a booted emulator that allows adb root, and dist/Lungebox.apk"""
import base64, html, io, json, pathlib, re, subprocess, sys, time, zipfile
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); PKG = 'app.servings'; DATA = f'/data/data/{PKG}/files/data'
def adb(*a, ok=True):
    r = subprocess.run(['adb', *a], capture_output=True); s = r.stdout.decode(errors='replace')
    if ok and r.returncode: raise SystemExit(f"adb {' '.join(a)}\n{s}{r.stderr.decode(errors='replace')}")
    return s
sh = lambda c, ok=False: adb('shell', c, ok=ok)
def shot(n):
    b = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout; (out / f'{n}.png').write_bytes(b)
    try:  # small copies in the log too, so a failure can be seen without downloading anything
        from PIL import Image; j = io.BytesIO(); i = Image.open(io.BytesIO(b)).convert('RGB'); i.resize((360, i.height * 360 // i.width)).save(j, 'JPEG', quality=60); print(f'IMG {n} {base64.b64encode(j.getvalue()).decode()}', flush=True)
    except Exception as e: print('no copy of', n, e)
def alive(why):
    log = adb('logcat', '-d', '-s', 'AndroidRuntime:E')
    if PKG in log: print(log[-5000:]); shot('crash'); raise SystemExit(f'It crashed: {why}')
    print('ok', why, flush=True)
def until(f, why, secs=30):
    end = time.time() + secs
    while time.time() < end:
        x = f()
        if x: return x
        time.sleep(1)
    shot('stuck'); print(sh('dumpsys activity activities | grep -E "Resumed|mFocused" ')); raise SystemExit(f'Never happened: {why}')
def find(text, low=2140):
    sh('uiautomator dump /sdcard/u.xml'); x = html.unescape(sh('cat /sdcard/u.xml').replace('&quot;', ''))
    for m in re.finditer(r'(?:text|content-desc)="[^"]*' + re.escape(text) + r'[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x):
        a, b, c, d = map(int, m.groups())
        if d - b > 30 and c > a and b > 60 and d < low: return [a, b, c, d]  # a page lists what is scrolled out of sight too
def tap(text, secs=20, low=2140):
    a, b, c, d = until(lambda: find(text, low), f'"{text}" on screen', secs); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); time.sleep(1.5)
def put(name, o):
    p = out / 'put.json'; p.write_text(json.dumps(o)); adb('push', str(p), '/data/local/tmp/put.json'); sh(f'mkdir -p {DATA} && cp /data/local/tmp/put.json {DATA}/{name}.json && chown -R $(stat -c %U:%G /data/data/{PKG}) /data/data/{PKG}/files', True)
glowing = lambda: 'GlowActivity' in sh('dumpsys activity activities | grep -E "topResumedActivity|ResumedActivity"')

adb('root', ok=False); time.sleep(3); adb('wait-for-device'); adb('install', '-r', '-g', 'dist/Lungebox.apk'); sh('settings put system screen_off_timeout 600000'); sh('locksettings set-disabled false')
day, ms = sh('date +%Y-%m-%d').strip(), int(sh('date +%s')) * 1000
food = lambda n, k, p: dict(id=n, time='08:00', note='', photos=[], status='done', name=n, items=[dict(name=n, basis='1 serve', quantity=1, how_worked_out='', source='label', source_detail='', confidence='high', per_basis=dict(energy_kcal=k, protein_g=p, carbs_g=60, fat_g=15))])
put('settings', dict(notice=1, goals=dict(energy_kcal=2800, protein_g=150, carbs_g=330, fat_g=85), start='07:00', end='21:00', aim='gain'))
put(day, dict(date=day, meals=[food('Weet-Bix with Milk', 420, 24), food('Chicken Wrap', 1200, 60)]))
one = lambda **k: dict(dict(type='normal', kg=77.5, reps=8, secs=None, km=None, rpe=None), **k)
live = lambda ms, rest: put('active', dict(id='w', start=ms - 900000, title='Push', note='', routine=None, gym=None, last=ms, restUntil=ms + rest, blocks=[dict(id='b', ex='Bench Press (Barbell)', note='', rest=60, ss='', lo=6, hi=10, sets=[one(done=ms - 200000), one(done=ms), one(), one()])]))
live(ms, 60000); put('routines', dict(list=[dict(id='p', name='Push', blocks=[dict(id='b', ex='Bench Press (Barbell)', note='', rest=60, ss='', sets=[dict(type='normal', kg=77.5, reps=8)] * 3)])]))
adb('logcat', '-c')
sh(f'am start -W -n {PKG}/.MainActivity --es tab me', True); time.sleep(8); shot('1-me'); alive('opens')
until(lambda: 'Bench Press' in sh('dumpsys notification --noredact'), 'the workout notification'); alive('workout service runs')
sh('cmd statusbar expand-notifications'); time.sleep(2); shot('2-resting'); sh('cmd statusbar collapse')
sh('input keyevent 223'); until(glowing, 'the glow on a locked phone', 90); time.sleep(5); shot('3-glow'); alive('glows when the rest ends')
sh('input tap 300 600'); until(lambda: not glowing(), 'a tap to clear it'); time.sleep(3); shot('4-lock-screen'); alive('a tap clears it')
notes = sh('dumpsys notification --noredact'); assert 'Time for set 3' in notes, 'the banner text'; assert 'latch' in notes or str(0x7f) in notes, 'our sound'
sh('wm dismiss-keyguard'); time.sleep(1); sh(f'am force-stop {PKG}'); put('active', None) # no running clock, so the screen can be read
# widgets, added from Settings the way a person would
sh(f'am start -n {PKG}/.MainActivity --es tab me', True); time.sleep(8)
def settings_open():
    # A fresh start can take a few reads before the page lists anything. The face opens You, and
    # widgets are in a group there. The group is looked for first, as the face stays listed behind it.
    sh('uiautomator dump /sdcard/u.xml')
    if 'Add the Workout' in sh('cat /sdcard/u.xml'): return True  # listed even while scrolled out of sight
    gear = find('Units and widgets', 2400) or find('You and settings')
    if gear: sh(f'input tap {(gear[0] + gear[2]) // 2} {(gear[1] + gear[3]) // 2}'); time.sleep(2)
until(settings_open, 'the Settings page', 60)
for name in ("Today's food", 'Workout', 'Weight and creatine'):
    # Slow swipes, so a fling can't carry the button past; then back up in case it was above.
    for i in range(36):
        if find('Add the ' + name, 2300): break
        sh('input swipe 300 1500 300 900 1200' if i < 24 else 'input swipe 300 900 300 1500 1200'); time.sleep(1)
    tap('Add the ' + name, low=2300); shot('5-add'); tap('Add to home screen', low=2400); time.sleep(2)
sh('input keyevent 3'); time.sleep(3); shot('6-home'); sh('input swipe 900 1200 100 1200 200'); time.sleep(2); shot('7-home'); alive('widgets draw')
got = sh('dumpsys appwidget'); assert got.count(f'{PKG}/.Widgets$') >= 3 or got.count('Widgets$') >= 3, got[-1500:]
# the same widgets in the middle of a workout, and its button working with the app closed
sh(f'am force-stop {PKG}'); live(int(sh('date +%s')) * 1000, 90000); sh(f'am start -n {PKG}/.MainActivity --es tab me', True); time.sleep(8); sh('input keyevent 3'); time.sleep(2); shot('8-workout')
before = sh('dumpsys notification --noredact'); assert 'Set 3 of 4' in before
sh('input swipe 100 1200 900 1200 200'); time.sleep(3)
sh('input tap 250 1338'); time.sleep(3) # Did it. The countdown never sits still long enough for the screen to be read
shot('9-did-it'); assert 'Set 4 of 4' in sh('dumpsys notification --noredact'), 'the widget logs a set'; alive('widget logs a set')
# the wake-up alarm rings over the app, can be snoozed and ended, and the sleep recorder says it's on. Their settings are written as the app would have
sh(f'am force-stop {PKG}'); put('active', None)
def prefs(where, name, **k):
    row = lambda n, v: f'<boolean name="{n}" value="{str(v).lower()}" />' if isinstance(v, bool) else f'<long name="{n}" value="{v}" />' if v > 2 ** 31 else f'<int name="{n}" value="{v}" />'
    p = out / 'prefs.xml'; p.write_text("<?xml version='1.0' encoding='utf-8' standalone='yes' ?><map>" + ''.join(row(*x) for x in k.items()) + '</map>'); adb('push', str(p), '/data/local/tmp/prefs.xml')
    d = f'{where}/shared_prefs'; sh(f'mkdir -p {d} && cp /data/local/tmp/prefs.xml {d}/{name}.xml && chown -R $(stat -c %U:%G {where}) {d} && chmod 660 {d}/{name}.xml && restorecon -R {d}', True)
now = int(sh('date +%s')) * 1000; at = now + 3600000; prefs(f'/data/user_de/0/{PKG}', 'alarm', at=at, next=at, window=0, quiet=True, vibrate=True, snooze=9); prefs(f'/data/data/{PKG}', 'sleeprecorder', start=now, **{'from': 90})
put('settings', dict(notice=1, goals=dict(energy_kcal=2800, protein_g=150, carbs_g=330, fat_g=85), start='07:00', end='21:00', aim='gain', recRead=now)) # a night the app has read, so it leaves this one alone
sh(f'am start -n {PKG}/.MainActivity --es tab me', True); time.sleep(8); said = lambda w: w in sh('dumpsys notification --noredact'); ringing = lambda: 'AlarmActivity' in sh('dumpsys activity activities | grep -E "topResumedActivity|ResumedActivity"')
sh(f'am startservice -n {PKG}/.SleepRecorder', True); until(lambda: said('Recording sleep since'), 'sleep recording saying it is on'); alive('records sleep')
ring = f"am broadcast -a fire -n '{PKG}/.Alarm$Receiver'"; sh(ring); until(ringing, 'the alarm'); time.sleep(2); shot('9-alarm'); assert said('Good morning'), 'the alarm has a notification'; alive('the alarm rings')
tap('Snooze 9 min', low=2400); until(lambda: not ringing() and not said('Good morning'), 'snoozing'); assert 'Alarm$Receiver' in sh('dumpsys alarm') or '*walarm*:fire' in sh('dumpsys alarm'), 'it rings again later'
sh(ring); until(ringing, 'the alarm after a snooze'); tap("I'm awake", low=2400); until(lambda: not said('Recording sleep since') and not said('Good morning'), 'getting up ending both'); alive('the alarm snoozes, and ends the night'); sh(f'am force-stop {PKG}'); sh(f'rm -f /data/data/{PKG}/files/night*')
# the icon: picked in the app, it changes once the app is out of sight, there is only ever one, and it opens the app
ways = lambda: re.findall(rf'{PKG}/[\w.]+', sh(f'cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER {PKG}'))
way = lambda n: [f'{PKG}/{PKG}.{n}']; full = lambda: [w.replace('/.', f'/{PKG}.') for w in ways()]
assert full() == way('MainActivity'), ways(); sh(f'am force-stop {PKG}'); put('active', None) # it doesn't change during a workout
put('settings', dict(notice=1, goals=dict(energy_kcal=2800, protein_g=150, carbs_g=330, fat_g=85), start='07:00', end='21:00', aim='gain', look='lava', icon='look')); sh(f'am start -n {PKG}/.MainActivity --es tab me', True); time.sleep(8)
until(lambda: find('App icon', 2300) or (tap('You and settings') if find('You and settings') else None), 'the icon in You', 60); tap('App icon', low=2300); time.sleep(2); shot('9-icon'); assert full() == way('MainActivity'), 'it waits until the app is out of sight'
was = sh(f'pidof {PKG}').strip(); sh('input keyevent 3'); until(lambda: full() == way('Icon_lava_3'), 'the lava icon', 20); time.sleep(3); assert sh(f'pidof {PKG}').strip() == was, 'the app is left running'
sh('input swipe 540 1900 540 500 300'); time.sleep(3); shot('9-icons'); sh('input keyevent 3')
sh(f'am start -n {PKG}/.Icon_lava_3', True); time.sleep(4); assert PKG in sh('dumpsys activity activities | grep -E "ResumedActivity"'); alive('changes its icon'); sh(f'am force-stop {PKG}')
# times follow the phone's 12 or 24-hour setting, and Android's own picker opens to match and is saved
def food_open():
    if find('First food', 2300): return True
    at = find('Goals, eating day', 2300) or (None if find('Daily goals', 2300) else find('You and settings'))
    if at: sh(f'input tap {(at[0] + at[2]) // 2} {(at[1] + at[3]) // 2}'); time.sleep(2)
    else: sh('input swipe 300 1700 300 1000 900'); time.sleep(1)
def chosen(): return json.loads(sh(f'cat {DATA}/settings.json'))
for how, shown, other in (('24', '21:00', '9:00 pm'), ('12', '9:00 pm', '21:00')):
    sh(f'am force-stop {PKG}'); sh(f'settings put system time_12_24 {how}'); sh(f'am start -n {PKG}/.Icon_lava_3 --es tab me', True); time.sleep(8)
    until(food_open, 'the eating day in Settings', 90); sh('input swipe 300 1500 300 1100 900'); time.sleep(1); shot(f'9-time{how}'); assert find(shown, 2300) and not find(other, 2300), f'the phone is set to {how}-hour'
    tap(shown, low=2300); time.sleep(1); shot(f'9-pick{how}'); sh('uiautomator dump /sdcard/u.xml'); x = sh('cat /sdcard/u.xml'); assert 'android:id/hours' in x and ('android:id/am_label' in x) == (how == '12'), f'a {how}-hour picker'
    tap('OK', low=2400); time.sleep(1); assert chosen()['end'] == '21:00'; alive(f'{how}-hour time')
# Delete everything, from Settings, in the middle of a workout: nothing of the person's is left in the app's folders, and it opens on the first screen, now and after a restart
HOME = f'/data/data/{PKG}'; SAFE = f'/data/user_de/0/{PKG}'
sh(f'am force-stop {PKG}'); put('active', None); put('profile', dict(age=24, height=178, sex='m'))
PIC = '00000000-0000-4000-8000-000000000001'; meal = food('Weet-Bix with Milk', 420, 24); meal['photos'] = [PIC]; put(day, dict(date=day, meals=[meal, food('Chicken Wrap', 1200, 60)]))
pic = (pathlib.Path(__file__).parent / 'a.jpg').read_bytes(); adb('push', str(pathlib.Path(__file__).parent / 'a.jpg'), '/data/local/tmp/pic.jpg')
sh(f'mkdir -p {HOME}/files/photos {HOME}/cache/small && cp /data/local/tmp/pic.jpg {HOME}/files/photos/{PIC}.jpg && echo SEEDED > {HOME}/files/photos/old.jpg && echo SEEDED > {HOME}/files/night.bin && echo SEEDED > {HOME}/cache/small/old.jpg && echo "<map><string name=\\"anthropic:data\\">SEEDED</string></map>" > {HOME}/shared_prefs/vault.xml'
   f' && chown -R $(stat -c %U:%G {HOME}) {HOME}/files {HOME}/cache {HOME}/shared_prefs', True)
traces = lambda: sh(f'grep -rlE "SEEDED|Weet-Bix|Chicken Wrap|Bench Press|energy_kcal.:2800" {HOME}/files {HOME}/cache {HOME}/shared_prefs {HOME}/app_webview {SAFE} 2>/dev/null').split()
assert len(traces()) >= 6, ('there is something to delete', traces())
sh(f'am start -n {PKG}/.Icon_lava_3 --es tab me', True); time.sleep(8); was = sh(f'pidof {PKG}').strip()
def data_open():
    if find('Delete everything', 2400): return True
    at = find('Your data', 2300) or find('You and settings')
    if at: sh(f'input tap {(at[0] + at[2]) // 2} {(at[1] + at[3]) // 2}'); time.sleep(2)
    if not find('Delete everything', 2400): sh('input swipe 300 1700 300 1000 900'); time.sleep(1)
until(data_open, 'Delete everything in Settings', 90)
# first a backup, through the phone's own file screen: every entry and the photo, in one file that opens
if not find('Back up everything', 2400): sh('input swipe 300 1000 300 1500 900'); time.sleep(1)
tap('Back up everything', low=2400); until(lambda: 'documentsui' in sh('dumpsys activity activities | grep -E "ResumedActivity"'), "the phone's save screen"); time.sleep(3); shot('9-save')
tap('SAVE', low=2500); saved = until(lambda: [f for f in sh('ls /sdcard/Download').split('\n') if f.startswith('Lungebox backup')], 'the backup in Downloads'); time.sleep(3)
adb('pull', f'/sdcard/Download/{saved[0].strip()}', str(out / 'backup.zip')); z = zipfile.ZipFile(out / 'backup.zip'); assert z.testzip() is None and z.namelist() == ['data.json', f'photos/{PIC}.jpg'], z.namelist()
assert z.read(f'photos/{PIC}.jpg') == pic and 'SEEDED' not in z.read('data.json').decode() and json.loads(z.read('data.json'))['days'][0]['meals']; alive('backs up everything')
until(data_open, 'Delete everything in Settings', 90); tap('Delete everything', low=2400); shot('10-wipe')
a, b, c, d = until(lambda: find('Hold for two seconds', 2400), 'the button to hold'); x, y = (a + c) // 2, b - 90
sh(f'input tap {x} {y}'); time.sleep(3); assert traces(), 'a tap is not enough'; assert sh(f'pidof {PKG}').strip() == was
sh(f'input swipe {x} {y} {x} {y} 3000')
until(lambda: (sh(f'pidof {PKG}').strip() or was) != was, 'the app starting again', 30); until(lambda: find('I have a backup', 2400), 'the first screen', 60); shot('11-first-screen'); alive('deletes everything and starts again')
assert not traces(), traces(); assert 'Bench Press' not in sh('dumpsys notification --noredact')
assert full() == way('MainActivity'), 'the icon it came with is back'
sh(f'am force-stop {PKG}'); sh(f'am start -n {PKG}/.MainActivity', True); until(lambda: find('I have a backup', 2400), 'the first screen after a restart', 60); assert not traces(), traces(); alive('still empty after a restart')
# and the backup brings it all back, photo included
tap('I understand', low=2400) # always first after a wipe, and it can take a few reads to be listed
tap('I have a backup', low=2400); until(lambda: 'documentsui' in sh('dumpsys activity activities | grep -E "ResumedActivity"'), "the phone's open screen"); time.sleep(3); shot('12-open')
def named_file():  # the name under the picture: the button to preview it says the name too
    sh('uiautomator dump /sdcard/u.xml'); m = re.search(r'text="Lungebox backup[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', sh('cat /sdcard/u.xml')); return m and [int(v) for v in m.groups()]
a, b, c, d = until(named_file, 'the backup in the list'); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); there = f'{HOME}/files/photos/{PIC}.jpg'; until(lambda: PIC in sh(f'ls {HOME}/files/photos'), 'the photo coming back'); time.sleep(3); shot('13-back'); alive('brings a backup in')
adb('pull', there, str(out / 'back.jpg')); assert (out / 'back.jpg').read_bytes() == pic; assert 'Weet-Bix' in sh(f'cat {DATA}/{day}.json') and '178' in sh(f'cat {DATA}/profile.json')
print('phone ok')
