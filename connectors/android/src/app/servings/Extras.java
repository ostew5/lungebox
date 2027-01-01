package app.servings;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONObject;

/** What this phone can do that not every platform can, one small object each. See EXTRAS in core/connector.js. The work itself is in WorkoutService,
 *  GlowActivity, Widgets and Health. A platform without one of these simply doesn't attach it, and the app hides that feature. */
final class Extras {
    private final MainActivity app;
    Extras(MainActivity app) { this.app = app; }

    void attach(WebView web) {
        web.addJavascriptInterface(new Reminders(), "NativeReminders");
        web.addJavascriptInterface(new Glow(), "NativeGlow");
        web.addJavascriptInterface(new WidgetBridge(), "NativeWidgets");
        web.addJavascriptInterface(new SleepBridge(), "NativeSleep");
        web.addJavascriptInterface(new RecorderBridge(), "NativeRecorder");
        web.addJavascriptInterface(new AlarmBridge(), "NativeAlarm");
        web.addJavascriptInterface(new ClockBridge(), "NativeClock");
        web.addJavascriptInterface(new HealthBridge(), "NativeHealth");
        web.addJavascriptInterface(new IconBridge(), "NativeIcon");
        if (app.getPackageName().endsWith(".dev")) web.addJavascriptInterface(new BarBridge(), "NativeBar"); // an experiment, kept out of the apps people train with
    }

    final class Reminders {
        @JavascriptInterface public String takeLogged() { return WorkoutService.takeLogged(app); }
    }

    final class Glow {
        /** Android 14 and later let people turn this off for an app. */
        @JavascriptInterface public String status() {
            if (Build.VERSION.SDK_INT < 34) return "on";
            try { return (Boolean) NotificationManager.class.getMethod("canUseFullScreenIntent").invoke(app.getSystemService(Context.NOTIFICATION_SERVICE)) ? "on" : "blocked"; } catch (Exception e) { return "on"; }
        }
        @JavascriptInterface public void ask() { app.open(new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", Uri.parse("package:" + app.getPackageName())), 0); }
        @JavascriptInterface public void preview() {
            app.runOnUiThread(new Runnable() { @Override public void run() { app.startActivity(new Intent(app, GlowActivity.class).putExtra("demo", true).putExtra("plan", "77.5 kg \u00d7 8")); } });
        }
    }

    final class IconBridge {
        @JavascriptInterface public void want(String name) { Icons.want(app, name); }
        @JavascriptInterface public String picture(String name) { return Icons.picture(app, name); }
    }

    final class BarBridge {
        @JavascriptInterface public boolean may() { return BarTest.allowed(app); }
        @JavascriptInterface public void ask() {
            app.runOnUiThread(new Runnable() { @Override public void run() { app.barAsked = System.currentTimeMillis(); app.requestPermissions(new String[] {"android.permission.CAMERA", "android.permission.RECORD_AUDIO"}, MainActivity.BAR); } });
        }
        @JavascriptInterface public String start(boolean front, boolean tone) { String id = BarTest.start(app, front, tone); if (!id.isEmpty()) app.stayOn(true); return id; }
        @JavascriptInterface public void stop() { BarTest.halt(); app.stayOn(false); }
        @JavascriptInterface public String state() { return BarTest.state(app); }
        @JavascriptInterface public String take() { return BarTest.take(); }
        @JavascriptInterface public String sound(String id) { return BarTest.sound(app, id); }
        @JavascriptInterface public String info(String id) { return BarTest.info(app, id); }
        @JavascriptInterface public boolean label(String id, String json) { return BarTest.label(app, id, json); }
        @JavascriptInterface public String list() { return BarTest.list(app); }
        @JavascriptInterface public void drop(String id) { BarTest.drop(app, id); }
        @JavascriptInterface public void save(String name) { app.open(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/zip").putExtra(Intent.EXTRA_TITLE, name), MainActivity.BARS); }
    }

    final class WidgetBridge {
        @JavascriptInterface public void show(String json) { Widgets.save(app, json); }
        @JavascriptInterface public boolean canAdd() { return Widgets.pin(app, ""); }
        @JavascriptInterface public void add(String which) { Widgets.pin(app, which); }
    }

    final class SleepBridge {
        @JavascriptInterface public String status() { return Sleep.status(app); }
        /** Straight to this app's switch where the phone allows it, or else to the list of apps. */
        @JavascriptInterface public void ask() {
            app.runOnUiThread(new Runnable() { @Override public void run() {
                try { app.startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + app.getPackageName()))); }
                catch (RuntimeException e) { app.open(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS), 0); }
            } });
        }
        @JavascriptInterface public void details() { app.open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + app.getPackageName())), 0); }
        /** Android 15 added usage access to its restricted settings. */
        @JavascriptInterface public boolean strict() { return Build.VERSION.SDK_INT >= 35; }
        @JavascriptInterface public void read(final double from) {
            app.io.execute(new Runnable() { @Override public void run() {
                String out = null;
                try { out = Sleep.read(app, (long) from).toString(); } catch (RuntimeException e) { /* turned off a moment ago: there is just nothing new */ }
                app.tellSleep(out);
            } });
        }
    }

    final class RecorderBridge {
        @JavascriptInterface public String status() { return SleepRecorder.status(app); }
        @JavascriptInterface public void ask() {
            app.runOnUiThread(new Runnable() { @Override public void run() {
                app.micAsked = System.currentTimeMillis();
                app.requestPermissions(Build.VERSION.SDK_INT >= 33 ? new String[] {"android.permission.RECORD_AUDIO", "android.permission.POST_NOTIFICATIONS"} : new String[] {"android.permission.RECORD_AUDIO"}, MainActivity.MIC);
            } });
        }
        @JavascriptInterface public boolean start() { SleepRecorder.listen(app, false); return SleepRecorder.start(app); }
        @JavascriptInterface public String state() { return SleepRecorder.state(app); }
        @JavascriptInterface public void stop(double end, String why) { SleepRecorder.stop(app, (long) end, why); }
        @JavascriptInterface public void drop() { SleepRecorder.drop(app); }
        @JavascriptInterface public String read() { return SleepRecorder.read(app); }
        @JavascriptInterface public String all() { return SleepRecorder.all(app); }
        @JavascriptInterface public void listen(boolean on) { SleepRecorder.listen(app, on); }
        @JavascriptInterface public void awake(boolean on) { app.night(on); }
        @JavascriptInterface public String log() { return SleepRecorder.log(app); }
        @JavascriptInterface public boolean free() { return SleepRecorder.free(app); }
        @JavascriptInterface public void askFree() {
            app.runOnUiThread(new Runnable() { @Override public void run() {
                try { app.startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + app.getPackageName()))); }
                catch (RuntimeException e) { app.open(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), 0); }
            } });
        }
        @JavascriptInterface public double level() { return SleepRecorder.level(); }
    }

    final class AlarmBridge {
        @JavascriptInterface public boolean set(String json) { return Alarm.set(app, json); }
        @JavascriptInterface public String state() { return Alarm.state(app); }
    }

    final class ClockBridge {
        @JavascriptInterface public boolean is24() { return android.text.format.DateFormat.is24HourFormat(app); }
        @JavascriptInterface public void set(String how) { Clock.set(app, how); }
        @JavascriptInterface public void pick(final String json) {
            app.runOnUiThread(new Runnable() { @Override public void run() { Clock.pick(app, json); } });
        }
    }

    final class HealthBridge {
        @JavascriptInterface public String name() { return "Health Connect"; }
        @JavascriptInterface public String status() { return app.health.status(); }
        @JavascriptInterface public void ask() {
            app.runOnUiThread(new Runnable() { @Override public void run() {
                app.healthAsked = System.currentTimeMillis();
                app.healthHad = app.health.allowed();
                app.requestPermissions(Health.PERMISSIONS, MainActivity.HEALTH);
            } });
        }
        @JavascriptInterface public void read(final int days) {
            app.io.execute(new Runnable() { @Override public void run() {
                String out;
                try { out = app.health.read(days).toString(); } catch (Throwable e) {
                    Throwable t = e instanceof java.lang.reflect.InvocationTargetException && e.getCause() != null ? e.getCause() : e;
                    out = "{\"error\":" + JSONObject.quote(t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage())) + "}";
                }
                app.tellHealth(out);
            } });
        }
    }
}
