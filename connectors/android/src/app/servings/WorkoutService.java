package app.servings;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.PowerManager;
import org.json.JSONArray;
import org.json.JSONObject;

/** Runs only during a workout. Shows the next set, times the rest, and reminds you to log a set when you pick the phone
 *  back up or have been on it a while. It knows the next dozen sets, so logging works even if the app itself was closed. */
public class WorkoutService extends Service {
    private static final int ONGOING = 1, NUDGE = 2;
    private static final int IMMUTABLE = 1 << 26, MUTABLE = 1 << 25; // PendingIntent flags newer than the SDK used to build
    private static final String LOG = "log", REPLY = "reply", LATER = "later", SKIP = "skip", MORE = "more";
    /** Off for less than this and you probably didn't do a set. */
    static final long AWAY = 15000;
    private static final long GIVE_UP = 3 * 3600000L;
    private static final int MOST = 3;
    private static WorkoutService live;

    private final Handler handler = new Handler();
    private NotificationManager notes;
    private PowerManager.WakeLock awake;
    private JSONObject workout;
    private int at;                       // sets logged from here since the app last sent the plan
    private long last, restUntil, offAt, usingSince, nudgedAt;
    private int nudges;
    private boolean due;                  // the phone was off long enough for a set
    private long glowed;                  // when the glow last lit the screen
    private long resting;                 // how long the current rest is in full, for the bar

    // ---- called by the app ----

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("workout", MODE_PRIVATE); }
    static String saved(Context c) { return prefs(c).getString("json", null); }

    /** json is '' when no workout is running. Returns true if one is. */
    static boolean update(Context c, String json) {
        boolean on = !json.isEmpty(), had = saved(c) != null;
        if (!on) {
            prefs(c).edit().clear().commit();
            if (had || live != null) c.stopService(new Intent(c, WorkoutService.class));
            Widgets.refresh(c);
            return false;
        }
        prefs(c).edit().putString("json", json).commit();
        if (live != null) live.load();
        else try { c.startService(new Intent(c, WorkoutService.class)); } catch (IllegalStateException e) { /* in the background, so it starts next time the app opens */ }
        return true;
    }
    static void refresh(Context c) { String s = saved(c); if (s != null) update(c, s); }
    static void opened(Context c) { if (live != null) live.opened(); else refresh(c); }

    static synchronized String takeLogged(Context c) {
        String s = prefs(c).getString("logged", "[]");
        prefs(c).edit().remove("logged").commit();
        return s;
    }
    /** The rest was changed from the notification, so the app shows the same. */
    private static synchronized void addRest(Context c, long until) {
        try { prefs(c).edit().putString("logged", new JSONArray(prefs(c).getString("logged", "[]")).put(new JSONObject().put("rest", until)).toString()).commit(); } catch (org.json.JSONException e) { /* the app keeps its own time */ }
    }
    /** What a widget should show: {exercise, set, plan, ok, restUntil}, null if no workout is running, or with no exercise once every set is logged. */
    static JSONObject now(Context c) {
        try {
            String s = saved(c);
            if (s == null) return null;
            JSONObject w = live != null && live.workout != null ? live.workout : new JSONObject(s);
            JSONArray a = w.optJSONArray("next");
            JSONObject n = a == null ? null : a.optJSONObject(live != null ? live.at : 0), o = n == null ? new JSONObject() : new JSONObject(n.toString());
            return o.put("title", w.optString("title")).put("restUntil", live != null ? live.restUntil : w.optLong("restUntil"));
        } catch (org.json.JSONException e) { return null; }
    }
    private static synchronized void addLogged(Context c, long at, String said) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("logged", "[]"));
            a.put(new JSONObject().put("at", at).put("said", said));
            prefs(c).edit().putString("logged", a.toString()).commit();
        } catch (org.json.JSONException e) { /* the set can still be ticked in the app */ }
    }

    // ---- lifecycle ----

    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            if (Intent.ACTION_SCREEN_OFF.equals(a)) screenOff();
            else if (Intent.ACTION_SCREEN_ON.equals(a)) screenOn(((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isKeyguardLocked());
            else if (Intent.ACTION_USER_PRESENT.equals(a)) unlocked();
        }
    };
    private final Runnable restOver = new Runnable() { @Override public void run() { restOver(); } };
    private final Runnable tooLong = new Runnable() { @Override public void run() { tooLong(); } };
    private final Runnable giveUp = new Runnable() { @Override public void run() { stopSelf(); } };

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        live = this;
        notes = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        channel("workout", "Workout in progress", 2, false);
        channel("sets", "Next set and reminders to log", 4, true);
        // A channel's sound can't be changed once made, so the one with the phone's own sound is replaced.
        try { NotificationManager.class.getMethod("deleteNotificationChannel", String.class).invoke(notes, "remind"); } catch (Exception e) { /* never existed */ }
        awake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lungebox:rest");
        awake.setReferenceCounted(false);
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_SCREEN_ON);
        f.addAction(Intent.ACTION_USER_PRESENT);
        registerReceiver(screen, f); // only system broadcasts, so it doesn't need to be marked exported or not
        usingSince = System.currentTimeMillis();
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? null : i.getAction();
        if (workout == null) load(); // also puts it in the foreground, which has to happen quickly
        if (workout == null) return START_NOT_STICKY;
        if (LOG.equals(a)) logged("");
        else if (SKIP.equals(a)) rest(0);
        else if (MORE.equals(a)) rest(Math.max(restUntil, System.currentTimeMillis()) + 30000);
        else if (REPLY.equals(a)) {
            Bundle b = RemoteInput.getResultsFromIntent(i);
            CharSequence said = b == null ? null : b.getCharSequence("said");
            // The same patterns as readReply in core/diary.js.
            if (said != null && said.toString().matches("(?i)\\s*(\\d+([.,]\\d+)?\\s*(kg|lb|lbs)?\\s*(x|×|\\*|for|by)\\s*)?\\d{1,3}\\s*(reps?)?\\s*")) logged(said.toString().trim());
            else nudge("Try just the reps, like 8, or 80 x 8");
        } else if (LATER.equals(a)) { due = false; nudgedAt = System.currentTimeMillis(); notes.cancel(NUDGE); watch(); }
        return START_STICKY;
    }

    @Override public void onDestroy() {
        live = null;
        unregisterReceiver(screen);
        handler.removeCallbacksAndMessages(null);
        if (awake.isHeld()) awake.release();
        notes.cancel(NUDGE);
        super.onDestroy();
    }

    /** The app sent a new plan, or the phone restarted this service. */
    private void load() {
        String json = saved(this);
        try { workout = json == null ? null : new JSONObject(json); } catch (org.json.JSONException e) { workout = null; }
        if (workout == null) { stopSelf(); return; }
        long was = last;
        at = 0;
        last = workout.optLong("last");
        restUntil = workout.optLong("restUntil");
        if (last != was) { nudges = 0; due = false; nudgedAt = 0; notes.cancel(NUDGE); }
        try { startForeground(ONGOING, ongoing()); } catch (RuntimeException e) { stopSelf(); return; } // not allowed from the background. The app starts it again when opened
        timeRest();
        watch();
        resting = restUntil - last;
        Widgets.refresh(this);
        handler.removeCallbacks(giveUp);
        handler.postDelayed(giveUp, Math.max(60000, last + GIVE_UP - System.currentTimeMillis()));
    }

    private JSONObject next(int n) { JSONArray a = workout == null ? null : workout.optJSONArray("next"); return a == null ? null : a.optJSONObject(at + n); }

    // ---- what the phone is doing ----

    private void screenOff() {
        offAt = System.currentTimeMillis();
        usingSince = 0;
        handler.removeCallbacks(tooLong);
    }

    private void screenOn(boolean locked) {
        long now = System.currentTimeMillis();
        // Lit by the glow, not by a person, and the set hasn't been done yet.
        if (now - glowed < 5000) { offAt = 0; usingSince = now; return; }
        if (offAt > 0 && now - offAt >= AWAY && offAt >= last - 1000 && restUntil <= now) due = true; // still resting means no set yet
        usingSince = now;
        watch();
        if (due && !locked) handler.postDelayed(new Runnable() { @Override public void run() { didYou(); } }, 700);
    }

    /** Shown once unlocked, so it drops down over whatever app you were in. The lock screen already has the next set on it. */
    private void unlocked() { if (due) handler.postDelayed(new Runnable() { @Override public void run() { didYou(); } }, 700); }

    private void didYou() {
        if (!due || !on() || MainActivity.inFront || next(0) == null) return;
        due = false;
        nudgedAt = System.currentTimeMillis();
        nudge("Did you do this set?");
        watch();
    }

    /** Been on the phone for a while without logging. Stops after a few, so it never turns into nagging. */
    private void tooLong() {
        if (!on() || usingSince == 0 || next(0) == null) return;
        if (!MainActivity.inFront && nudges < MOST) {
            nudges++;
            nudgedAt = System.currentTimeMillis();
            nudge(minutes() == 1 ? "A minute since your last set" : Math.max(1, (System.currentTimeMillis() - last) / 60000) + " minutes since your last set");
        }
        if (nudges < MOST) watch();
    }
    private boolean on() { return workout != null && workout.optBoolean("nudge"); }
    private int minutes() { return Math.max(1, workout.optInt("minutes", 3)); }
    private void watch() {
        handler.removeCallbacks(tooLong);
        if (!on() || usingSince == 0 || nudges >= MOST) return;
        // Counted from whichever came last: the set, the end of the rest, picking the phone up, or the last reminder.
        long from = Math.max(Math.max(last, restUntil), Math.max(usingSince, nudgedAt));
        handler.postDelayed(tooLong, Math.max(1000, from + minutes() * 60000L - System.currentTimeMillis()));
    }
    private void opened() {
        // Android can briefly resume the app behind the lock screen, for example when the glow closes. Nobody has seen it yet.
        if (((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isKeyguardLocked()) return;
        due = false; notes.cancel(NUDGE); nudgedAt = System.currentTimeMillis(); watch();
    }

    // ---- rest ----

    private void timeRest() {
        handler.removeCallbacks(restOver);
        handler.removeCallbacks(fill);
        long left = restUntil - System.currentTimeMillis();
        if (left <= 0) { if (awake.isHeld()) awake.release(); return; }
        awake.acquire(left + 5000); // so the timer still goes off on time with the screen off
        handler.postDelayed(restOver, left);
        handler.postDelayed(fill, FILL);
    }
    /** Moves the rest bar along. Only while someone could be looking at it. */
    private static final long FILL = 5000;
    private final Runnable fill = new Runnable() { @Override public void run() {
        if (restUntil <= System.currentTimeMillis()) return;
        if (usingSince > 0) notes.notify(ONGOING, ongoing());
        handler.postDelayed(fill, FILL);
    } };
    /** Changed from the lock screen: 0 to skip what's left. */
    private void rest(long until) {
        restUntil = until;
        resting = until - last;
        addRest(this, until);
        notes.cancel(NUDGE);
        notes.notify(ONGOING, ongoing());
        timeRest();
        watch();
        Widgets.refresh(this);
        if (MainActivity.current != null) MainActivity.current.logged();
    }
    private void restOver() {
        restUntil = 0;
        notes.notify(ONGOING, ongoing());
        JSONObject n = next(0);
        if (n != null) nudge(timeFor(n), workout.optBoolean("glow"));
        Widgets.refresh(this);
        watch();
    }

    // ---- logging from the notification ----

    private void logged(String said) {
        JSONObject n = next(0);
        if (n == null) return;
        long now = System.currentTimeMillis();
        addLogged(this, now, said);
        at++;
        last = now;
        nudges = 0;
        due = false;
        restUntil = n.optInt("rest") > 0 && next(0) != null ? now + n.optInt("rest") * 1000L : 0;
        resting = restUntil - now;
        if (GlowActivity.showing != null) GlowActivity.showing.finish();
        Widgets.refresh(this);
        notes.cancel(NUDGE);
        notes.notify(ONGOING, ongoing());
        timeRest();
        watch();
        if (MainActivity.current != null) MainActivity.current.logged(); // otherwise the app collects it when it next opens
    }

    // ---- notifications ----

    /** NotificationChannel is newer than the SDK used to build, so it is reached by name. */
    private void channel(String id, String name, int importance, boolean buzz) {
        try {
            Class<?> k = Class.forName("android.app.NotificationChannel");
            Object c = k.getConstructor(String.class, CharSequence.class, int.class).newInstance(id, name, importance);
            k.getMethod("setShowBadge", boolean.class).invoke(c, false);
            k.getMethod("setLockscreenVisibility", int.class).invoke(c, Notification.VISIBILITY_PUBLIC);
            if (buzz) k.getMethod("setSound", android.net.Uri.class, AudioAttributes.class).invoke(c, android.net.Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.latch),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            if (buzz) k.getMethod("setVibrationPattern", long[].class).invoke(c, (Object) new long[] {0, 180, 90, 180});
            NotificationManager.class.getMethod("createNotificationChannel", k).invoke(notes, c);
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    private Notification.Builder builder(String channel) {
        Notification.Builder b;
        try { b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(this, channel); } catch (Exception e) { throw new IllegalStateException(e); }
        Intent open = new Intent(this, MainActivity.class).putExtra("workout", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return b.setSmallIcon(R.drawable.ic_train).setColor(0xFF0088FF).setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE));
    }
    private PendingIntent act(String a, int flag) { return PendingIntent.getService(this, 0, new Intent(this, WorkoutService.class).setAction(a), PendingIntent.FLAG_UPDATE_CURRENT | flag); }
    static PendingIntent log(Context c) { return PendingIntent.getService(c, 0, new Intent(c, WorkoutService.class).setAction(LOG), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE); }
    private void button(Notification.Builder b, String name, String a) { b.addAction(new Notification.Action.Builder(null, name, act(a, IMMUTABLE)).build()); }
    private void actions(Notification.Builder b, boolean later) {
        JSONObject n = next(0);
        if (n == null) return;
        if (!later && restUntil > System.currentTimeMillis()) {
            button(b, "Skip rest", SKIP);
            button(b, "Add 30 s", MORE);
            if (n.optBoolean("ok")) button(b, "Did it", LOG);
            return;
        }
        if (n.optBoolean("ok")) button(b, "Did it", LOG);
        if (n.optBoolean("reps")) b.addAction(new Notification.Action.Builder(null, n.optBoolean("ok") ? "Different" : "Type it", act(REPLY, MUTABLE))
                .addRemoteInput(new RemoteInput.Builder("said").setLabel(n.optBoolean("ok") ? "Reps, or weight x reps" : "Weight x reps, e.g. 60 x 10").build()).build());
        if (later) b.addAction(new Notification.Action.Builder(null, "Not yet", act(LATER, IMMUTABLE)).build());
    }
    /** "Set 3 of 4" becomes "Time for set 3". */
    static String timeFor(JSONObject n) { String s = n.optString("set").split(" of ")[0]; return "Time for " + (s.isEmpty() ? "your next set" : s.substring(0, 1).toLowerCase() + s.substring(1)); }
    private static String line(JSONObject n) { return n.optString("set") + (n.optString("plan").isEmpty() ? "" : ", " + n.optString("plan")); }

    private Notification ongoing() {
        JSONObject n = next(0);
        boolean resting = restUntil > System.currentTimeMillis();
        Notification.Builder b = builder("workout").setOngoing(true).setOnlyAlertOnce(true).setCategory("workout")
                .setContentTitle(n == null ? workout.optString("title") : n.optString("exercise"))
                .setContentText(n == null ? "Every set is logged. Tap to finish or add more" : (resting ? "Resting. Next: " : "") + line(n))
                .setShowWhen(true).setUsesChronometer(true).setWhen(resting ? restUntil : workout.optLong("start"));
        Bundle x = new Bundle();
        x.putBoolean("android.chronometerCountDown", resting);
        x.putBoolean("android.requestPromotedOngoing", true); // Android 16: a live display on the lock screen and status bar. Ignored before that
        b.addExtras(x);
        if (resting && this.resting > 0) b.setProgress((int) (this.resting / 1000), (int) Math.max(0, (this.resting - (restUntil - System.currentTimeMillis())) / 1000), false);
        actions(b, false);
        return b.build();
    }
    /** Cancelled first, so it always drops down again rather than quietly updating. */
    private void nudge(String why) { nudge(why, false); }
    private void nudge(String why, boolean glow) {
        JSONObject n = next(0);
        if (n == null) return;
        Notification.Builder b = builder("sets").setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
                .setContentTitle(why).setContentText(n.optString("set").isEmpty() || !why.equals(timeFor(n)) ? n.optString("exercise") + ", " + line(n) : (n.optString("plan").isEmpty() ? "" : n.optString("plan") + ", ") + n.optString("exercise")).setShowWhen(false);
        actions(b, true);
        // Only when nobody is using the phone. Otherwise the banner drops down on its own.
        // Left out otherwise, as it would also pin the banner to the screen.
        boolean dark = !((PowerManager) getSystemService(POWER_SERVICE)).isInteractive();
        if (glow && dark) glowed = System.currentTimeMillis();
        if (glow && (dark || ((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isKeyguardLocked())) b.setFullScreenIntent(PendingIntent.getActivity(this, 1, new Intent(this, GlowActivity.class).putExtra("title", why).putExtra("exercise", n.optString("exercise")).putExtra("plan", n.optString("plan"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE), true);
        notes.cancel(NUDGE);
        notes.notify(NUDGE, b.build());
    }
}
