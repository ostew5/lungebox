package app.servings;

import android.app.TimePickerDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.text.format.DateFormat;
import android.widget.TimePicker;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/** 12 or 24-hour time for what isn't drawn by the app's pages: the phone's own setting, unless one was picked in Settings. */
final class Clock {
    private Clock() { }
    private static TimePickerDialog open;

    /** Where the alarm can read it before the phone is first unlocked. */
    private static SharedPreferences prefs(Context c) {
        try { c = (Context) Context.class.getMethod("createDeviceProtectedStorageContext").invoke(c); } catch (Exception e) { throw new IllegalStateException(e); }
        return c.getSharedPreferences("clock", Context.MODE_PRIVATE);
    }
    static void set(Context c, String how) { prefs(c).edit().putString("how", how).apply(); }
    static boolean is24(Context c) {
        String how = prefs(c).getString("how", "");
        return how.equals("24") || (!how.equals("12") && DateFormat.is24HourFormat(c));
    }
    /** The same as clock() in core/diary.js. */
    static String text(Context c, long t) { return new SimpleDateFormat(is24(c) ? "HH:mm" : "h:mm a", Locale.ENGLISH).format(new Date(t)).toLowerCase(Locale.ENGLISH); }

    /** Android's own picker, one at a time however often the box is tapped. */
    static void pick(final MainActivity app, String json) {
        if (app.isFinishing() || (open != null && open.isShowing())) return;
        try {
            JSONObject o = new JSONObject(json);
            String[] at = o.getString("time").split(":");
            open = new TimePickerDialog(app, new TimePickerDialog.OnTimeSetListener() {
                @Override public void onTimeSet(TimePicker v, int h, int m) { app.tellTime(String.format(Locale.US, "%02d:%02d", h, m)); }
            }, Integer.parseInt(at[0]), Integer.parseInt(at[1]), o.getBoolean("h24"));
            open.show();
        } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }
}
