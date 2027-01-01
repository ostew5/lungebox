package app.servings;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.media.Image;
import android.media.ImageReader;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Base64;
import android.util.Range;
import android.view.Surface;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** An experiment, in dev builds only: films a set and keeps how the phone itself moves, on one clock. core/bar.js reads the pictures.
 *  It never opens the microphone, plays anything or asks for the speaker, so music carries on, on Bluetooth too. Keep it that way.
 *  Each recording is a folder: video.mp4 (no sound), motion.bin and info.json. All times are milliseconds since the recording began. */
final class BarTest {
    static final int W = 96, H = 128;
    private static final int LONGEST = 10 * 60;
    private static BarTest now;

    private final Activity act;
    private final File dir;
    private final boolean front, keep;
    private final long t0 = System.nanoTime();
    private final ArrayDeque<byte[]> waiting = new ArrayDeque<byte[]>();
    private final JSONArray frames = new JSONArray();
    private final HandlerThread thread = new HandlerThread("bar");
    private Handler h;
    private volatile boolean running = true;
    private volatile String cameraWrong = "";
    private volatile long videoAt = -1;
    private CameraDevice device;
    private ImageReader reader;
    private MediaRecorder video;
    private boolean filming;
    private int turn;
    private long firstStamp = -1, firstSeen;

    private BarTest(Activity a, File d, boolean f, boolean k) { act = a; dir = d; front = f; keep = k; }

    private static File home(Context c) { return new File(c.getFilesDir(), "bar"); }
    private static File one(Context c, String id) { if (!id.matches("\\d{1,16}")) throw new IllegalArgumentException(id); return new File(home(c), id); }
    static boolean allowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    /** Starts, and answers with its id, or '' if it can't. keep: save the video and the movement, or only look. */
    static synchronized String start(Activity a, boolean front, final boolean keep) {
        if (now != null) halt();
        if (!allowed(a)) return "";
        String id = String.valueOf(System.currentTimeMillis());
        File d = one(a, id);
        if (keep && !d.mkdirs()) return "";
        final BarTest b = new BarTest(a, d, front, keep);
        now = b;
        b.thread.start();
        b.h = new Handler(b.thread.getLooper());
        b.h.post(new Runnable() { @Override public void run() { b.openCamera(); } });
        b.h.post(new Runnable() { @Override public void run() { if (keep) b.feel(); } });
        b.h.postDelayed(new Runnable() { @Override public void run() { end(b); } }, LONGEST * 1000L);
        return id;
    }
    private static synchronized void end(BarTest b) { if (now == b) halt(); }

    /** Stops, and waits until the files are whole. */
    static synchronized void halt() {
        final BarTest b = now;
        if (b == null) return;
        now = null;
        final double secs = b.ms() / 1000.0;
        b.running = false;
        final Object done = new Object();
        final boolean[] closed = {false};
        b.h.removeCallbacksAndMessages(null);
        b.h.post(new Runnable() { @Override public void run() { b.stopFeeling(); b.closeCamera(); synchronized (done) { closed[0] = true; done.notifyAll(); } } });
        synchronized (done) { if (Looper() != b.thread.getLooper()) try { if (!closed[0]) done.wait(4000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
        b.thread.quitSafely();
        if (b.keep) try {
            JSONObject o = new JSONObject();
            o.put("made", Long.parseLong(b.dir.getName())).put("secs", secs).put("front", b.front).put("turn", b.turn).put("phone", Build.MANUFACTURER + " " + Build.MODEL).put("android", Build.VERSION.SDK_INT)
                .put("videoAt", b.videoAt).put("frames", b.frames)
                .put("cameraWrong", b.cameraWrong);
            put(new File(b.dir, "info.json"), o.toString().getBytes("UTF-8"));
        } catch (Exception e) { /* the video is still there */ }
    }
    private static android.os.Looper Looper() { return android.os.Looper.myLooper(); }

    static String state(Context c) {
        BarTest b; synchronized (BarTest.class) { b = now; }
        JSONObject o = new JSONObject();
        try {
            o.put("on", b != null).put("free", home(c).getParentFile().getUsableSpace() / 1048576);
            if (b != null) o.put("secs", b.ms() / 1000.0).put("cameraWrong", b.cameraWrong).put("filming", b.videoAt >= 0);
        } catch (JSONException e) { /* plain numbers */ }
        return o.toString();
    }

    /** The small grey pictures since last time: for each, its time in milliseconds as 4 bytes, biggest first, then W x H bytes. */
    static String take() {
        BarTest b; synchronized (BarTest.class) { b = now; }
        if (b == null) return "";
        byte[][] all;
        synchronized (b.waiting) { all = b.waiting.toArray(new byte[0][]); b.waiting.clear(); }
        ByteBuffer o = ByteBuffer.allocate(all.length * (4 + W * H));
        for (byte[] f : all) o.put(f);
        return Base64.encodeToString(o.array(), Base64.NO_WRAP);
    }

    private long ms() { return (System.nanoTime() - t0) / 1000000; }

    // ---- camera, all on its own thread ----

    private void openCamera() {
        try {
            CameraManager m = (CameraManager) act.getSystemService(Context.CAMERA_SERVICE);
            String id = null; CameraCharacteristics info = null;
            for (String c : m.getCameraIdList()) {
                CameraCharacteristics x = m.getCameraCharacteristics(c);
                Integer f = x.get(CameraCharacteristics.LENS_FACING);
                boolean right = f != null && f == (front ? CameraCharacteristics.LENS_FACING_FRONT : CameraCharacteristics.LENS_FACING_BACK);
                if (id == null || right) { id = c; info = x; if (right) break; }
            }
            if (id == null) { cameraWrong = "No camera"; return; }
            Integer t = info.get(CameraCharacteristics.SENSOR_ORIENTATION);
            turn = t == null ? 90 : t;
            final Range<Integer> pace = pace(info.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES));
            reader = ImageReader.newInstance(640, 480, ImageFormat.YUV_420_888, 3);
            reader.setOnImageAvailableListener(new ImageReader.OnImageAvailableListener() { @Override public void onImageAvailable(ImageReader r) { look(r); } }, h);
            if (keep) try { video = recorder(); } catch (Exception e) { video = null; cameraWrong = "Video isn't being saved: " + e.getMessage(); }
            m.openCamera(id, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) { device = d; if (!running) { closeCamera(); return; } film(pace); }
                @Override public void onDisconnected(CameraDevice d) { cameraWrong = "Another app took the camera"; closeCamera(); }
                @Override public void onError(CameraDevice d, int code) { cameraWrong = "The camera stopped (" + code + ")"; device = d; closeCamera(); }
            }, h);
        } catch (Exception e) { cameraWrong = "The camera is unavailable: " + e.getMessage(); closeCamera(); }
    }
    /** As near to a steady 30 a second as it has, so a dim gym doesn't slow it down. */
    private static Range<Integer> pace(Range<Integer>[] all) {
        Range<Integer> best = null;
        if (all != null) for (Range<Integer> r : all) if (r.getUpper() <= 30 && r.getUpper() >= 15 && (best == null || r.getLower() + r.getUpper() * 2 > best.getLower() + best.getUpper() * 2)) best = r;
        return best;
    }
    private MediaRecorder recorder() throws IOException {
        MediaRecorder v = new MediaRecorder();
        v.setVideoSource(MediaRecorder.VideoSource.SURFACE);
        v.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        v.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
        v.setVideoSize(640, 480);
        v.setVideoFrameRate(30);
        v.setVideoEncodingBitRate(1200000);
        v.setOrientationHint(turn);
        v.setOutputFile(new File(dir, "video.mp4").getPath());
        v.prepare();
        return v;
    }
    private void film(final Range<Integer> pace) {
        final Surface eyes = reader.getSurface(), tape = video == null ? null : video.getSurface();
        try {
            device.createCaptureSession(tape == null ? Arrays.asList(eyes) : Arrays.asList(eyes, tape), new CameraCaptureSession.StateCallback() {
                @Override public void onConfigured(CameraCaptureSession s) {
                    if (!running || device == null) return;
                    try {
                        CaptureRequest.Builder b = device.createCaptureRequest(tape == null ? CameraDevice.TEMPLATE_PREVIEW : CameraDevice.TEMPLATE_RECORD);
                        b.addTarget(eyes);
                        if (tape != null) b.addTarget(tape);
                        if (pace != null) b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, pace);
                        s.setRepeatingRequest(b.build(), null, h);
                        if (tape != null) { video.start(); filming = true; videoAt = ms(); }
                    } catch (Exception e) { cameraWrong = "The camera stopped: " + e.getMessage(); }
                }
                @Override public void onConfigureFailed(CameraCaptureSession s) {
                    if (video == null) { cameraWrong = "The camera wouldn't start"; return; } // it was only the small pictures
                    dropVideo(); cameraWrong = "Video isn't being saved on this phone"; film(pace); // the small pictures alone still work
                }
            }, h);
        } catch (Exception e) { cameraWrong = "The camera wouldn't start: " + e.getMessage(); }
    }
    /** One picture: shrunk to W x H, grey, and the right way up. */
    private void look(ImageReader r) {
        Image i = r.acquireLatestImage();
        if (i == null) return;
        try {
            long stamp = i.getTimestamp();
            if (firstStamp < 0) { firstStamp = stamp; firstSeen = ms(); }
            int at = (int) (firstSeen + (stamp - firstStamp) / 1000000);
            Image.Plane p = i.getPlanes()[0];
            ByteBuffer y = p.getBuffer();
            int row = p.getRowStride(), step = p.getPixelStride(), w = i.getWidth(), ht = i.getHeight();
            boolean side = turn % 180 != 0;
            byte[] out = new byte[4 + W * H];
            ByteBuffer.wrap(out).putInt(at);
            double sx = (side ? ht : w) / (double) W, sy = (side ? w : ht) / (double) H;
            for (int v = 0; v < H; v++) for (int u = 0; u < W; u++) {
                int sum = 0;
                for (int k = 0; k < 9; k++) {
                    int a = (int) ((u + (k % 3 + 0.5) / 3) * sx), b = (int) ((v + (k / 3 + 0.5) / 3) * sy), px, py; // a, b: where in the upright picture
                    if (turn == 90) { px = b; py = ht - 1 - a; } else if (turn == 270) { px = w - 1 - b; py = a; } else if (turn == 180) { px = w - 1 - a; py = ht - 1 - b; } else { px = a; py = b; }
                    sum += y.get(py * row + px * step) & 255;
                }
                out[4 + v * W + u] = (byte) (sum / 9);
            }
            if (keep) frames.put(at);
            synchronized (waiting) { waiting.add(out); while (waiting.size() > 300) waiting.poll(); }
        } catch (RuntimeException e) { cameraWrong = "Couldn't read a picture: " + e; } finally { i.close(); }
    }
    private void dropVideo() { if (video != null) { video.release(); video = null; } if (keep) new File(dir, "video.mp4").delete(); }
    private void closeCamera() {
        if (filming) { filming = false; try { video.stop(); } catch (RuntimeException e) { dropVideo(); cameraWrong = "The video was too short to keep"; } }
        if (video != null) { video.release(); video = null; }
        if (device != null) { device.close(); device = null; }
        if (reader != null) { reader.close(); reader = null; }
    }

    // ---- the phone's own movement, for when it rides on the weight or the seat ----
    private OutputStream motion;
    private final android.hardware.SensorEventListener sway = new android.hardware.SensorEventListener() {
        private final ByteBuffer one = ByteBuffer.allocate(20);
        @Override public void onSensorChanged(android.hardware.SensorEvent e) {
            if (motion == null) return;
            one.clear(); one.putInt((int) ms()).putInt(e.sensor.getType()).putFloat(e.values[0]).putFloat(e.values.length > 1 ? e.values[1] : 0).putFloat(e.values.length > 2 ? e.values[2] : 0);
            try { motion.write(one.array()); } catch (IOException x) { stopFeeling(); }
        }
        @Override public void onAccuracyChanged(android.hardware.Sensor s, int a) { }
    };
    /** motion.bin: 20 bytes a reading, biggest first: milliseconds, which sensor (Android's number: 1 acceleration, 4 turning, 6 air pressure, which falls about 0.12 a metre), then three floats. Saved to be looked at later, used by nothing yet. */
    private void feel() {
        try {
            motion = new BufferedOutputStream(new FileOutputStream(new File(dir, "motion.bin")), 16384);
            android.hardware.SensorManager m = (android.hardware.SensorManager) act.getSystemService(Context.SENSOR_SERVICE);
            for (int type : new int[] {android.hardware.Sensor.TYPE_ACCELEROMETER, android.hardware.Sensor.TYPE_GYROSCOPE, android.hardware.Sensor.TYPE_PRESSURE}) { android.hardware.Sensor s = m.getDefaultSensor(type); if (s != null) m.registerListener(sway, s, 10000, h); }
        } catch (IOException | RuntimeException e) { motion = null; }
    }
    private void stopFeeling() {
        ((android.hardware.SensorManager) act.getSystemService(Context.SENSOR_SERVICE)).unregisterListener(sway);
        if (motion != null) { try { motion.close(); } catch (IOException e) { /* what was written stays */ } motion = null; }
    }

    // ---- what has been kept ----

    /** What the person said about it, and what was worked out, beside the recording. */
    static boolean label(Context c, String id, String json) { try { File d = one(c, id); if (!d.isDirectory()) return false; put(new File(d, "label.json"), json.getBytes("UTF-8")); return true; } catch (IOException e) { return false; } }
    static String list(Context c) {
        JSONArray out = new JSONArray();
        String[] all = home(c).list();
        if (all != null) { Arrays.sort(all); for (String id : all) try {
            File d = one(c, id), l = new File(d, "label.json"), i = new File(d, "info.json");
            long size = 0; File[] in = d.listFiles(); if (in != null) for (File f : in) size += f.length();
            out.put(new JSONObject().put("id", id).put("mb", size / 1048576.0).put("video", new File(d, "video.mp4").length() > 0).put("motion", new File(d, "motion.bin").length() > 0).put("whole", i.exists()).put("label", l.exists() ? new JSONObject(new String(get(l), "UTF-8")) : JSONObject.NULL));
        } catch (Exception e) { /* not one of ours, or half written */ } }
        return out.toString();
    }
    static String info(Context c, String id) { try { return new String(get(new File(one(c, id), "info.json")), "UTF-8"); } catch (IOException e) { return "{}"; } }
    static void drop(Context c, String id) { File d = one(c, id); File[] in = d.listFiles(); if (in != null) for (File f : in) f.delete(); d.delete(); }
    /** Every recording in one file. Videos don't shrink, so they're packed as they are. */
    static void zip(Context c, OutputStream to) throws IOException {
        ZipOutputStream z = new ZipOutputStream(to);
        z.setLevel(1);
        byte[] buf = new byte[65536];
        File[] all = home(c).listFiles();
        if (all != null) for (File d : all) { File[] in = d.listFiles(); if (in != null) for (File f : in) {
            z.putNextEntry(new ZipEntry(d.getName() + "/" + f.getName()));
            InputStream i = new FileInputStream(f);
            try { for (int n; (n = i.read(buf)) > 0; ) z.write(buf, 0, n); } finally { i.close(); }
            z.closeEntry();
        } }
        z.finish();
    }
    private static void put(File f, byte[] b) throws IOException { File t = new File(f.getPath() + ".new"); FileOutputStream o = new FileOutputStream(t); try { o.write(b); } finally { o.close(); } if (!t.renameTo(f)) throw new IOException("rename"); }
    private static byte[] get(File f) throws IOException { byte[] b = new byte[(int) f.length()]; InputStream i = new FileInputStream(f); try { int n = 0; while (n < b.length) { int k = i.read(b, n, b.length - n); if (k < 0) break; n += k; } } finally { i.close(); } return b; }
}
