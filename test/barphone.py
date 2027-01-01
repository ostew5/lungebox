"""The bar speed test on a real Android: the dev app films without touching the sound, and the files are whole. Needs a booted emulator with emulated cameras.
   python3 test/barphone.py OUTDIR"""
import pathlib, re, sys
src = (pathlib.Path(__file__).parent / 'phone.py').read_text(); exec(src[:src.index("adb('root'")].replace("PKG = 'app.servings'", "PKG = 'app.servings.dev'"))
adb('root', ok=False); time.sleep(3); adb('wait-for-device'); adb('install', '-r', '-g', 'dist/Lungebox-Dev.apk'); sh('settings put system screen_off_timeout 600000')
put('settings', dict(notice=1, setupDone=True, goals=dict(energy_kcal=2800, protein_g=150, carbs_g=330, fat_g=85), start='07:00', end='21:00'))
adb('logcat', '-c'); sh(f'pm revoke {PKG} android.permission.RECORD_AUDIO')
sh(f'am start -W -n {PKG}/app.servings.MainActivity', True); time.sleep(10); shot('b1-train'); alive('opens')
def record(name, secs=14):
    time.sleep(secs); shot(name); alive('records'); assert not re.search(PKG + r'(?!\w)', sh('dumpsys media.audio_flinger; dumpsys audio | grep -iE "focus|record"')), 'it touched the sound'; a, b, c, d = until(lambda: find('Hold to stop', 2330), 'Hold to stop'); x, y = (a + c) // 2, (b + d) // 2; sh(f'input swipe {x} {y} {x} {y} 1500'); until(lambda: find('It can still get things wrong', 2330) or find('What the camera counted', 2330) and not find('Reading the set', 2330), 'the reading', 90); shot(name + '-after'); alive('stops')
tap('Bar speed test'); shot('b2-setup'); tap('Start recording', low=2330); record('b3-front')
tap('Done', low=2330); tap('Back camera'); tap('Start recording', low=2330); record('b4-back')
tap('Done', low=2330); shot('b5-list')
tap('Start recording', low=2330); time.sleep(6); sh('input keyevent 3'); time.sleep(3); alive('left while recording')
home = f'/data/data/{PKG}/files/bar'; ids = sh(f'ls {home}', True).split(); print(sh(f'ls -l {home}/*')); assert len(ids) == 3, ids
for k, i in enumerate(ids):
    o = json.loads(sh(f'cat {home}/{i}/info.json', True)); f = o.pop('frames'); print(o, len(f), f[:4], f[-3:])
    size = lambda n: int(sh(f'stat -c %s {home}/{i}/{n} 2>/dev/null || echo 0').split()[0]); video = size('video.mp4'); assert size('motion.bin') > o['secs'] * 20 * 30, size('motion.bin')
    assert not o['cameraWrong'], o
    assert len(f) > o['secs'] * 8 and f == sorted(f) and f[-1] <= o['secs'] * 1000 + 300, (len(f), o['secs'])
    assert video > 20000, (video, o['secs'])
    subprocess.run(['adb', 'pull', f'{home}/{i}', str(out / f'rec{k}')], check=True, stdout=subprocess.DEVNULL)
    probe = subprocess.run(['ffprobe', '-v', 'error', '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames,duration', '-of', 'csv=p=0', str(out / f'rec{k}/video.mp4')], capture_output=True, text=True); print(probe.stdout, probe.stderr)
print('bar speed on a phone ok')
