package app.servings;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.SystemClock;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/** How the phone is being moved, ten times a second in step with the loudness: three numbers of two bytes, in thousandths of a metre per second squared, all 0 where nothing was measured.
 *  A phone on the mattress may feel breathing that a fan covers. Nothing uses this yet. It's only in what the person can save for testing. */
final class Moves implements SensorEventListener {
    static final int SIZE = 6;
    private final File out;
    private final long start;
    private final SensorManager manager;
    private final byte[] kept = new byte[600 * SIZE];
    private final double[] sum = new double[3];
    private int n, seen;
    private long count, tick = -1; // count: tenths in the file and waiting

    Moves(Context c, File out, long start, Handler h) {
        this.out = out; this.start = start; count = out.length() / SIZE;
        manager = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        Sensor s = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        // Handed over every two seconds, so the processor can rest in between.
        if (s != null) manager.registerListener(this, s, 50000, 2000000, h);
    }
    @Override public void onAccuracyChanged(Sensor s, int a) { }
    @Override public synchronized void onSensorChanged(SensorEvent e) {
        long at = (System.currentTimeMillis() - start - (SystemClock.elapsedRealtimeNanos() - e.timestamp) / 1000000) / 100;
        if (at != tick) { keep(); tick = at; }
        for (int i = 0; i < 3; i++) sum[i] += e.values[i];
        seen++;
    }
    private synchronized void keep() {
        if (seen > 0 && tick >= count && tick < 14 * 36000) {
            while (count < tick) add(0, 0, 0);
            add(mean(0), mean(1), mean(2));
        }
        seen = 0; sum[0] = sum[1] = sum[2] = 0;
    }
    private int mean(int i) { return (int) Math.max(-32767, Math.min(32767, Math.round(sum[i] / seen * 1000))); }
    private void add(int x, int y, int z) {
        for (int v : new int[] {x, y, z}) { kept[n++] = (byte) v; kept[n++] = (byte) (v >> 8); }
        count++;
        if (n == kept.length) flush();
    }
    private void flush() {
        try { FileOutputStream o = new FileOutputStream(out, true); try { o.write(kept, 0, n); } finally { o.close(); } } catch (IOException e) { count -= n / SIZE; /* full disk */ }
        n = 0;
    }
    synchronized void end() { manager.unregisterListener(this); keep(); flush(); }
}
