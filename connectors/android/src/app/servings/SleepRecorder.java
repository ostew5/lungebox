package app.servings;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.BatteryManager;
import android.os.Handler;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.text.format.DateFormat;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.util.Calendar;
import java.util.Date;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Runs only between Start sleep and I'm awake. Sound goes into a small buffer in memory, becomes ten loudness numbers a second, and is overwritten by
 * the next second. No sound is ever written to a file, a log or the network. The numbers go to one file, added to once a minute so a dead battery loses
 * a minute and not the night. What they mean is worked out by the app in the morning (core/stages.js), so nothing heavy runs overnight.
 */
public class SleepRecorder extends Service {
    private static final int ONGOING = 3, IMMUTABLE = 1 << 26;
    private static final long LONGEST = 14 * 3600000L, IN_USE = 10 * 60000L;
    private static final int MORNING = 5;
    /** In the file: 0 is time that wasn't recorded, 1 is the microphone giving pure silence, which is what Android hands over while another app has it. From 2 up it's loudness in half decibels. */
    static final int GAP = 0, MUTE = 1;
    private static SleepRecorder live;

    private final Handler handler = new Handler();
    private PowerManager.WakeLock awake;
    private Ear ear;
    private Moves moves;
    private long usingSince;

    // ---- called by the app ----

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("sleeprecorder", MODE_PRIVATE); }
    private static File file(Context c) { return new File(c.getFilesDir(), "night.bin"); }
    private static File extra(Context c, String name) { return new File(c.getFilesDir(), name); }
    private static void forget(Context c) { file(c).delete(); extra(c, "night-bands.bin").delete(); extra(c, "night-moves.bin").delete(); }
    static boolean allowed(Context c) { return c.checkSelfPermission("android.permission.RECORD_AUDIO") == PackageManager.PERMISSION_GRANTED; }
    static String status(Context c) { return !c.getPackageManager().hasSystemFeature(PackageManager.FEATURE_MICROPHONE) ? "none" : allowed(c) ? "on" : "ask"; }

    static boolean running() { SleepRecorder s = live; return s != null && s.ear != null && s.ear.on; }
    /** Starts a night, or picks up one that Android cut short. The app has to be on screen: Android doesn't let the microphone be switched on from behind. */
    static boolean start(Context c) {
        if (running()) return true;
        if (!allowed(c)) return false;
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis(), from = p.getLong("start", 0);
        if (from == 0 || p.getLong("end", 0) > 0 || now - from > LONGEST || now < from) {
            forget(c);
            p.edit().clear().putLong("start", now).putInt("from", battery(c)).commit();
        }
        try { return c.startService(new Intent(c, SleepRecorder.class)) != null; } catch (RuntimeException e) { return false; }
    }
    private static int battery(Context c) {
        Intent b = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        return b == null ? 100 : b.getIntExtra(BatteryManager.EXTRA_LEVEL, 100) * 100 / Math.max(1, b.getIntExtra(BatteryManager.EXTRA_SCALE, 100));
    }
    /** A line in the night's own record, so a night that went wrong can say what happened. */
    private static synchronized void note(Context c, String what) {
        SharedPreferences p = prefs(c);
        String was = p.getString("log", "");
        if (was.length() < 6000) p.edit().putString("log", was + System.currentTimeMillis() + " " + what + "\n").commit();
    }
    /** [[time, what, detail]] since the night started, with Android's own record of why the app closed (Android 11 and later). */
    static String log(Context c) {
        SharedPreferences p = prefs(c);
        long start = p.getLong("start", 0);
        org.json.JSONArray out = new org.json.JSONArray();
        if (start == 0) return "[]";
        for (String l : p.getString("log", "").split("\n")) { int i = l.indexOf(' '); if (i > 0) out.put(new org.json.JSONArray().put(Long.parseLong(l.substring(0, i))).put(l.substring(i + 1)).put("")); }
        try {
            Object m = c.getSystemService(ACTIVITY_SERVICE);
            for (Object x : (java.util.List<?>) m.getClass().getMethod("getHistoricalProcessExitReasons", String.class, int.class, int.class).invoke(m, c.getPackageName(), 0, 0)) {
                long at = (Long) x.getClass().getMethod("getTimestamp").invoke(x);
                if (at >= start) out.put(new org.json.JSONArray().put(at).put("exit" + x.getClass().getMethod("getReason").invoke(x)).put(String.valueOf(x.getClass().getMethod("getDescription").invoke(x))));
            }
        } catch (Exception e) { /* older than Android 11 */ }
        return out.toString();
    }
    /** May it run without the phone's battery saving closing it? */
    static boolean free(Context c) { return ((PowerManager) c.getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName()); }
    /** The night screen is up, which isn't using the phone. */
    static volatile boolean nightShown;
    /** The app was left while the screen was on, rather than the screen going off over it. */
    static volatile boolean away;
    /** The same as REC.flat in core/record.js: under this the night screen lets go. */
    private static final int FLAT = 15;
    /** Why the screen just went off, so the morning can say. */
    private static String dark(Context c) { return away ? "away" : nightShown ? "button" : battery(c) < FLAT ? "battery" : "closed"; }
    /** Called when the app is left with the screen on: from here on the phone is being used, though Android sends nothing to say so. */
    static void left(Context c) {
        SleepRecorder s = live;
        away = ((PowerManager) c.getSystemService(POWER_SERVICE)).isInteractive();
        if (s != null && (s.usingSince == 0 || nightShown) && ((PowerManager) c.getSystemService(POWER_SERVICE)).isInteractive()) { s.usingSince = System.currentTimeMillis(); s.handler.removeCallbacks(s.up); s.handler.postDelayed(s.up, IN_USE); }
    }
    /** {start, end, why, running, last, battery, used, charging}. used is how much battery the night took, in percent. start is 0 when there is no night. A night with no end that isn't running was cut short, and last is when its numbers stop. */
    static String state(Context c) {
        SharedPreferences p = prefs(c);
        long start = p.getLong("start", 0);
        Intent b = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        try {
            return new JSONObject().put("start", start).put("end", p.getLong("end", 0)).put("why", p.getString("why", "")).put("running", running())
                    .put("last", start == 0 ? 0 : start + file(c).length() * 100)
                    .put("battery", battery(c))
                    .put("used", p.getInt("used", 0)).put("charging", b != null && b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0).toString();
        } catch (JSONException e) { return "{}"; }
    }
    /** why is 'you', 'used' when the phone was in use in the morning, 'long', 'lost' when Android stopped it. */
    static void stop(Context c, long end, String why) {
        SharedPreferences p = prefs(c);
        if (live != null) live.finish();
        if (p.getLong("end", 0) == 0) note(c, "stop " + why);
        if (p.getLong("start", 0) > 0 && p.getLong("end", 0) == 0) p.edit().putLong("end", end).putString("why", why).putInt("used", p.getInt("from", 0) - battery(c)).commit();
        c.stopService(new Intent(c, SleepRecorder.class));
    }
    /** As if it never started. */
    static void drop(Context c) {
        stop(c, System.currentTimeMillis(), "you");
        forget(c);
        prefs(c).edit().clear().commit();
    }
    static String read(Context c) {
        try { return file(c).exists() ? Base64.encodeToString(MainActivity.read(file(c)), Base64.NO_WRAP) : ""; } catch (IOException e) { return ""; }
    }

    /** Everything measured, for the person to save while this is being tested: "LBN3", the lengths of the four parts as four bytes each, then loudness, its four bands, the phone's movement, and what happened as in log(). */
    static String all(Context c) {
        try {
            byte[][] part = new byte[4][];
            File[] from = {file(c), extra(c, "night-bands.bin"), extra(c, "night-moves.bin")};
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            java.io.DataOutputStream d = new java.io.DataOutputStream(o);
            d.writeBytes("LBN3");
            for (int i = 0; i < 4; i++) { part[i] = i == 3 ? log(c).getBytes("UTF-8") : from[i].exists() ? MainActivity.read(from[i]) : new byte[0]; d.writeInt(part[i].length); }
            for (byte[] p : part) d.write(p);
            return Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
        } catch (IOException e) { return ""; }
    }

    // ---- the service ----

    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            handler.removeCallbacks(up);
            if (Intent.ACTION_SCREEN_OFF.equals(i.getAction())) note(c, "dark " + dark(c) + " " + battery(c)); else if (Intent.ACTION_SCREEN_ON.equals(i.getAction())) note(c, "light " + battery(c));
            boolean locked = ((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isKeyguardLocked();
            if (Intent.ACTION_SCREEN_OFF.equals(i.getAction()) || (locked && !Intent.ACTION_USER_PRESENT.equals(i.getAction()))) { usingSince = 0; return; }
            if (usingSince == 0) usingSince = System.currentTimeMillis();
            handler.postDelayed(up, IN_USE);
        }
    };
    /** Ten minutes of using the phone in the morning means you're up and forgot. */
    private final Runnable up = new Runnable() { @Override public void run() {
        if (nightShown && MainActivity.inFront) { usingSince = 0; return; } // left() starts it again
        Calendar d = Calendar.getInstance();
        d.setTimeInMillis(usingSince);
        int h = d.get(Calendar.HOUR_OF_DAY);
        // Before five it could be a bad night, and someone who starts in the daytime isn't up just because they're on their phone.
        // Nor is someone whose alarm is still to come: they may well go back to sleep. It looks again after the alarm.
        if (usingSince > 0 && !Alarm.due(SleepRecorder.this) && h >= MORNING && h < 15 && usingSince - prefs(SleepRecorder.this).getLong("start", 0) > 3 * 3600000L) stop(SleepRecorder.this, usingSince, "used");
        else if (usingSince > 0) handler.postDelayed(this, IN_USE);
    } };
    // ---- the easy wake-up ----

    private static final long LOOK = 2 * 60000L;
    private Stages stages;
    /** From the start of the window, looks every two minutes for a moment you seem close to awake. It asks for less as the latest time nears, because by then little sleep is lost.
     *  On lab nights this rang in deep sleep 3% of the time against 6% at a fixed time (art/sleep/README.md). If it never finds one, the alarm rings at its own time without any of this. */
    private final Runnable look = new Runnable() { @Override public void run() {
        final long by = Alarm.easyBy(SleepRecorder.this), now = System.currentTimeMillis(), window = Alarm.window(SleepRecorder.this);
        if (by == 0 || by - now < 60000 || ear == null) return;
        if (by - now > window) { handler.postDelayed(this, by - window - now); return; }
        handler.postDelayed(this, LOOK);
        final double most = 0.15 + 0.25 * (by - now) / window;
        new Thread("wake") { @Override public void run() {
            try {
                if (stages == null) stages = new Stages(new String(MainActivity.read(getAssets().open("stages-net.js")), "UTF-8"));
                double[] p = stages.now(MainActivity.read(file(SleepRecorder.this)));
                if (p != null && p[4] >= 0.15 && p[0] >= most && ear != null && ear.on && Alarm.easyBy(SleepRecorder.this) == by) Alarm.early(SleepRecorder.this);
            } catch (IOException e) { /* the latest time stands */ } catch (RuntimeException e) { /* the same */ }
        } }.start();
    } };
    private final Runnable tooLong = new Runnable() { @Override public void run() { stop(SleepRecorder.this, System.currentTimeMillis(), "long"); } };

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (ear != null) return START_NOT_STICKY;
        long start = prefs(this).getLong("start", 0);
        channel();
        try { startForeground(ONGOING, note(start)); } catch (RuntimeException e) { note(this, "refused"); stopSelf(); return START_NOT_STICKY; } // refused, so the app sees it isn't running
        live = this;
        awake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lungebox:sleep");
        awake.setReferenceCounted(false);
        long left = Math.max(1000, start + LONGEST - System.currentTimeMillis());
        awake.acquire(left + 60000);
        handler.postDelayed(tooLong, left);
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_SCREEN_ON);
        f.addAction(Intent.ACTION_USER_PRESENT);
        registerReceiver(screen, f);
        note(this, file(this).length() > 0 ? "again" : "start");
        moves = new Moves(this, extra(this, "night-moves.bin"), start, handler);
        ear = new Ear(file(this), extra(this, "night-bands.bin"), start);
        ear.said = this;
        ear.start();
        look.run();
        return START_NOT_STICKY; // Android wouldn't let it have the microphone again without the app open
    }
    /** Writes what is left, before anything reads it. */
    private void finish() {
        if (ear == null) return;
        if (moves != null) { moves.end(); moves = null; }
        ear.on = false;
        try { ear.join(4000); } catch (InterruptedException e) { /* the last minute is lost */ }
    }
    @Override public void onDestroy() {
        if (ear != null && ear.on) note(this, "closed");
        finish();
        if (live == this) {
            live = null;
            unregisterReceiver(screen);
            if (awake.isHeld()) awake.release();
        }
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    /** NotificationChannel is newer than the SDK used to build, so it is reached by name. */
    private void channel() {
        try {
            Class<?> k = Class.forName("android.app.NotificationChannel");
            Object c = k.getConstructor(String.class, CharSequence.class, int.class).newInstance("sleep", "Recording sleep", 2);
            k.getMethod("setShowBadge", boolean.class).invoke(c, false);
            NotificationManager.class.getMethod("createNotificationChannel", k).invoke(getSystemService(NOTIFICATION_SERVICE), c);
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    private Notification note(long start) {
        Notification.Builder b;
        try { b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(this, "sleep"); } catch (Exception e) { throw new IllegalStateException(e); }
        return b.setSmallIcon(R.drawable.ic_me).setColor(0xFF0088FF).setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true).setShowWhen(false)
                .setContentTitle("Recording sleep since " + DateFormat.getTimeFormat(this).format(new Date(start))).setContentText("Sound isn't saved")
                .setContentIntent(open(1, "sleeping")).addAction(new Notification.Action.Builder(null, "I'm awake", open(2, "awake")).build()).build();
    }
    private PendingIntent open(int code, String what) {
        return PendingIntent.getActivity(this, code, new Intent(this, Home.class).setAction("sleep" + code).putExtra("tab", "sleep").putExtra("start", what)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE);
    }

    // ---- listening ----

    /** Turns sound into loudness. With no file it only keeps the latest number, for the level bar during setup. */
    static final class Ear extends Thread {
        private static final int[] RATES = {8000, 16000, 44100};
        volatile boolean on = true;
        /** Loudness just now in decibels, or -1 before anything was heard. */
        volatile double level = -1;
        private final File out;
        private Context said;
        private boolean lost;
        private final long start;
        private byte[] kept = new byte[700];
        private int n;
        private long count; // readings so far, in the file and waiting
        /** Each band by itself, for the file the person can save. */
        private final File split;
        private final byte[] each = new byte[700 * Loud.BANDS], none = new byte[Loud.BANDS];

        Ear(File out, File split, long start) {
            super("ear"); this.out = out; this.split = split; this.start = start; count = out == null ? 0 : out.length();
            // Both files have to be at the same moment, even if the phone died between writing one and the other.
            if (split != null) try { RandomAccessFile r = new RandomAccessFile(split, "rw"); try { r.setLength(count * Loud.BANDS); } finally { r.close(); } } catch (IOException e) { /* the numbers that matter are in the other */ }
        }

        private static AudioRecord mic() {
            for (int rate : RATES) try {
                int least = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                if (least <= 0) continue;
                // This source is the one phones leave alone: no automatic volume, which would even out the breaths.
                AudioRecord r = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(least * 2, rate * 2 * 4));
                if (r.getState() != AudioRecord.STATE_INITIALIZED) { r.release(); continue; }
                r.startRecording();
                if (r.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) return r;
                r.release();
            } catch (RuntimeException e) { /* try the next */ }
            return null;
        }
        @Override public void run() {
            android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND);
            while (on) {
                AudioRecord r = mic();
                if (r == null) { if (said != null && !lost) { lost = true; note(said, "nomic"); } nap(out == null ? 1000 : 20000); continue; } // another app has it
                if (lost) { lost = false; note(said, "mic"); }
                try { listen(r); } finally { try { r.stop(); } catch (IllegalStateException e) { /* already */ } r.release(); }
                if (on) nap(2000);
            }
            fill();
            flush();
        }
        private void nap(long ms) { for (long t = 0; on && t < ms; t += 200) SystemClock.sleep(200); }

        private void listen(AudioRecord r) {
            int rate = r.getSampleRate(), tenth = rate / 10;
            // Two seconds at a time overnight, so the processor is mostly idle. Quicker for the level bar.
            short[] s = new short[tenth * (out == null ? 1 : 20)];
            Loud loud = new Loud(rate);
            fill();
            while (on) {
                int got = 0;
                while (got < s.length) { int k = r.read(s, got, s.length - got); if (k <= 0) return; got += k; }
                for (int at = 0; at < s.length; at += tenth) { int v = loud.of(s, at, tenth); if (v > MUTE) level = loud.level; add(v, loud.bands); }
                if (out != null) { fill(); if (n >= 600) flush(); }
            }
        }
        private void add(int v, byte[] bands) {
            if (out == null) return;
            if (n == kept.length) flush();
            System.arraycopy(bands, 0, each, n * Loud.BANDS, Loud.BANDS);
            kept[n++] = (byte) v; count++;
        }
        /** Keeps the numbers in step with the clock: any stretch the microphone was away for is marked as a gap. Up to five seconds is only the sound still waiting to be read. */
        private void fill() {
            if (out == null) return;
            long due = (System.currentTimeMillis() - start) / 100, most = LONGEST / 100;
            if (due - count > 50) while (count < due && count < most) add(GAP, none);
        }
        private static void append(File f, byte[] b, int len) throws IOException { FileOutputStream o = new FileOutputStream(f, true); try { o.write(b, 0, len); } finally { o.close(); } }
        private void flush() {
            if (out == null || n == 0) return;
            try { append(out, kept, n); } catch (IOException e) { count -= n; n = 0; return; /* full disk: the gap is marked later */ }
            try { append(split, each, n * Loud.BANDS); } catch (IOException e) { /* only for testing */ }
            n = 0;
        }
    }

    // ---- the level bar during setup ----

    private static Ear test;
    static synchronized void listen(Context c, boolean on) {
        if (test != null) { test.on = false; test = null; }
        if (on && !running() && allowed(c)) { test = new Ear(null, null, 0); test.start(); }
    }
    static synchronized double level() { return test == null ? -1 : test.level; }
}
