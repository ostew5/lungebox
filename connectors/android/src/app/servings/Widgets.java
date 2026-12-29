package app.servings;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Home screen widgets: today's food, the workout, and the morning. The app sends a short summary whenever something changes (Native.glance), and the workout
 *  service says what the next set is, so they stay right while the app is closed. */
public final class Widgets {
    private static final int IMMUTABLE = 1 << 26;
    private static final String CREATINE = "app.servings.CREATINE";

    /** The three below differ only in what they draw. */
    abstract static class Base extends AppWidgetProvider {
        abstract RemoteViews draw(Context c);
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) m.updateAppWidget(id, draw(c)); }
        @Override public void onReceive(Context c, Intent i) {
            if (CREATINE.equals(i.getAction())) { creatine(c); refresh(c); } else super.onReceive(c, i);
        }
    }
    public static class Food extends Base { @Override RemoteViews draw(Context c) { return food(c); } }
    public static class Workout extends Base { @Override RemoteViews draw(Context c) { return workout(c); } }
    public static class Morning extends Base { @Override RemoteViews draw(Context c) { return morning(c); } }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return;
        for (Base b : new Base[] {new Food(), new Workout(), new Morning()}) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, b.getClass()));
            if (ids != null && ids.length > 0) b.onUpdate(c, m, ids);
        }
    }

    /** Asks the home screen to add one, with the person's say-so. Newer than the SDK used to build, so it is reached by name. */
    static boolean pin(Context c, String which) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            if (!(Boolean) AppWidgetManager.class.getMethod("isRequestPinAppWidgetSupported").invoke(m)) return false;
            if (which.isEmpty()) return true;
            Class<?> k = "food".equals(which) ? Food.class : "workout".equals(which) ? Workout.class : Morning.class;
            return (Boolean) AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, android.os.Bundle.class, PendingIntent.class).invoke(m, new ComponentName(c, k), null, null);
        } catch (Exception e) { return false; }
    }

    // ---- what the app last said ----

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("glance", Context.MODE_PRIVATE); }
    static void save(Context c, String json) { prefs(c).edit().putString("json", json).commit(); refresh(c); }
    /** Yesterday's numbers are not today's: after midnight everything counted by day starts again. */
    private static JSONObject said(Context c) {
        JSONObject o;
        try { o = new JSONObject(prefs(c).getString("json", "{}")); } catch (JSONException e) { o = new JSONObject(); }
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        if (!today.equals(o.optString("date"))) for (String k : new String[] {"kcal", "protein", "creatine", "checked"}) o.remove(k);
        return o;
    }
    /** Kept in the same queue as photos, so it is logged for the right day even if the app is opened tomorrow. */
    private static void creatine(Context c) {
        JSONObject o = said(c);
        if (o.optBoolean("creatine")) return;
        SharedPreferences app = c.getSharedPreferences("app", Context.MODE_PRIVATE);
        try {
            JSONArray q = new JSONArray(app.getString("queue", "[]"));
            q.put(new JSONObject().put("photos", new JSONArray()).put("note", "").put("ask", false).put("at", System.currentTimeMillis()).put("tag", "{\"creatine\":true}"));
            app.edit().putString("queue", q.toString()).commit();
            o.put("creatine", true).put("date", new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()));
            prefs(c).edit().putString("json", o.toString()).commit();
        } catch (JSONException e) { return; }
        if (MainActivity.current != null) MainActivity.current.queued();
    }

    // ---- drawing ----

    private static PendingIntent open(Context c, int n, String tab, String start) {
        Intent i = new Intent(c, MainActivity.class).setAction("widget" + n).putExtra("tab", tab).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (start != null) i.putExtra("start", start);
        return PendingIntent.getActivity(c, n, i, PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE);
    }
    private static String n(double v) { return String.format(Locale.getDefault(), "%,d", Math.round(v)); }

    private static RemoteViews food(Context c) {
        JSONObject o = said(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_food);
        double goal = o.optDouble("kcalGoal", 0), had = o.optDouble("kcal", 0), pg = o.optDouble("proteinGoal", 0), p = o.optDouble("protein", 0), unit = o.optBoolean("kj") ? 4.184 : 1;
        String u = o.optBoolean("kj") ? " kJ" : " kcal";
        v.setTextViewText(R.id.big, goal <= 0 ? n(had * unit) + u : had > goal ? n((had - goal) * unit) + u + " over" : n((goal - had) * unit) + u + " left");
        v.setTextViewText(R.id.kcal, n(had * unit) + (goal > 0 ? " of " + n(goal * unit) : ""));
        v.setTextViewText(R.id.protein, n(p) + (pg > 0 ? " of " + n(pg) : "") + " g");
        Calendar t = Calendar.getInstance();
        double from = o.optDouble("from", 420), to = o.optDouble("to", 1260), at = to > from ? (t.get(Calendar.HOUR_OF_DAY) * 60 + t.get(Calendar.MINUTE) - from) / (to - from) : 0;
        v.setImageViewBitmap(R.id.kcalbar, bar(goal > 0 ? had / goal : 0, at, had > goal * 1.1 && goal > 0 ? 0xFFFF9F0A : 0xFF0A8CFF));
        v.setImageViewBitmap(R.id.proteinbar, bar(pg > 0 ? p / pg : 0, at, 0xFF7CC4FF));
        v.setOnClickPendingIntent(R.id.root, open(c, 1, "me", null));
        v.setOnClickPendingIntent(R.id.camera, open(c, 2, "camera", null));
        return v;
    }
    /** The white mark is where you'd be by now if you ate evenly through the day, as in the app. */
    private static Bitmap bar(double full, double mark, int color) {
        int w = 600, h = 42;
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xFF3A3A3C);
        c.drawRoundRect(0, 9, w, 33, 12, 12, p);
        p.setColor(color);
        float x = (float) (Math.min(1, Math.max(0, full)) * w);
        if (x > 0) c.drawRoundRect(0, 9, Math.max(24, x), 33, 12, 12, p);
        if (mark > 0 && mark < 1) { p.setColor(0xFFFFFFFF); float m = (float) (mark * w); c.drawRoundRect(m - 4, 0, m + 4, h, 4, 4, p); }
        return b;
    }

    private static RemoteViews workout(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_workout);
        JSONObject now = WorkoutService.now(c), o = said(c);
        long left = now == null ? 0 : now.optLong("restUntil") - System.currentTimeMillis();
        String start = o.optString("nextId");
        boolean set = now != null && !now.optString("exercise").isEmpty();
        v.setTextViewText(R.id.small, now == null ? "Next workout" : set ? now.optString("set") + ", " + now.optString("exercise").replaceAll(" \\(.*\\)$", "") : now.optString("title"));
        v.setTextViewText(R.id.big, now == null ? (o.optString("next").isEmpty() ? "Train" : o.optString("next")) : !set ? "All sets logged" : now.optString("plan").isEmpty() ? "Your call" : now.optString("plan"));
        v.setViewVisibility(R.id.rest, left > 0 ? View.VISIBLE : View.GONE);
        // The countdown runs by itself, with no updates.
        if (left > 0) { v.setBoolean(R.id.rest, "setCountDown", true); v.setChronometer(R.id.rest, SystemClock.elapsedRealtime() + left, null, true); } else v.setChronometer(R.id.rest, SystemClock.elapsedRealtime(), null, false);
        boolean quick = set && now.optBoolean("ok");
        v.setTextViewText(R.id.main, quick ? "Did it" : now == null ? "Start" : set ? "Log it" : "Finish");
        v.setViewVisibility(R.id.other, quick ? View.VISIBLE : View.GONE);
        PendingIntent app = open(c, 3, "train", now == null ? start : null);
        v.setOnClickPendingIntent(R.id.main, quick ? WorkoutService.log(c) : app);
        v.setOnClickPendingIntent(R.id.other, open(c, 4, "train", null));
        v.setOnClickPendingIntent(R.id.root, open(c, 4, "train", null));
        return v;
    }

    private static RemoteViews morning(Context c) {
        JSONObject o = said(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_morning);
        boolean in = o.optBoolean("checked"), takes = o.optBoolean("takesCreatine"), took = o.optBoolean("creatine");
        String kg = o.optString("weight");
        v.setTextViewText(R.id.small, in ? "Weight today" : "Weight");
        v.setTextViewText(R.id.big, kg.isEmpty() ? "Not yet" : kg);
        v.setTextViewText(R.id.main, !in ? "Check in" : took || !takes ? "Done" : "Took creatine");
        v.setInt(R.id.main, "setBackgroundResource", in && (took || !takes) ? R.drawable.w_quiet : R.drawable.w_blue);
        v.setViewVisibility(R.id.note, takes ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.note, took ? "Creatine taken" : "Creatine not logged");
        PendingIntent me = open(c, 5, "me", null);
        v.setOnClickPendingIntent(R.id.root, me);
        v.setOnClickPendingIntent(R.id.main, !in ? open(c, 6, "me", "checkin") : took || !takes ? me
                : PendingIntent.getBroadcast(c, 7, new Intent(c, Morning.class).setAction(CREATINE), PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE));
        return v;
    }
}
