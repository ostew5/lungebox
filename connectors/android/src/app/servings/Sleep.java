package app.servings;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Process;
import org.json.JSONArray;

/**
 * When the screen was on, from the log Android keeps for every app's usage. Read only while the app is open: no service, alarm, sensor or wake lock,
 * so tracking sleep costs nothing overnight. Which apps were used is in the same log and is skipped here, so it never reaches the rest of the app.
 */
final class Sleep {
    private Sleep() { }

    /** The screen events came with Android 9. */
    static String status(Context c) {
        if (Build.VERSION.SDK_INT < 28) return "none";
        int mode = ((AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE)).checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName());
        boolean on = mode == AppOpsManager.MODE_DEFAULT ? c.checkSelfPermission("android.permission.PACKAGE_USAGE_STATS") == PackageManager.PERMISSION_GRANTED : mode == AppOpsManager.MODE_ALLOWED;
        return on ? "on" : "ask";
    }

    /** [[time, what]], oldest first. Blocks briefly, so call it off the main thread. */
    static JSONArray read(Context c, long from) {
        JSONArray out = new JSONArray();
        UsageEvents all = ((UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE)).queryEvents(from, System.currentTimeMillis());
        UsageEvents.Event e = new UsageEvents.Event();
        while (all != null && all.getNextEvent(e)) { // null while the phone hasn't been unlocked since it started
            String what = name(e.getEventType());
            if (what != null) out.put(new JSONArray().put(e.getTimeStamp()).put(what));
        }
        return out;
    }

    /** UsageEvents.Event by number, because the SDK used to build is older than these: SCREEN_INTERACTIVE, KEYGUARD_SHOWN, DEVICE_SHUTDOWN and so on. */
    private static String name(int type) {
        switch (type) {
            case 15: return "on";
            case 16: return "off";
            case 17: return "lock";
            case 18: return "unlock";
            case 26: return "down";
            case 27: return "up";
            default: return null;
        }
    }
}
