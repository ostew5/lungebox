package app.servings;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Which build this is. Dev and beta are apps of their own beside the release, and say so in a thin strip above every screen. The release has no strip. */
final class Stage {
    private Stage() { }

    /** "Dev", "Beta", or null for the release. */
    static String name(Context c) {
        String p = c.getPackageName();
        return p.endsWith(".dev") ? "Dev" : p.endsWith(".beta") ? "Beta" : null;
    }

    /** Use in place of setContentView. The strip has its own space, so it never covers anything. */
    static void show(Activity a, View screen) {
        TextView pill = pill(a);
        if (pill == null) { a.setContentView(screen); return; }
        LinearLayout all = new LinearLayout(a);
        all.setOrientation(LinearLayout.VERTICAL);
        all.setBackgroundColor(Color.BLACK);
        LinearLayout.LayoutParams at = new LinearLayout.LayoutParams(-2, dp(a, 20));
        at.gravity = Gravity.CENTER_HORIZONTAL;
        at.topMargin = at.bottomMargin = dp(a, 2);
        all.addView(pill, at);
        all.addView(screen, new LinearLayout.LayoutParams(-1, 0, 1));
        a.setContentView(all);
    }

    /** For a screen that is drawn behind the status bar: just below the bar, over the picture. */
    static void over(Activity a, FrameLayout screen) {
        TextView pill = pill(a);
        if (pill == null) return;
        int bar = a.getResources().getIdentifier("status_bar_height", "dimen", "android");
        FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(-2, dp(a, 20), Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        at.topMargin = dp(a, 2) + (bar > 0 ? a.getResources().getDimensionPixelSize(bar) : dp(a, 24));
        screen.addView(pill, at);
    }

    private static TextView pill(Context c) {
        String name = name(c);
        if (name == null) return null;
        final TextView pill = new TextView(c);
        pill.setText(name);
        pill.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 14);
        pill.setIncludeFontPadding(false);
        pill.setTypeface(Typeface.createFromAsset(c.getAssets(), "figtree-500.ttf"));
        pill.setTextColor(0xFF7C7C82); // as dim as the clock on the night screen
        pill.setGravity(Gravity.CENTER);
        pill.setPadding(dp(c, 10), 0, dp(c, 10), 0);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(c, 10));
        g.setStroke(dp(c, 1), 0xFF3A3A3C);
        pill.setBackground(g);
        // It moves a little each minute, so a night with the screen on can't leave a mark.
        final int step = dp(c, 6);
        pill.postDelayed(new Runnable() {
            private int n;
            @Override public void run() {
                if (!pill.isAttachedToWindow()) return;
                n = (n + 1) % 8;
                pill.setTranslationX(step * (n < 4 ? n - 2 : 6 - n));
                pill.postDelayed(this, 60000);
            }
        }, 60000);
        return pill;
    }

    private static int dp(Context c, float v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }
}
