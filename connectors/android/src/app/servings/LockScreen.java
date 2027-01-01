package app.servings;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/** A screen that opens over the lock screen: the alarm (AlarmActivity) and the glow when rest is over (GlowActivity). */
abstract class LockScreen extends Activity {
    /** Lights the phone, shows over the lock and stays on. */
    @SuppressWarnings("deprecation")
    final void overLock() {
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // The newer way of asking for the same thing.
        for (String m : new String[] {"setShowWhenLocked", "setTurnScreenOn"}) try { Activity.class.getMethod(m, boolean.class).invoke(this, true); } catch (Exception e) { /* older than Android 8.1 */ }
    }
    final TextView look(TextView t, int sp, int color, String font) {
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        t.setTypeface(Typeface.createFromAsset(getAssets(), font));
        return t;
    }
    final TextView text(String s, int sp, int color, String font) { TextView t = new TextView(this); t.setText(s); return look(t, sp, color, font); }
    final LinearLayout.LayoutParams gap(int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(top); return p; }
    final int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
