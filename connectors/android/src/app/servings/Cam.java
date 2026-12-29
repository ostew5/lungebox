package app.servings;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.ImageFormat;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Size;
import android.view.OrientationEventListener;
import android.view.Surface;
import android.view.TextureView;
import java.nio.ByteBuffer;
import java.util.Arrays;

/** The live camera. All state is touched only on one background thread. */
final class Cam implements TextureView.SurfaceTextureListener {
    interface Listener {
        void onFirstFrame();
        void onShot(byte[] jpeg);
        void onCameraError(String message);
    }

    private final Activity act;
    private final TextureView view;
    private final Listener listener;
    private final Handler h;
    private final HandlerThread thread;
    private final OrientationEventListener tilt;
    private volatile int tiltDegrees;
    private boolean wanted, opening, torch, sawFrame, front;
    private int sensorTurn;
    private CameraDevice device;
    private CameraCaptureSession session;
    private ImageReader reader;
    private Surface surface;
    private Size previewSize;

    Cam(Activity a, TextureView v, Listener l) {
        act = a;
        view = v;
        listener = l;
        thread = new HandlerThread("camera");
        thread.start();
        h = new Handler(thread.getLooper());
        view.setSurfaceTextureListener(this);
        tilt = new OrientationEventListener(a) {
            @Override public void onOrientationChanged(int d) {
                if (d != ORIENTATION_UNKNOWN) tiltDegrees = ((d + 45) / 90 * 90) % 360;
            }
        };
    }

    boolean allowed() {
        return act.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    void start() {
        tilt.enable();
        h.post(new Runnable() { @Override public void run() { wanted = true; open(); } });
    }

    void stop() {
        tilt.disable();
        h.post(new Runnable() { @Override public void run() { wanted = false; torch = false; close(); } });
    }

    void destroy() { stop(); thread.quitSafely(); }

    void setTorch(final boolean on) {
        h.post(new Runnable() { @Override public void run() { torch = on; preview(); } });
    }

    /** Swaps between the back and front cameras. */
    void face(final boolean toFront) {
        h.post(new Runnable() { @Override public void run() {
            if (front == toFront) return;
            front = toFront;
            torch = false;
            if (opening) return; // onOpened notices and starts again
            close();
            open();
        } });
    }

    void shoot() {
        h.post(new Runnable() { @Override public void run() {
            if (session == null || device == null) { listener.onCameraError("The camera isn't ready yet"); return; }
            try {
                CaptureRequest.Builder b = device.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
                b.addTarget(reader.getSurface());
                settings(b);
                b.set(CaptureRequest.JPEG_ORIENTATION, (sensorTurn + (front ? 360 - tiltDegrees : tiltDegrees)) % 360);
                b.set(CaptureRequest.JPEG_QUALITY, (byte) 92);
                session.capture(b.build(), new CameraCaptureSession.CaptureCallback() {
                    @Override public void onCaptureFailed(CameraCaptureSession s, CaptureRequest r, android.hardware.camera2.CaptureFailure f) {
                        listener.onCameraError("Couldn't take that photo");
                    }
                }, h);
            } catch (Exception e) { listener.onCameraError("Couldn't take that photo"); }
        } });
    }

    private void open() {
        SurfaceTexture st = view.getSurfaceTexture();
        if (!wanted || opening || device != null || st == null || !allowed()) return;
        try {
            CameraManager m = (CameraManager) act.getSystemService(Context.CAMERA_SERVICE);
            String id = null;
            CameraCharacteristics info = null;
            for (String c : m.getCameraIdList()) {
                CameraCharacteristics x = m.getCameraCharacteristics(c);
                Integer facing = x.get(CameraCharacteristics.LENS_FACING);
                boolean right = facing != null && facing == (front ? CameraCharacteristics.LENS_FACING_FRONT : CameraCharacteristics.LENS_FACING_BACK);
                if (id == null || right) {
                    id = c;
                    info = x;
                    if (right) break;
                }
            }
            if (id == null) throw new IllegalStateException("no camera");
            Integer turn = info.get(CameraCharacteristics.SENSOR_ORIENTATION);
            sensorTurn = turn == null ? 90 : turn;
            StreamConfigurationMap map = info.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            previewSize = pick(map.getOutputSizes(SurfaceTexture.class), 1920);
            Size j = pick(map.getOutputSizes(ImageFormat.JPEG), 4200);
            st.setDefaultBufferSize(previewSize.getWidth(), previewSize.getHeight());
            surface = new Surface(st);
            reader = ImageReader.newInstance(j.getWidth(), j.getHeight(), ImageFormat.JPEG, 2);
            reader.setOnImageAvailableListener(new ImageReader.OnImageAvailableListener() {
                @Override public void onImageAvailable(ImageReader r) {
                    Image i = r.acquireNextImage();
                    if (i == null) return;
                    byte[] out;
                    try {
                        ByteBuffer b = i.getPlanes()[0].getBuffer();
                        out = new byte[b.remaining()];
                        b.get(out);
                    } finally { i.close(); }
                    listener.onShot(out);
                }
            }, h);
            opening = true;
            final boolean facingFront = front;
            m.openCamera(id, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) {
                    opening = false;
                    device = d;
                    if (!wanted) { close(); return; }
                    if (facingFront != front) { close(); open(); return; }
                    connect();
                }
                @Override public void onDisconnected(CameraDevice d) { opening = false; device = d; close(); }
                @Override public void onError(CameraDevice d, int code) {
                    opening = false;
                    device = d;
                    close();
                    listener.onCameraError("The camera is unavailable. You can still use the gallery or type it in.");
                }
            }, h);
        } catch (Exception e) {
            opening = false;
            close();
            listener.onCameraError("The camera is unavailable. You can still use the gallery or type it in.");
        }
    }

    /** Largest 4:3 size up to maxWidth, or the smallest size on offer if none fits. */
    private static Size pick(Size[] all, int maxWidth) {
        Size best = null, small = all[0];
        for (Size s : all) {
            if (s.getWidth() < small.getWidth()) small = s;
            if (s.getWidth() > maxWidth || s.getWidth() * 3 != s.getHeight() * 4) continue;
            if (best == null || s.getWidth() > best.getWidth()) best = s;
        }
        return best == null ? small : best;
    }

    private void connect() {
        try {
            final CameraDevice d = device;
            // A layout pass may have reset this since open().
            SurfaceTexture st = view.getSurfaceTexture();
            if (st != null) st.setDefaultBufferSize(previewSize.getWidth(), previewSize.getHeight());
            d.createCaptureSession(Arrays.asList(surface, reader.getSurface()), new CameraCaptureSession.StateCallback() {
                @Override public void onConfigured(CameraCaptureSession s) {
                    if (device != d) return;
                    session = s;
                    preview();
                }
                @Override public void onConfigureFailed(CameraCaptureSession s) {
                    listener.onCameraError("The camera is unavailable. You can still use the gallery or type it in.");
                }
            }, h);
        } catch (Exception e) { listener.onCameraError("The camera stopped. Reopen the app to try again."); }
    }

    private void settings(CaptureRequest.Builder b) {
        b.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
        b.set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON);
        b.set(CaptureRequest.FLASH_MODE, torch && !front ? CaptureRequest.FLASH_MODE_TORCH : CaptureRequest.FLASH_MODE_OFF);
    }

    private void preview() {
        if (session == null || device == null) return;
        try {
            CaptureRequest.Builder b = device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
            b.addTarget(surface);
            settings(b);
            session.setRepeatingRequest(b.build(), null, h);
        } catch (Exception e) { /* the session closed under us; reopening rebuilds it */ }
    }

    private void close() {
        session = null;
        if (device != null) { device.close(); device = null; }
        if (reader != null) { reader.close(); reader = null; }
        if (surface != null) { surface.release(); surface = null; }
    }

    @Override public void onSurfaceTextureAvailable(SurfaceTexture s, int w, int ht) {
        h.post(new Runnable() { @Override public void run() { open(); } });
    }
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture s, int w, int ht) { }
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture s) {
        h.post(new Runnable() { @Override public void run() { close(); } });
        return true;
    }
    @Override public void onSurfaceTextureUpdated(SurfaceTexture s) {
        if (!sawFrame) { sawFrame = true; listener.onFirstFrame(); }
    }
}
