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
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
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

/** An experiment, in dev builds only: records a set with the camera and with echoes of a tone, both on one clock. core/bar.js reads them.
 *  Each recording is a folder: video.mp4 (no sound), echo.iq, motion.bin and info.json.
 *  echo.iq is only what the microphone heard within 2.4 kHz of 19.8 kHz, so no speech: 4,800 pairs of 16-bit numbers a second, the real and imaginary part after
 *  shifting 19.8 kHz down to 0, times 4. All times are milliseconds since the recording began. */
final class BarTest {
    static final int W = 96, H = 128, RATE = 48000, DOWN = 10, MIDDLE = 19800;
    private static final int[] TONES = {19000, 19400, 19800, 20200, 20600};
    private static final double[] PHASE = {0, 2.5, 3.8, 0.6, 5.0}; // spread, so the five don't peak together
    private static final int LONGEST = 5 * 60;
    private static BarTest now;

    private final Activity act;
    private final File dir;
    private final boolean front;
    private final long t0 = System.nanoTime();
    private final ArrayDeque<byte[]> waiting = new ArrayDeque<byte[]>();
    private final JSONArray frames = new JSONArray();
    private final HandlerThread thread = new HandlerThread("bar");
    private Handler h;
    private volatile boolean running = true;
    private volatile String cameraWrong = "", soundWrong = "";
    private volatile double tone = -1;
    private volatile long soundAt = -1, videoAt = -1;
    private CameraDevice device;
    private ImageReader reader;
    private MediaRecorder video;
    private boolean filming;
    private int turn;
    private long firstStamp = -1, firstSeen;
    private Thread ears;

    private BarTest(Activity a, File d, boolean f) { act = a; dir = d; front = f; }

    private static File home(Context c) { return new File(c.getFilesDir(), "bar"); }
    private static File one(Context c, String id) { if (!id.matches("\\d{1,16}")) throw new IllegalArgumentException(id); return new File(home(c), id); }
    static boolean allowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED && c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    /** Starts, and answers with its id, or '' if it can't. Without the tone it only films: the microphone is never opened. */
    static synchronized String start(Activity a, boolean front, boolean sound) {
        if (now != null) halt();
        if (!allowed(a)) return "";
        String id = String.valueOf(System.currentTimeMillis());
        File d = one(a, id);
        if (!d.mkdirs()) return "";
        final BarTest b = new BarTest(a, d, front);
        now = b;
        b.thread.start();
        b.h = new Handler(b.thread.getLooper());
        b.h.post(new Runnable() { @Override public void run() { b.openCamera(); } });
        b.h.post(new Runnable() { @Override public void run() { b.feel(); } });
        if (sound) { b.ears = new Thread("echo") { @Override public void run() { b.listen(); } }; b.ears.start(); }
        b.h.postDelayed(new Runnable() { @Override public void run() { end(b); } }, LONGEST * 1000L);
        return id;
    }
    private static synchronized void end(BarTest b) { if (now == b) halt(); }

    /** Stops, and waits until both files are whole. */
    static synchronized void halt() {
        final BarTest b = now;
        if (b == null) return;
        now = null;
        final double secs = b.ms() / 1000.0;
        b.running = false;
        if (b.ears != null) try { b.ears.join(3000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        final Object done = new Object();
        final boolean[] closed = {false};
        b.h.removeCallbacksAndMessages(null);
        b.h.post(new Runnable() { @Override public void run() { b.stopFeeling(); b.closeCamera(); synchronized (done) { closed[0] = true; done.notifyAll(); } } });
        synchronized (done) { if (Looper() != b.thread.getLooper()) try { if (!closed[0]) done.wait(4000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
        b.thread.quitSafely();
        try {
            JSONObject o = new JSONObject();
            o.put("made", Long.parseLong(b.dir.getName())).put("secs", secs).put("front", b.front).put("turn", b.turn).put("phone", Build.MANUFACTURER + " " + Build.MODEL).put("android", Build.VERSION.SDK_INT)
                .put("videoAt", b.videoAt).put("soundAt", b.soundAt).put("frames", b.frames).put("tones", new JSONArray(TONES)).put("middle", MIDDLE).put("iqRate", RATE / DOWN).put("toneLevel", b.tone).put("toneOn", b.ears != null)
                .put("volume", volume(b.act)).put("cameraWrong", b.cameraWrong).put("soundWrong", b.soundWrong);
            put(new File(b.dir, "info.json"), o.toString().getBytes("UTF-8"));
        } catch (Exception e) { /* the video and sound are still there */ }
    }
    private static android.os.Looper Looper() { return android.os.Looper.myLooper(); }

    static double volume(Context c) { AudioManager m = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE); return (double) m.getStreamVolume(AudioManager.STREAM_MUSIC) / Math.max(1, m.getStreamMaxVolume(AudioManager.STREAM_MUSIC)); }

    static String state(Context c) {
        BarTest b; synchronized (BarTest.class) { b = now; }
        JSONObject o = new JSONObject();
        try {
            o.put("on", b != null).put("volume", volume(c)).put("free", home(c).getParentFile().getUsableSpace() / 1048576);
            if (b != null) o.put("secs", b.ms() / 1000.0).put("tone", b.tone).put("cameraWrong", b.cameraWrong).put("soundWrong", b.soundWrong).put("filming", b.videoAt >= 0);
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
            try { video = recorder(); } catch (Exception e) { video = null; cameraWrong = "Video isn't being saved: " + e.getMessage(); }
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
                    if (video == null) { cameraWrong = "The camera wouldn't start"; return; }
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
            frames.put(at);
            synchronized (waiting) { waiting.add(out); while (waiting.size() > 90) waiting.poll(); }
        } catch (RuntimeException e) { cameraWrong = "Couldn't read a picture: " + e; } finally { i.close(); }
    }
    private void dropVideo() { if (video != null) { video.release(); video = null; } new File(dir, "video.mp4").delete(); }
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
            one.clear(); one.putInt((int) ms()).putInt(e.sensor.getType()).putFloat(e.values[0]).putFloat(e.values[1]).putFloat(e.values[2]);
            try { motion.write(one.array()); } catch (IOException x) { stopFeeling(); }
        }
        @Override public void onAccuracyChanged(android.hardware.Sensor s, int a) { }
    };
    /** motion.bin: 20 bytes a reading, biggest first: milliseconds, which sensor (Android's number: 1 acceleration, 4 turning), then three floats. Saved to be looked at later, used by nothing yet. */
    private void feel() {
        try {
            motion = new BufferedOutputStream(new FileOutputStream(new File(dir, "motion.bin")), 16384);
            android.hardware.SensorManager m = (android.hardware.SensorManager) act.getSystemService(Context.SENSOR_SERVICE);
            for (int type : new int[] {android.hardware.Sensor.TYPE_ACCELEROMETER, android.hardware.Sensor.TYPE_GYROSCOPE}) { android.hardware.Sensor s = m.getDefaultSensor(type); if (s != null) m.registerListener(sway, s, 10000, h); }
        } catch (IOException | RuntimeException e) { motion = null; }
    }
    private void stopFeeling() {
        ((android.hardware.SensorManager) act.getSystemService(Context.SENSOR_SERVICE)).unregisterListener(sway);
        if (motion != null) { try { motion.close(); } catch (IOException e) { /* what was written stays */ } motion = null; }
    }

    // ---- sound, on a thread of its own ----

    @SuppressWarnings("deprecation")
    private AudioTrack player() {
        short[] s = new short[RATE / 200 * 20]; // every tone fits a whole number of times, so it loops without a click
        for (int i = 0; i < s.length; i++) { double v = 0; for (int k = 0; k < TONES.length; k++) v += Math.cos(2 * Math.PI * TONES[k] * (double) i / RATE + PHASE[k]); s[i] = (short) (v * 0.15 * 32767); }
        AudioTrack t = new AudioTrack(AudioManager.STREAM_MUSIC, RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT, s.length * 2, AudioTrack.MODE_STATIC);
        t.write(s, 0, s.length);
        t.setLoopPoints(0, s.length, -1);
        // Out of the phone itself, even with headphones in.
        for (android.media.AudioDeviceInfo d : ((AudioManager) act.getSystemService(Context.AUDIO_SERVICE)).getDevices(AudioManager.GET_DEVICES_OUTPUTS)) if (d.getType() == android.media.AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) t.setPreferredDevice(d);
        t.play();
        return t;
    }
    private AudioRecord mic() {
        for (int source : new int[] {9, MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC}) try { // 9 is UNPROCESSED, newer than the SDK this is built with
            AudioRecord r = new AudioRecord(source, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT) * 2, RATE * 2));
            if (r.getState() != AudioRecord.STATE_INITIALIZED) { r.release(); continue; }
            r.startRecording();
            if (r.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) return r;
            r.release();
        } catch (RuntimeException e) { /* the next one */ }
        return null;
    }
    private void listen() {
        AudioTrack out = null; AudioRecord in = null; OutputStream file = null;
        try {
            in = mic();
            if (in == null) { soundWrong = "The microphone is busy"; return; }
            try { out = player(); } catch (RuntimeException e) { soundWrong = "The tone wouldn't play"; }
            file = new BufferedOutputStream(new FileOutputStream(new File(dir, "echo.iq")), 65536);
            Shift s = new Shift();
            short[] raw = new short[2400];
            while (running) {
                int n = in.read(raw, 0, raw.length);
                if (n < 0) { soundWrong = "The microphone stopped (" + n + ")"; break; }
                if (n == 0) continue;
                if (soundAt < 0) soundAt = Math.max(0, ms() - n * 1000L / RATE);
                s.take(raw, n, file);
                if (s.ready()) tone = s.level();
            }
        } catch (IOException e) { soundWrong = "No room to save the sound"; } catch (RuntimeException e) { soundWrong = "The sound stopped: " + e; } finally {
            if (in != null) { try { in.stop(); } catch (RuntimeException e) { /* already stopped */ } in.release(); }
            if (out != null) out.release();
            if (file != null) try { file.close(); } catch (IOException e) { soundWrong = "No room to save the sound"; }
        }
    }

    /** Shifts 19.8 kHz down to 0 and keeps 2.4 kHz each side. Plain maths, so test/android/BarShiftTest.java can run it. */
    static final class Shift {
        private static final int TAPS = 121;
        private final double[] low = new double[TAPS], cos = new double[80], sin = new double[80]; // 19,800 goes evenly into 80 samples at 48,000
        private final double[] re = new double[TAPS], im = new double[TAPS];
        private int at, next = DOWN, turn;
        private final double[] now = new double[960]; private int kept; private double level = -1; private boolean fresh;
        Shift() {
            double sum = 0;
            for (int i = 0; i < TAPS; i++) { double x = i - (TAPS - 1) / 2.0, c = 1700.0 / RATE, a = 2 * Math.PI * i / (TAPS - 1); low[i] = (x == 0 ? 2 * c : Math.sin(2 * Math.PI * c * x) / (Math.PI * x)) * (0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a)); sum += low[i]; }
            for (int i = 0; i < TAPS; i++) low[i] /= sum;
            for (int i = 0; i < 80; i++) { cos[i] = Math.cos(2 * Math.PI * MIDDLE * i / RATE); sin[i] = -Math.sin(2 * Math.PI * MIDDLE * i / RATE); }
        }
        void take(short[] raw, int n, OutputStream to) throws IOException {
            for (int i = 0; i < n; i++) {
                re[at] = raw[i] * cos[turn]; im[at] = raw[i] * sin[turn];
                turn = (turn + 1) % 80; at = (at + 1) % TAPS;
                if (--next > 0) continue;
                next = DOWN;
                double a = 0, b = 0;
                for (int k = 0, j = at; k < TAPS; k++) { a += low[k] * re[j]; b += low[k] * im[j]; if (++j == TAPS) j = 0; }
                pair(to, a * 4); pair(to, b * 4);
                now[kept++] = a; now[kept++] = b;
                if (kept == now.length) { measure(); kept = 0; }
            }
        }
        private static void pair(OutputStream to, double v) throws IOException { int s = (int) Math.round(Math.max(-32767, Math.min(32767, v))); to.write(s & 255); to.write(s >> 8 & 255); }
        boolean ready() { boolean f = fresh; fresh = false; return f; }
        /** How far the tones stand above the sound between them, in decibels. */
        double level() { return level; }
        private void measure() {
            double in = 0, between = 0; int n = now.length / 2;
            for (int f = -1000; f <= 1000; f += 200) { // 100 ms, so these don't leak into each other
                double a = 0, b = 0;
                for (int i = 0; i < n; i++) { double p = -2 * Math.PI * f * i / (RATE / DOWN), c = Math.cos(p), s = Math.sin(p); a += now[2 * i] * c - now[2 * i + 1] * s; b += now[2 * i] * s + now[2 * i + 1] * c; }
                if (f % 400 == 0) in += (a * a + b * b) / 5; else between += (a * a + b * b) / 6;
            }
            level = Math.max(0, 10 * Math.log10((in + 1) / (between + 1)));
            fresh = true;
        }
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
            out.put(new JSONObject().put("id", id).put("mb", size / 1048576.0).put("video", new File(d, "video.mp4").length() > 0).put("echo", new File(d, "echo.iq").length() > 0).put("whole", i.exists()).put("label", l.exists() ? new JSONObject(new String(get(l), "UTF-8")) : JSONObject.NULL));
        } catch (Exception e) { /* not one of ours, or half written */ } }
        return out.toString();
    }
    static String sound(Context c, String id) { try { return Base64.encodeToString(get(new File(one(c, id), "echo.iq")), Base64.NO_WRAP); } catch (IOException e) { return ""; } }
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
