"""Runs the real WorkoutService against a pretend phone whose clock, screen and notifications the test controls."""
import pathlib, re, shutil, subprocess, sys
R = pathlib.Path(__file__).resolve().parents[2]; T = pathlib.Path('/tmp/service'); shutil.rmtree(T, ignore_errors=True)
def w(cls, body, imports=''):
    pkg, name = cls.rsplit('.', 1); p = T / 'src' / pkg.replace('.', '/') / f'{name}.java'; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(f'package {pkg};\nimport java.util.*;\n{imports}\n{body}')
src = (R / 'connectors/android/src/app/servings/WorkoutService.java').read_text().replace('System.currentTimeMillis()', 'fake.Phone.now')
w('app.servings.WorkoutService', src.split('package app.servings;', 1)[1]); (T / 'src/app/servings/WorkoutService.java').write_text(src)
shutil.copy(R / 'connectors/android/src/app/servings/Phone.java', T / 'src/app/servings/Phone.java') # the real one. The pretend phone is fake.Phone
w('app.servings.R', 'public class R { static class drawable { static int ic_train = 1; } static class raw { static int latch = 2; } }')
w('app.servings.MainActivity', 'public class MainActivity extends android.content.Context { static MainActivity current; static volatile boolean inFront; int told; void logged() { told++; } }')
w('app.servings.Home', 'public class Home extends MainActivity {}')
w('app.servings.Widgets', 'class Widgets { static void refresh(android.content.Context c) {} }')
w('app.servings.GlowActivity', 'class GlowActivity { static GlowActivity showing; void finish() {} }')
w('android.net.Uri', 'public class Uri { public static Uri parse(String s) { return new Uri(); } }')
w('android.media.AudioAttributes', 'public class AudioAttributes { public static final int USAGE_NOTIFICATION = 5, CONTENT_TYPE_SONIFICATION = 4; public static class Builder { public Builder setUsage(int u) { return this; } public Builder setContentType(int t) { return this; } public AudioAttributes build() { return new AudioAttributes(); } } }')
w('fake.Phone', '''public class Phone {
  public static long now = 1_800_000_000_000L; public static boolean locked; public static app.servings.WorkoutService service; public static long held; public static boolean lit = true, glow;
  public static class Job { public Runnable r; public long at; } public static List<Job> jobs = new ArrayList<>(); public static List<String> log = new ArrayList<>(); public static Map<Integer, android.app.Notification> shown = new TreeMap<>();
  public static void pass(long ms) { long end = now + ms; while (true) { Job n = null; for (Job j : jobs) if (j.at <= end && (n == null || j.at < n.at)) n = j; if (n == null) break; jobs.remove(n); now = Math.max(now, n.at); n.r.run(); } now = end; }
}''')
w('android.content.SharedPreferences', '''public class SharedPreferences { Map<String, String> m = new HashMap<>(); public String getString(String k, String d) { return m.getOrDefault(k, d); } public Editor edit() { return new Editor(); }
  public class Editor { public Editor clear() { m.clear(); return this; } public Editor remove(String k) { m.remove(k); return this; } public Editor putString(String k, String v) { m.put(k, v); return this; } public boolean commit() { return true; } } }''')
w('android.content.Context', '''public class Context { public String getPackageName() { return "app.servings"; } public static final int MODE_PRIVATE = 0; public static final String NOTIFICATION_SERVICE = "n", POWER_SERVICE = "p", KEYGUARD_SERVICE = "k"; static SharedPreferences p = new SharedPreferences(); static android.app.NotificationManager nm = new android.app.NotificationManager();
  public SharedPreferences getSharedPreferences(String n, int m) { return p; } public Object getSystemService(String s) { return s.equals("n") ? nm : s.equals("p") ? new android.os.PowerManager() : new android.app.KeyguardManager(); }
  public void startService(Intent i) { if (Phone.service == null) { Phone.service = new app.servings.WorkoutService(); Phone.service.onCreate(); } Phone.service.onStartCommand(i, 0, 1); }
  public void stopService(Intent i) { if (Phone.service != null) { Phone.service.onDestroy(); Phone.service = null; Phone.shown.clear(); } }
  public static BroadcastReceiver rec; public void registerReceiver(BroadcastReceiver r, IntentFilter f) { rec = r; } public void unregisterReceiver(BroadcastReceiver r) { rec = null; } }''', 'import fake.Phone;')
w('android.content.BroadcastReceiver', 'public abstract class BroadcastReceiver { public abstract void onReceive(Context c, Intent i); }')
w('android.content.IntentFilter', 'public class IntentFilter { public IntentFilter(String s) {} public void addAction(String s) {} }')
w('android.content.Intent', '''public class Intent { public static final String ACTION_SCREEN_OFF = "off", ACTION_SCREEN_ON = "on", ACTION_USER_PRESENT = "here"; public static final int FLAG_ACTIVITY_NEW_TASK = 1, FLAG_ACTIVITY_SINGLE_TOP = 2, FLAG_ACTIVITY_CLEAR_TOP = 4; public Intent putExtra(String k, String v) { return this; } public String a; public String said; public Intent(String a) { this.a = a; } public Intent(Context c, Class<?> k) {} public Intent setAction(String s) { a = s; return this; } public String getAction() { return a; } public Intent putExtra(String k, boolean v) { return this; } public Intent addFlags(int f) { return this; } }''')
w('android.app.Service', 'public class Service extends android.content.Context { public static final int START_STICKY = 1, START_NOT_STICKY = 2; public void onCreate() {} public void onDestroy() {} public int onStartCommand(android.content.Intent i, int f, int id) { return 0; } public android.os.IBinder onBind(android.content.Intent i) { return null; } public void stopSelf() { stopService(null); } public void startForeground(int id, Notification n) { fake.Phone.shown.put(id, n); } }')
w('android.app.KeyguardManager', 'public class KeyguardManager { public boolean isKeyguardLocked() { return fake.Phone.locked; } }')
w('android.app.NotificationChannel', 'public class NotificationChannel { public NotificationChannel(String i, CharSequence n, int k) {} public void setShowBadge(boolean b) {} public void setLockscreenVisibility(int v) {} public void setVibrationPattern(long[] p) {} public void setSound(android.net.Uri u, android.media.AudioAttributes a) {} }')
w('android.app.NotificationManager', 'public class NotificationManager { public void createNotificationChannel(NotificationChannel c) {} public void deleteNotificationChannel(String s) {} public void cancel(int id) { fake.Phone.shown.remove(id); } public void notify(int id, Notification n) { fake.Phone.shown.put(id, n); if (id == 2) { fake.Phone.log.add(n.title); fake.Phone.glow = n.glow; } } }')
w('android.app.PendingIntent', 'public class PendingIntent { public static final int FLAG_UPDATE_CURRENT = 1; public android.content.Intent i; public static PendingIntent getActivity(android.content.Context c, int r, android.content.Intent i, int f) { return new PendingIntent(); } public static PendingIntent getService(android.content.Context c, int r, android.content.Intent i, int f) { PendingIntent p = new PendingIntent(); p.i = i; return p; } }')
w('android.app.RemoteInput', 'public class RemoteInput { public static android.os.Bundle getResultsFromIntent(android.content.Intent i) { android.os.Bundle b = new android.os.Bundle(); b.said = i.said; return b; } public static class Builder { public Builder(String s) {} public Builder setLabel(CharSequence s) { return this; } public RemoteInput build() { return new RemoteInput(); } } }')
B = lambda names: ' '.join(f'public Builder {n}({t} v) {{ {b} return this; }}' for n, t, b in names)
w('android.app.Notification', '''public class Notification { public static final int VISIBILITY_PUBLIC = 1; public static final String CATEGORY_REMINDER = "r"; public String title, text; public boolean glow; public int of, done; public List<String> acts = new ArrayList<>();
  public static class Action { String t; public static class Builder { Action a = new Action(); public Builder(Object icon, CharSequence t, PendingIntent p) { a.t = t.toString(); } public Builder addRemoteInput(RemoteInput r) { return this; } public Action build() { return a; } } }
  public static class Builder { Notification n = new Notification(); public Builder(android.content.Context c, String ch) {} public Builder addAction(Action a) { n.acts.add(a.t); return this; } public Builder setProgress(int m, int v, boolean x) { n.of = m; n.done = v; return this; } public Builder setFullScreenIntent(PendingIntent p, boolean h) { n.glow = true; return this; } public Notification build() { return n; } ''' + B([('setSmallIcon','int',''),('setColor','int',''),('setVisibility','int',''),('setContentIntent','PendingIntent',''),('setOngoing','boolean',''),('setOnlyAlertOnce','boolean',''),('setCategory','String',''),('setContentTitle','CharSequence','n.title = v.toString();'),('setContentText','CharSequence','n.text = v.toString();'),('setShowWhen','boolean',''),('setUsesChronometer','boolean',''),('setWhen','long',''),('addExtras','android.os.Bundle',''),('setAutoCancel','boolean','')]) + ' } }')
w('android.os.Bundle', 'public class Bundle { public String said; public void putBoolean(String k, boolean v) {} public CharSequence getCharSequence(String k) { return said; } }')
w('android.os.IBinder', 'public interface IBinder {}')
w('android.os.Handler', 'public class Handler { public boolean postDelayed(Runnable r, long d) { fake.Phone.Job j = new fake.Phone.Job(); j.r = r; j.at = fake.Phone.now + d; fake.Phone.jobs.add(j); return true; } public void removeCallbacks(Runnable r) { fake.Phone.jobs.removeIf(j -> j.r == r); } public void removeCallbacksAndMessages(Object o) { fake.Phone.jobs.clear(); } }')
w('android.os.PowerManager', 'public class PowerManager { public boolean isInteractive() { return fake.Phone.lit; } public static final int PARTIAL_WAKE_LOCK = 1; public WakeLock newWakeLock(int k, String t) { return new WakeLock(); } public class WakeLock { public void setReferenceCounted(boolean b) {} public void acquire(long ms) { fake.Phone.held = fake.Phone.now + ms; } public boolean isHeld() { return fake.Phone.held > fake.Phone.now; } public void release() { fake.Phone.held = 0; } } }')
w('org.json.JSONException', 'public class JSONException extends Exception { public JSONException(String s) { super(s); } }')
w('org.json.JSONArray', '''public class JSONArray { public List<Object> l = new ArrayList<>(); public JSONArray() {} public JSONArray(String s) throws JSONException { l = ((JSONArray) new Read(s).value()).l; } public JSONArray put(Object o) { l.add(o); return this; } public JSONObject optJSONObject(int i) { return i < l.size() ? (JSONObject) l.get(i) : null; } public String toString() { return l.toString(); }
  static class Read { String s; int i; Read(String s) { this.s = s; } char ch() { while (s.charAt(i) == ' ') i++; return s.charAt(i); }
    Object value() throws JSONException { char c = ch(); if (c == '{') { JSONObject o = new JSONObject(); i++; while (ch() != '}') { String k = (String) value(); ch(); i++; o.m.put(k, value()); if (ch() == ',') i++; } i++; return o; }
      if (c == '[') { JSONArray a = new JSONArray(); i++; while (ch() != ']') { a.l.add(value()); if (ch() == ',') i++; } i++; return a; }
      if (c == '"') { int e = s.indexOf('"', i + 1); String r = s.substring(i + 1, e); i = e + 1; return r; } int b = i; while (i < s.length() && ",]} ".indexOf(s.charAt(i)) < 0) i++; String t = s.substring(b, i); return t.equals("true") ? (Object) true : t.equals("false") ? (Object) false : (Object) Long.valueOf(t); } } }''')
w('org.json.JSONObject', '''public class JSONObject { Map<String, Object> m = new LinkedHashMap<>(); public JSONObject() {} public JSONObject(String s) throws JSONException { m = ((JSONObject) new JSONArray.Read(s).value()).m; } public JSONObject put(String k, Object v) throws JSONException { m.put(k, v); return this; }
  public String optString(String k) { return m.containsKey(k) ? String.valueOf(m.get(k)) : ""; } public boolean optBoolean(String k) { return Boolean.TRUE.equals(m.get(k)); } public long optLong(String k) { return m.get(k) instanceof Long ? (Long) m.get(k) : 0; } public int optInt(String k) { return (int) optLong(k); } public int optInt(String k, int d) { return m.containsKey(k) ? optInt(k) : d; } public JSONArray optJSONArray(String k) { return (JSONArray) m.get(k); }
  public String toString() { StringBuilder b = new StringBuilder("{"); for (String k : m.keySet()) b.append(b.length() > 1 ? "," : "").append('"' + k + '"' + ":").append(m.get(k) instanceof String ? '"' + (String) m.get(k) + '"' : m.get(k)); return b + "}"; } }''')
w('app.servings.Run', r'''import android.content.*; import android.app.*; import fake.Phone;
public class Run {
  static MainActivity app = new MainActivity();
  static String plan(long last, long rest, int sets, boolean nudge) { StringBuilder s = new StringBuilder(); for (int i = 1; i <= sets; i++) s.append(i > 1 ? "," : "").append("{\"exercise\":\"Bench\",\"set\":\"Set " + i + " of " + sets + "\",\"plan\":\"80 kg x 8\",\"ok\":true,\"reps\":true,\"rest\":120}"); return "{\"title\":\"Push\",\"start\":1,\"last\":" + last + ",\"restUntil\":" + rest + ",\"nudge\":" + nudge + ",\"minutes\":3,\"glow\":true,\"next\":[" + s + "]}"; }
  static void ev(String a) { Context.rec.onReceive(app, new Intent(a)); }
  static void tap(String a, String said) { Intent i = new Intent(a); i.said = said; app.startService(i); }
  static void off(long ms) { ev("off"); Phone.locked = true; Phone.pass(ms); ev("on"); Phone.pass(1000); Phone.locked = false; ev("here"); Phone.pass(1000); }
  static void is(Object a, Object b, String why) { if (!String.valueOf(a).equals(String.valueOf(b))) throw new AssertionError(why + ": got " + a + ", wanted " + b); }
  static void begin(boolean nudge) { WorkoutService.update(app, ""); Phone.log.clear(); Phone.jobs.clear(); MainActivity.inFront = false; WorkoutService.update(app, plan(Phone.now, 0, 4, nudge)); }
  static Notification n(int id) { return Phone.shown.get(id); }
  public static void main(String[] x) {
    // your case: phone off, do the set, pick it up again
    begin(true); is(n(1).title, "Bench", "ongoing"); is(n(1).text, "Set 1 of 4, 80 kg x 8", "next set"); is(n(1).acts, "[Did it, Different]", "buttons");
    off(45000); is(Phone.log, "[Did you do this set?]", "asked once on pick-up"); is(n(2).acts, "[Did it, Different, Not yet]", "reminder buttons");
    tap("log", null); is(n(2), null, "reminder clears once logged"); is(n(1).text, "Resting. Next: Set 2 of 4, 80 kg x 8", "moves on by itself, app closed");
    // picked up while resting: too early to ask. Rest ends on time with the screen off
    Phone.log.clear(); off(30000); is(Phone.log, "[]", "not during rest"); if (Phone.held < Phone.now) throw new AssertionError("nothing keeps the timer running"); ev("off"); Phone.pass(90000); is(Phone.log, "[Time for set 2]", "rest alert"); 
    // the glow: only offered at the end of a rest, and lighting the screen itself isn't mistaken for picking the phone up
    begin(true); tap("log", null); is(n(1).acts, "[Skip rest, Add 30 s, Did it]", "buttons while resting"); is(n(1).of, 120, "length of the rest"); ev("off"); Phone.locked = true; Phone.lit = false; Phone.log.clear(); Phone.pass(120000); is(Phone.log, "[Time for set 2]", "on time"); is(Phone.glow, true, "glows");
    ev("on"); Phone.pass(3000); ev("here"); Phone.pass(2000); is(Phone.log.size(), 1, "not asked before the set is done"); ev("off"); Phone.pass(40000); Phone.lit = true; Phone.locked = false; ev("on"); Phone.pass(1000); is(Phone.log, "[Time for set 2, Did you do this set?]", "asked after"); is(Phone.glow, false, "a reminder doesn't glow");
    begin(true); tap("log", null); Phone.pass(120000); is(Phone.log, "[Time for set 2]", "banner in use"); is(Phone.glow, false, "no glow while the phone is in use");
    // the rest, changed from the lock screen, and passed on to the app
    begin(true); WorkoutService.takeLogged(app); tap("log", null); Phone.log.clear(); Phone.pass(60000); is(n(1).done, 60, "the bar moves"); tap("more", null); Phone.pass(61000); is(Phone.log, "[]", "30 seconds longer"); Phone.pass(30000); is(Phone.log.get(0), "Time for set 2", "then over"); begin(true); tap("log", null); tap("skip", null); is(n(1).text, "Set 2 of 4, 80 kg x 8", "skipped"); if (!WorkoutService.takeLogged(app).contains("\"rest\":0")) throw new AssertionError("the app isn't told");
    // a glance shorter than a set
    begin(true); off(8000); is(Phone.log, "[]", "short glance"); 
    // scrolling: every 3 minutes, three times at most, then quiet
    begin(true); Phone.pass(179000); is(Phone.log, "[]", "not before 3 min"); Phone.pass(2000); is(Phone.log, "[3 minutes since your last set]", "after 3 min"); Phone.pass(3600000); is(Phone.log.size(), 3, "stops after three");
    // the clock restarts from the last set, and typed answers are kept exactly
    begin(true); Phone.pass(120000); tap("reply", "82.5 x 7"); is(Phone.log, "[]", "logged first"); String l = WorkoutService.takeLogged(app); if (!l.contains("82.5 x 7")) throw new AssertionError(l); is(WorkoutService.takeLogged(app), "[]", "taken once"); tap("reply", "heavy one"); is(WorkoutService.takeLogged(app), "[]", "nonsense isn't logged"); is(Phone.log, "[Try just the reps, like 8, or 80 x 8]", "says what works");
    // not yet, Lungebox already open, reminders off, no sets left
    begin(true); off(45000); tap("later", null); is(n(2), null, "not yet"); Phone.pass(170000); is(Phone.log.size(), 1, "gives you time");
    begin(true); MainActivity.inFront = true; off(45000); Phone.pass(600000); is(Phone.log, "[]", "quiet while the app is open");
    begin(false); off(45000); Phone.pass(600000); is(Phone.log, "[]", "turned off");
    begin(true); for (int i = 0; i < 4; i++) tap("log", null); is(n(1).text, "Every set is logged. Tap to finish or add more", "done"); Phone.log.clear(); off(45000); Phone.pass(600000); is(Phone.log, "[]", "nothing left to log"); tap("log", null);
    // the app hears about it, a finished workout goes away, a forgotten one gives up, and Android restarting it picks up where it was
    MainActivity.current = app; begin(true); tap("log", null); is(app.told, 1, "app told"); WorkoutService.update(app, ""); is(Phone.shown, "{}", "cleared"); is(Phone.service, null, "stopped");
    begin(true); String keep = WorkoutService.saved(app); Phone.pass(3 * 3600000L + 1000); is(Phone.service, null, "gives up after three hours"); is(WorkoutService.saved(app), keep, "but keeps the workout");
    app.startService(null); is(n(1).title, "Bench", "restarted by Android");
    System.out.println("reminders ok");
  }
}''')
(T / 'out').mkdir()
def run(*a):
    r = subprocess.run(a, capture_output=True, text=True); print(r.stdout, end='')
    if r.returncode: print('\n'.join(l for l in r.stderr.splitlines() if 'Picked up' not in l)[-2500:]); sys.exit(1)
run('javac', '-nowarn', '-d', str(T / 'out'), *map(str, (T / 'src').rglob('*.java'))); run('java', '-cp', f'{T}/out', 'app.servings.Run')
