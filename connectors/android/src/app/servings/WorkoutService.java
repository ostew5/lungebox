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
    private static final String LOG = "log", REPLY = "reply", LATER = "later";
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

    // ---- called by the app ----

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("workout", MODE_PRIVATE); }
    static String saved(Context c) { return prefs(c).getString("json", null); }

    /** json is '' when no workout is running. Returns true if one is. */
    static boolean update(Context c, String json) {
        boolean on = !json.isEmpty(), had = saved(c) != null;
        if (!on) {
            prefs(c).edit().clear().commit();
            if (had || live != null) c.stopService(new Intent(c, WorkoutService.class));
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
        channel("remind", "Set reminders and rest timer", 4, true);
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
    private void opened() { due = false; notes.cancel(NUDGE); nudgedAt = System.currentTimeMillis(); watch(); }

    // ---- rest ----

    private void timeRest() {
        handler.removeCallbacks(restOver);
        long left = restUntil - System.currentTimeMillis();
        if (left <= 0) { if (awake.isHeld()) awake.release(); return; }
        awake.acquire(left + 5000); // so the timer still goes off on time with the screen off
        handler.postDelayed(restOver, left);
    }
    private void restOver() {
        restUntil = 0;
        notes.notify(ONGOING, ongoing());
        if (next(0) != null) nudge("Rest over");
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
    private void actions(Notification.Builder b, boolean later) {
        JSONObject n = next(0);
        if (n == null) return;
        if (n.optBoolean("ok")) b.addAction(new Notification.Action.Builder(null, "Log " + n.optString("plan"), act(LOG, IMMUTABLE)).build());
        if (n.optBoolean("reps")) b.addAction(new Notification.Action.Builder(null, n.optBoolean("ok") ? "Change" : "Type it", act(REPLY, MUTABLE))
                .addRemoteInput(new RemoteInput.Builder("said").setLabel(n.optBoolean("ok") ? "Reps, or weight x reps" : "Weight x reps, e.g. 60 x 10").build()).build());
        if (later) b.addAction(new Notification.Action.Builder(null, "Not yet", act(LATER, IMMUTABLE)).build());
    }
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
        b.addExtras(x);
        actions(b, false);
        return b.build();
    }
    /** Cancelled first, so it always drops down again rather than quietly updating. */
    private void nudge(String why) {
        JSONObject n = next(0);
        if (n == null) return;
        Notification.Builder b = builder("remind").setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
                .setContentTitle(why).setContentText(n.optString("exercise") + ", " + line(n)).setShowWhen(false);
        actions(b, true);
        notes.cancel(NUDGE);
        notes.notify(NUDGE, b.build());
    }
}
