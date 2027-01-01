package app.servings;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextClock;
import android.widget.TextView;

/** Over the lock screen while the alarm rings: the time, why now, and two buttons big enough for someone half asleep. */
public class AlarmActivity extends Activity {
    static AlarmActivity showing;

    @SuppressWarnings("deprecation")
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Alarm.DONE.equals(getIntent().getAction())) { up(); return; }
        if (Alarm.Ringer.live == null) { finish(); return; }
        showing = this;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        for (String m : new String[] {"setShowWhenLocked", "setTurnScreenOn"}) try { Activity.class.getMethod(m, boolean.class).invoke(this, true); } catch (Exception e) { /* older than Android 8.1 */ }
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        l.setPadding(dp(24), dp(24), dp(24), dp(40));
        l.setBackgroundColor(Color.BLACK);
        View top = new View(this), mid = new View(this);
        l.addView(top, new LinearLayout.LayoutParams(1, 0, 1));
        TextClock now = new TextClock(this);
        // TextClock picks between these by the phone's setting, so both are the same.
        String how = Clock.is24(this) ? "HH:mm" : "h:mm";
        now.setFormat12Hour(how);
        now.setFormat24Hour(how);
        look(now, 88, Color.WHITE, "figtree-600.ttf");
        l.addView(now);
        l.addView(text("Good morning", 24, Color.WHITE, "figtree-600.ttf"), gap(4));
        l.addView(text(Alarm.why(this), 17, 0xFFB4B4BB, "figtree-500.ttf"), gap(8));
        l.addView(mid, new LinearLayout.LayoutParams(1, 0, 1));
        l.addView(button("Snooze " + Alarm.prefs(this).getInt("snooze", 9) + " min", 0xFF1C1C1E, new View.OnClickListener() { @Override public void onClick(View v) { Alarm.snooze(AlarmActivity.this); finish(); } }), tall());
        l.addView(button("I'm awake", 0xFF0077E6, new View.OnClickListener() { @Override public void onClick(View v) { up(); } }), tall());
        Stage.show(this, l);
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (Alarm.DONE.equals(i.getAction())) up(); }
    @Override protected void onDestroy() { if (showing == this) showing = null; super.onDestroy(); }
    /** Still ringing, so there is nothing to go back to. */
    @Override public void onBackPressed() { }

    private void up() {
        showing = null;
        Alarm.done(this);
        startActivity(new Intent(this, Home.class).setAction("sleep2").putExtra("tab", "sleep").putExtra("start", "awake").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        finish();
    }
    private TextView look(TextView t, int sp, int color, String font) {
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        t.setTypeface(Typeface.createFromAsset(getAssets(), font));
        return t;
    }
    private TextView text(String s, int sp, int color, String font) { TextView t = new TextView(this); t.setText(s); return look(t, sp, color, font); }
    private TextView button(String s, int color, View.OnClickListener act) {
        TextView t = text(s, 20, Color.WHITE, "figtree-600.ttf");
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(20));
        t.setBackground(g);
        t.setClickable(true);
        t.setFocusable(true);
        t.setOnClickListener(act);
        return t;
    }
    private LinearLayout.LayoutParams gap(int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(top); return p; }
    private LinearLayout.LayoutParams tall() { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(76)); p.topMargin = dp(14); return p; }
    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
