package app.servings;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Handler;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.Vibrator;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The wake-up alarm. The latest time is handed to Android's own alarm clock when sleep starts, so it rings if recording stopped, the app was closed or the sound was unclear.
 * An easy wake-up is the same alarm moved earlier by SleepRecorder, so there is only one way for it to ring.
 * Its settings live where Android can read them before the phone is first unlocked, so it also survives a restart overnight.
 */
final class Alarm {
    private Alarm() { }
    static final String FIRE = "fire", SNOOZE = "snooze", DONE = "done";
    static final int IMMUTABLE = 1 << 26;
    /** Rings this long, then snoozes itself, so it doesn't go on all day in an empty house. */
    static final long RINGS = 10 * 60000L;
    static final int TIMES = 4;

    static SharedPreferences prefs(Context c) {
        try { c = (Context) Context.class.getMethod("createDeviceProtectedStorageContext").invoke(c); } catch (Exception e) { throw new IllegalStateException(e); }
        return c.getSharedPreferences("alarm", Context.MODE_PRIVATE);
    }
    /** {at, window (minutes, 0 for an exact time), quiet, vibrate, snooze (minutes)}, or '' for none. False if Android refused. */
    static boolean set(Context c, String json) {
        clear(c);
        if (json.isEmpty()) return true;
        try {
            JSONObject o = new JSONObject(json);
            long at = o.getLong("at");
            if (at <= System.currentTimeMillis()) return false;
            prefs(c).edit().putLong("at", at).putLong("next", at).putInt("window", o.optInt("window")).putBoolean("quiet", o.optBoolean("quiet", true)).putBoolean("vibrate", o.optBoolean("vibrate", true))
                    .putInt("snooze", Math.max(1, o.optInt("snooze", 9))).commit();
            schedule(c, at);
            return true;
        } catch (JSONException e) { return false; } catch (RuntimeException e) { clear(c); return false; } // exact alarms turned off for the app
    }
    static void clear(Context c) {
        prefs(c).edit().clear().commit();
        ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(fire(c));
        c.stopService(new Intent(c, Ringer.class));
    }
    private static PendingIntent fire(Context c) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Receiver.class).setAction(FIRE), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE); }
    private static void schedule(Context c, long at) {
        prefs(c).edit().putLong("next", at).commit();
        PendingIntent show = PendingIntent.getActivity(c, 9, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE);
        ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), fire(c));
    }
    /** When an easy wake-up has to have rung by, or 0 if there is none to look out for. */
    static long easyBy(Context c) { SharedPreferences p = prefs(c); return p.getInt("window", 0) > 0 && p.getInt("rung", 0) == 0 ? p.getLong("at", 0) : 0; }
    static boolean due(Context c) { return prefs(c).getLong("at", 0) > System.currentTimeMillis(); }
    static long window(Context c) { return prefs(c).getInt("window", 0) * 60000L; }
    /** Now is a good moment. If moving it fails the latest time still stands. */
    static void early(Context c) {
        try { prefs(c).edit().putBoolean("early", true).commit(); schedule(c, System.currentTimeMillis() + 1000); } catch (RuntimeException e) { prefs(c).edit().putBoolean("early", false).commit(); }
    }
    static void snooze(Context c) {
        SharedPreferences p = prefs(c);
        if (p.getLong("at", 0) == 0) return;
        p.edit().putBoolean("early", false).commit();
        schedule(c, System.currentTimeMillis() + p.getInt("snooze", 9) * 60000L);
        c.stopService(new Intent(c, Ringer.class));
    }
    /** Up. Ends the recording too, even if the phone is never unlocked. */
    static void done(Context c) {
        clear(c);
        try { SleepRecorder.stop(c, System.currentTimeMillis(), "you"); } catch (RuntimeException e) { /* not unlocked since a restart, so there is no recording to reach */ }
    }
    /** {at, next, ringing, volume (0 to 1)}. at 0 when none is set. */
    static String state(Context c) {
        SharedPreferences p = prefs(c);
        AudioManager a = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        try { return new JSONObject().put("at", p.getLong("at", 0)).put("next", p.getLong("next", 0)).put("ringing", Ringer.live != null).put("volume", (double) a.getStreamVolume(AudioManager.STREAM_ALARM) / Math.max(1, a.getStreamMaxVolume(AudioManager.STREAM_ALARM))).toString(); }
        catch (JSONException e) { return "{}"; }
    }
    static String time(Context c, long t) { return android.text.format.DateFormat.getTimeFormat(c).format(new java.util.Date(t)); }
    /** Said under the time while it rings. */
    static String why(Context c) {
        SharedPreferences p = prefs(c);
        long early = Math.round((p.getLong("at", 0) - p.getLong("next", 0)) / 60000.0);
        if (p.getBoolean("early", false) && early > 0) return "You seem to be sleeping lightly, so it's " + early + (early == 1 ? " minute" : " minutes") + " early";
        return p.getInt("rung", 0) > 1 ? "Snooze is over" : "It's the time you set";
    }

    /** Android's alarm, and the phone starting again, which forgets every alarm. */
    public static final class Receiver extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            SharedPreferences p = prefs(c);
            long next = p.getLong("next", 0), now = System.currentTimeMillis();
            if (next == 0) return;
            if (!FIRE.equals(i.getAction()) && next > now) { try { schedule(c, next); } catch (RuntimeException e) { /* nothing else to try */ } return; }
            if (!FIRE.equals(i.getAction()) && now - next > 3600000L) { clear(c); return; } // it was off all morning
            // startForegroundService is newer than the SDK used to build.
            try { Context.class.getMethod("startForegroundService", Intent.class).invoke(c, new Intent(c, Ringer.class)); } catch (Exception e) { throw new IllegalStateException(e); }
        }
    }

    /** Rings until it's answered. */
    public static final class Ringer extends Service {
        static Ringer live;
        private static final int NOTE = 4;
        private final Handler handler = new Handler();
        private MediaPlayer player;
        private Vibrator buzz;
        private PowerManager.WakeLock awake;
        private long since;

        @Override public IBinder onBind(Intent i) { return null; }
        @Override public int onStartCommand(Intent i, int flags, int id) {
            String a = i == null ? null : i.getAction();
            if (live != null && SNOOZE.equals(a)) { snooze(this); return START_NOT_STICKY; }
            if (live != null) return START_NOT_STICKY;
            SharedPreferences p = prefs(this);
            channel();
            if (p.getLong("at", 0) == 0) { startForeground(NOTE, note()); stopSelf(); return START_NOT_STICKY; }
            live = this;
            p.edit().putInt("rung", p.getInt("rung", 0) + 1).commit();
            startForeground(NOTE, note());
            // Android only opens the full screen by itself when the phone is locked or dark. With the night screen kept on, it would be a small banner.
            if (MainActivity.inFront) startActivity(new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            awake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lungebox:alarm");
            awake.acquire(RINGS + 60000);
            since = System.currentTimeMillis();
            if (p.getBoolean("vibrate", true)) { buzz = (Vibrator) getSystemService(VIBRATOR_SERVICE); buzz.vibrate(new long[] {0, 500, 1000}, 0, attributes()); }
            // Made before the volume rises, so a sound that can't be opened falls back at once.
            Uri own = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM);
            if (!play(own) && !play(RingtoneManager.getValidRingtoneUri(this))) play(Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.latch));
            louder.run();
            handler.postDelayed(new Runnable() { @Override public void run() { if (prefs(Ringer.this).getInt("rung", 0) < TIMES) snooze(Ringer.this); else clear(Ringer.this); } }, RINGS);
            return START_NOT_STICKY;
        }
        private static AudioAttributes attributes() { return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(); }
        private boolean play(Uri u) {
            if (u == null) return false;
            MediaPlayer m = new MediaPlayer();
            try { m.setAudioAttributes(attributes()); m.setDataSource(this, u); m.setLooping(true); m.setVolume(0, 0); m.prepare(); m.start(); player = m; return true; } catch (Exception e) { m.release(); return false; }
        }
        /** From quiet to full over a minute, or straight away if they'd rather. */
        private final Runnable louder = new Runnable() { @Override public void run() {
            if (player == null) return;
            float v = prefs(Ringer.this).getBoolean("quiet", true) ? Math.min(1, 0.08f + 0.92f * (System.currentTimeMillis() - since) / 60000f) : 1;
            player.setVolume(v, v);
            if (v < 1) handler.postDelayed(this, 1000);
        } };
        @Override public void onDestroy() {
            if (live == this) live = null;
            handler.removeCallbacksAndMessages(null);
            if (player != null) { player.release(); player = null; }
            if (buzz != null) buzz.cancel();
            if (awake != null && awake.isHeld()) awake.release();
            if (AlarmActivity.showing != null) AlarmActivity.showing.finish();
            super.onDestroy();
        }
        private void channel() {
            try {
                Class<?> k = Class.forName("android.app.NotificationChannel");
                Object c = k.getConstructor(String.class, CharSequence.class, int.class).newInstance("alarm", "Wake-up alarm", 4);
                k.getMethod("setSound", Uri.class, AudioAttributes.class).invoke(c, null, null); // the service makes the sound
                k.getMethod("setShowBadge", boolean.class).invoke(c, false);
                k.getMethod("setLockscreenVisibility", int.class).invoke(c, Notification.VISIBILITY_PUBLIC);
                NotificationManager.class.getMethod("createNotificationChannel", k).invoke(getSystemService(NOTIFICATION_SERVICE), c);
            } catch (Exception e) { throw new IllegalStateException(e); }
        }
        private Notification note() {
            Notification.Builder b;
            try { b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(this, "alarm"); } catch (Exception e) { throw new IllegalStateException(e); }
            PendingIntent full = PendingIntent.getActivity(this, 5, new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE);
            PendingIntent up = PendingIntent.getActivity(this, 6, new Intent(this, AlarmActivity.class).setAction(DONE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE);
            PendingIntent later = PendingIntent.getService(this, 7, new Intent(this, Ringer.class).setAction(SNOOZE), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE);
            return b.setSmallIcon(R.drawable.ic_me).setColor(0xFF0088FF).setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_ALARM).setOngoing(true).setShowWhen(false)
                    .setContentTitle("Good morning").setContentText(why(this)).setContentIntent(full).setFullScreenIntent(full, true)
                    .addAction(new Notification.Action.Builder(null, "Snooze " + prefs(this).getInt("snooze", 9) + " min", later).build())
                    .addAction(new Notification.Action.Builder(null, "I'm awake", up).build()).build();
        }
    }
}
