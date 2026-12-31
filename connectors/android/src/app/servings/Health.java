package app.servings;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Reads workouts, sleep, weight, body fat and height from Health Connect, which is part of Android 14 and newer.
 * Uses the public API by name because the build tools here predate it. Any mismatch becomes an error message, not a crash.
 */
final class Health {
    static final String[] PERMISSIONS = {"android.permission.health.READ_EXERCISE", "android.permission.health.READ_WEIGHT",
        "android.permission.health.READ_BODY_FAT", "android.permission.health.READ_HEIGHT", "android.permission.health.READ_SLEEP"};
    private static final String P = "android.health.connect.";
    private final Context ctx;

    Health(Context c) { ctx = c; }

    private Object manager() { return Build.VERSION.SDK_INT < 34 ? null : ctx.getSystemService("healthconnect"); }

    private boolean granted(int i) { return ctx.checkSelfPermission(PERMISSIONS[i]) == PackageManager.PERMISSION_GRANTED; }

    /** "none" if the phone doesn't have it, "ask" if not allowed yet, "on" if anything can be read. */
    String status() {
        if (manager() == null) return "none";
        for (int i = 0; i < PERMISSIONS.length; i++) if (granted(i)) return "on";
        return "ask";
    }

    /** How many kinds of data can be read. */
    int allowed() { int n = 0; for (int i = 0; i < PERMISSIONS.length; i++) if (granted(i)) n++; return n; }

    /** Blocks. Call off the main thread. */
    JSONObject read(int days) throws Exception {
        long end = System.currentTimeMillis(), start = end - days * 86400000L;
        JSONArray workouts = new JSONArray(), weights = new JSONArray(), fat = new JSONArray();
        JSONObject out = new JSONObject().put("workouts", workouts).put("weights", weights).put("fat", fat).put("allowed", granted(0)).put("sleepAllowed", granted(4));
        if (granted(0)) for (Object r : new Reader("ExerciseSessionRecord", start, end)) {
            Object title = get(r, "getTitle"), meta = get(r, "getMetadata");
            String app = String.valueOf(get(get(meta, "getDataOrigin"), "getPackageName"));
            workouts.put(new JSONObject().put("id", String.valueOf(get(meta, "getId"))).put("start", ms(get(r, "getStartTime"))).put("end", ms(get(r, "getEndTime")))
                .put("title", title == null ? "" : title.toString()).put("type", typeName((Integer) get(r, "getExerciseType"))).put("app", app));
        }
        if (granted(1)) for (Object r : new Reader("WeightRecord", start, end))
            weights.put(new JSONObject().put("t", ms(get(r, "getTime"))).put("kg", ((Double) get(get(r, "getWeight"), "getInGrams")) / 1000));
        if (granted(2)) for (Object r : new Reader("BodyFatRecord", start, end))
            fat.put(new JSONObject().put("t", ms(get(r, "getTime"))).put("pct", (Double) get(get(r, "getPercentage"), "getValue")));
        if (granted(3)) for (Object r : new Reader("HeightRecord", start, end)) out.put("height", ((Double) get(get(r, "getHeight"), "getInMeters")) * 100);
        if (granted(4)) {
            JSONArray sleep = new JSONArray();
            for (Object r : new Reader("SleepSessionRecord", start, end)) {
                long awake = 0;
                for (Object s : (List<?>) get(r, "getStages")) if (awake((Integer) get(s, "getType"))) awake += ms(get(s, "getEndTime")) - ms(get(s, "getStartTime"));
                sleep.put(new JSONObject().put("start", ms(get(r, "getStartTime"))).put("end", ms(get(r, "getEndTime"))).put("awake", awake)
                    .put("app", String.valueOf(get(get(get(r, "getMetadata"), "getDataOrigin"), "getPackageName"))));
            }
            out.put("sleep", sleep);
        }
        return out;
    }

    /** Is this stage of a night one of the awake ones? Its number is looked up by name. */
    private static boolean awake(int type) {
        try {
            for (Field f : Class.forName(P + "datatypes.SleepSessionRecord$StageType").getFields())
                if (f.getName().contains("AWAKE") && f.getType() == int.class && f.getInt(null) == type) return true;
        } catch (Exception e) { /* then the whole session counts */ }
        return false;
    }

    private static Object get(Object o, String method) throws Exception { return o.getClass().getMethod(method).invoke(o); }

    private static long ms(Object instant) throws Exception { return (Long) get(instant, "toEpochMilli"); }

    private static Object instant(long t) throws Exception { return Class.forName("java.time.Instant").getMethod("ofEpochMilli", long.class).invoke(null, t); }

    /** Turns the type number into its name, e.g. "strength_training". */
    private static String typeName(int type) {
        try {
            String pre = "EXERCISE_SESSION_TYPE_";
            for (Field f : Class.forName(P + "datatypes.ExerciseSessionType").getFields())
                if (f.getName().startsWith(pre) && f.getType() == int.class && f.getInt(null) == type) return f.getName().substring(pre.length()).toLowerCase(java.util.Locale.ROOT);
        } catch (Exception e) { /* the name is only a label */ }
        return "workout";
    }

    /** All records of one type, oldest first, across pages. */
    private final class Reader extends java.util.ArrayList<Object> {
        Reader(String type, long start, long end) throws Exception {
            Class<?> filterType = Class.forName(P + "TimeRangeFilter"), fb = Class.forName(P + "TimeInstantRangeFilter$Builder"), inst = Class.forName("java.time.Instant");
            Object f = fb.getConstructor().newInstance();
            fb.getMethod("setStartTime", inst).invoke(f, instant(start));
            fb.getMethod("setEndTime", inst).invoke(f, instant(end));
            Object filter = fb.getMethod("build").invoke(f), mgr = manager();
            Class<?> rb = Class.forName(P + "ReadRecordsRequestUsingFilters$Builder"), receiver = Class.forName("android.os.OutcomeReceiver");
            Method readRecords = mgr.getClass().getMethod("readRecords", Class.forName(P + "ReadRecordsRequest"), Executor.class, receiver);
            long page = -1;
            for (int n = 0; n < 20; n++) {
                Object b = rb.getConstructor(Class.class).newInstance(Class.forName(P + "datatypes." + type));
                rb.getMethod("setTimeRangeFilter", filterType).invoke(b, filter);
                rb.getMethod("setPageSize", int.class).invoke(b, 1000);
                if (page == -1) rb.getMethod("setAscending", boolean.class).invoke(b, true); // not allowed together with a page token
                else rb.getMethod("setPageToken", long.class).invoke(b, page);
                final BlockingQueue<Object[]> box = new ArrayBlockingQueue<Object[]>(1);
                Object cb = Proxy.newProxyInstance(Health.class.getClassLoader(), new Class<?>[] {receiver}, new InvocationHandler() {
                    @Override public Object invoke(Object self, Method m, Object[] a) {
                        String name = m.getName();
                        if (name.equals("onResult") || name.equals("onError")) { box.offer(new Object[] {name, a[0]}); return null; }
                        return name.equals("hashCode") ? (Object) System.identityHashCode(self) : name.equals("equals") ? (Object) (self == a[0]) : name.equals("toString") ? "HealthReceiver" : null;
                    }
                });
                readRecords.invoke(mgr, rb.getMethod("build").invoke(b), new Executor() { @Override public void execute(Runnable r) { r.run(); } }, cb);
                Object[] got = box.poll(30, TimeUnit.SECONDS);
                if (got == null) throw new java.io.IOException("Health Connect didn't answer");
                if (got[0].equals("onError")) throw new java.io.IOException(((Throwable) got[1]).getMessage());
                addAll((List<?>) Health.get(got[1], "getRecords"));
                page = (Long) Health.get(got[1], "getNextPageToken");
                if (page == -1) return;
            }
        }
    }
}
