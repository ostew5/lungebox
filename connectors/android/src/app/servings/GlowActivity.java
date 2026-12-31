package app.servings;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Time for the next set: a blue hum round the edge of the screen. Android only opens this when the phone is locked or its screen is off.
 *  While someone is using the phone it shows a small banner instead. Goes away when the phone is touched, picked up or unlocked. */
public class GlowActivity extends Activity implements SensorEventListener {
    static final long LASTS = 25000;
    private static final int BLUE = 0xFF0A8CFF;
    /** On screen now, so it can be closed when the set is logged. */
    static GlowActivity showing;
    private final Handler handler = new Handler();
    private ImageView glow;
    private ValueAnimator hum;
    private SensorManager sensors;
    private float[] rest;
    private long since;
    private boolean demo;
    private final BroadcastReceiver unlocked = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { finish(); } };

    @SuppressWarnings("deprecation")
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        showing = this;
        demo = getIntent().getBooleanExtra("demo", false);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);
        // The newer way of asking for the same thing.
        for (String m : new String[] {"setShowWhenLocked", "setTurnScreenOn"}) try { Activity.class.getMethod(m, boolean.class).invoke(this, true); } catch (Exception e) { /* older than Android 8.1 */ }
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.screenBrightness = 0.9f;
        try { WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(p, 1); } catch (Exception e) { /* no cutouts before Android 9 */ }
        getWindow().setAttributes(p);
        // Drawn behind the system bars rather than hiding them, because Android covers the screen with a message the first time an app hides them.
        getWindow().setStatusBarColor(0);
        getWindow().setNavigationBarColor(0);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        glow = new ImageView(this);
        glow.setScaleType(ImageView.ScaleType.FIT_XY);
        root.addView(glow, new FrameLayout.LayoutParams(-1, -1));
        root.addView(words(), new FrameLayout.LayoutParams(-1, -2, Gravity.CENTER));
        TextView how = text("Pick up or tap to dismiss", 15, 0xFFA6A6AD, "figtree-500.ttf");
        FrameLayout.LayoutParams low = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        low.bottomMargin = dp(56);
        root.addView(how, low);
        Stage.over(this, root);
        setContentView(root);
        root.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override public void onLayoutChange(View v, int l, int t, int r, int bt, int a1, int a2, int a3, int a4) {
                if (r - l > 0 && bt - t > 0 && (r - l != a3 - a1 || bt - t != a4 - a2)) glow.setImageBitmap(edge(r - l, bt - t));
            }
        });
        // Does nothing, so the glow stays still, if animations are turned off on this phone.
        hum = ValueAnimator.ofFloat(0.6f, 1f);
        hum.setDuration(1200);
        hum.setRepeatCount(ValueAnimator.INFINITE);
        hum.setRepeatMode(ValueAnimator.REVERSE);
        hum.setInterpolator(new AccelerateDecelerateInterpolator());
        hum.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() { @Override public void onAnimationUpdate(ValueAnimator a) { glow.setAlpha((Float) a.getAnimatedValue()); } });
        handler.postDelayed(new Runnable() { @Override public void run() { finish(); } }, demo ? 8000 : LASTS);
        registerReceiver(unlocked, new IntentFilter(Intent.ACTION_USER_PRESENT));
        if (demo) sound();
    }

    @Override protected void onResume() {
        super.onResume();
        hum.start();
        since = System.currentTimeMillis();
        rest = null;
        sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        Sensor s = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (s != null && !demo) sensors.registerListener(this, s, SensorManager.SENSOR_DELAY_NORMAL);
    }
    @Override protected void onPause() {
        super.onPause();
        hum.cancel();
        if (sensors != null) sensors.unregisterListener(this);
    }
    @Override protected void onDestroy() {
        if (showing == this) showing = null;
        handler.removeCallbacksAndMessages(null);
        unregisterReceiver(unlocked);
        super.onDestroy();
    }
    @Override public boolean dispatchTouchEvent(MotionEvent e) { if (e.getAction() == MotionEvent.ACTION_DOWN) finish(); return true; }
    @Override public void finish() { super.finish(); overridePendingTransition(0, android.R.anim.fade_out); }

    /** Picked up: it has moved clearly away from how it was lying. The first second is ignored, as the phone's own buzz shakes it. */
    @Override public void onSensorChanged(SensorEvent e) {
        if (System.currentTimeMillis() - since < 1000) return;
        if (rest == null) { rest = e.values.clone(); return; }
        float x = e.values[0] - rest[0], y = e.values[1] - rest[1], z = e.values[2] - rest[2];
        if (x * x + y * y + z * z > 3.5f * 3.5f) finish();
    }
    @Override public void onAccuracyChanged(Sensor s, int a) { }

    private void sound() {
        try {
            MediaPlayer m = MediaPlayer.create(this, R.raw.latch, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(), 0);
            m.setOnCompletionListener(new MediaPlayer.OnCompletionListener() { @Override public void onCompletion(MediaPlayer x) { x.release(); } });
            m.start();
        } catch (RuntimeException e) { /* only a preview */ }
    }

    private View words() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        l.setPadding(dp(40), 0, dp(40), dp(24));
        // The drawing leaves the wide margin that launchers want, so it is made larger than its box here.
        FrameLayout icon = new FrameLayout(this);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_fg);
        icon.addView(logo, new FrameLayout.LayoutParams(dp(146), dp(146), Gravity.CENTER));
        GradientDrawable g = new GradientDrawable();
        g.setColor(BLUE);
        g.setCornerRadius(dp(30));
        icon.setBackground(g);
        icon.setClipToOutline(true);
        l.addView(icon, new LinearLayout.LayoutParams(dp(104), dp(104)));
        TextView title = text(extra("title", "Time for set 3"), 32, Color.WHITE, "figtree-600.ttf");
        l.addView(title, gap(28));
        l.addView(text(extra("exercise", "Bench Press"), 18, 0xFFB4B4BB, "figtree-500.ttf"), gap(8));
        String plan = extra("plan", "");
        if (!plan.isEmpty()) l.addView(text(plan, plan.length() > 14 ? 34 : 48, Color.WHITE, "figtree-600.ttf"), gap(28));
        return l;
    }
    private String extra(String k, String or) { String s = getIntent().getStringExtra(k); return s == null ? or : s; }
    private LinearLayout.LayoutParams gap(int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(top); return p; }
    private TextView text(String s, int sp, int color, String font) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        t.setTypeface(Typeface.createFromAsset(getAssets(), font));
        return t;
    }

    /** The glow, drawn once at a third of the size. Only its strength is animated, which costs almost nothing. */
    private Bitmap edge(int w, int h) {
        float s = 1 / 3f, d = getResources().getDisplayMetrics().density * s, r = corner() * s;
        Bitmap b = Bitmap.createBitmap(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        RectF box = new RectF(0, 0, b.getWidth(), b.getHeight());
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        float[][] layers = {{70, 60, 0x48}, {34, 28, 0x9E}, {14, 9, 0xFF}}; // width, blur, strength
        for (float[] l : layers) {
            p.setStrokeWidth(l[0] * d);
            p.setMaskFilter(new BlurMaskFilter(Math.max(1, l[1] * d), BlurMaskFilter.Blur.NORMAL));
            p.setColor((int) l[2] << 24 | BLUE & 0xFFFFFF);
            c.drawRoundRect(box, r, r, p);
        }
        p.setMaskFilter(null);
        p.setStrokeWidth(8 * d); // half of it is off the screen
        p.setColor(0xFF5AB8FF);
        c.drawRoundRect(box, r, r, p);
        return b;
    }
    /** How round this phone's screen is. Android 12 and later say. */
    private float corner() {
        try {
            Object in = getWindow().getDecorView().getRootWindowInsets(), c = in.getClass().getMethod("getRoundedCorner", int.class).invoke(in, 0);
            if (c != null) return (Integer) c.getClass().getMethod("getRadius").invoke(c);
        } catch (Exception e) { /* older, so a typical one */ }
        return dp(36);
    }
    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
