package app.servings;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Which way is down and how fast the phone is turning, for telling a phone that's been put down from one in a hand (barHand in core/bar.js).
 *  Listens only while it keeps being asked, and never while the app is away. Nothing is kept. */
final class Hold {
    private static Hold now;
    private final SensorManager m;
    private final boolean turns;
    private final double[] down = new double[3];
    private double spin;
    private long asked = SystemClock.elapsedRealtime(), last;
    private final SensorEventListener feel = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent e) {
            synchronized (Hold.class) {
                long t = e.timestamp / 1000000;
                if (SystemClock.elapsedRealtime() - asked > 3000) { stop(); return; }
                if (e.sensor.getType() == Sensor.TYPE_GYROSCOPE) { spin = Math.max(spin, Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2])); return; }
                double k = last == 0 ? 1 : Math.min(1, (t - last) / 250.0), x = down[0], y = down[1], z = down[2];
                for (int i = 0; i < 3; i++) down[i] += k * (e.values[i] - down[i]); // a quarter of a second's average, so lifts and bumps even out
                if (!turns && last > 0 && t > last) { // no gyroscope: how fast down itself moves
                    double a = Math.sqrt(x * x + y * y + z * z), b = Math.sqrt(down[0] * down[0] + down[1] * down[1] + down[2] * down[2]);
                    if (a > 0 && b > 0) spin = Math.max(spin, Math.acos(Math.max(-1, Math.min(1, (x * down[0] + y * down[1] + z * down[2]) / a / b))) * 1000 / (t - last) / 2);
                }
                last = t;
            }
        }
        @Override public void onAccuracyChanged(Sensor s, int a) { }
    };

    private Hold(Context c) {
        m = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        Sensor a = m.getDefaultSensor(Sensor.TYPE_ACCELEROMETER), g = m.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        turns = g != null;
        if (a != null) m.registerListener(feel, a, SensorManager.SENSOR_DELAY_GAME);
        if (a != null && g != null) m.registerListener(feel, g, SensorManager.SENSOR_DELAY_GAME);
    }

    /** {g: [x, y, z], spin: the fastest since last time}, or '' before anything is felt. */
    static synchronized String read(Context c) {
        if (now == null) now = new Hold(c.getApplicationContext());
        now.asked = SystemClock.elapsedRealtime();
        if (now.last == 0) return "";
        try {
            String o = new JSONObject().put("g", new JSONArray().put(now.down[0]).put(now.down[1]).put(now.down[2])).put("spin", now.spin).toString();
            now.spin = 0;
            return o;
        } catch (JSONException e) { return ""; }
    }
    static synchronized void stop() { if (now != null) { now.m.unregisterListener(now.feel); now = null; } }
}
