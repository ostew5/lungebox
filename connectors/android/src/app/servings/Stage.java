package app.servings;

import android.app.Activity;
import android.content.Context;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.util.List;

/** Which build this is. Dev and beta are apps of their own beside the release, and say so on a small black notch at the top of every screen. It takes no room,
 *  so every screen is laid out exactly as it is in the release, which has no notch. */
final class Stage {
    private static final int TALL = 20;

    private Stage() { }

    /** "Dev", "Beta", or null for the release. */
    static String name(Context c) {
        String p = c.getPackageName();
        return p.endsWith(".dev") ? "Dev" : p.endsWith(".beta") ? "Beta" : null;
    }

    /** Use in place of setContentView. The notch goes on the window itself, in the middle of the phone's own bar, between the clock and the icons. */
    static void show(Activity a, View screen) {
        a.setContentView(screen);
        final TextView pill = pill(a);
        if (pill == null) return;
        final ViewGroup window = (ViewGroup) a.getWindow().getDecorView();
        window.addView(pill, new FrameLayout.LayoutParams(-2, dp(a, TALL), Gravity.TOP | Gravity.LEFT));
        View.OnLayoutChangeListener moved = new View.OnLayoutChangeListener() {
            @Override public void onLayoutChange(View v, int l, int t, int r, int b, int a1, int a2, int a3, int a4) { place(pill, window); }
        };
        window.addOnLayoutChangeListener(moved);
        pill.addOnLayoutChangeListener(moved);
    }

    /** In the bar, beside a camera that is in the way. Where there is no bar, or a wide cutout fills it, it hangs from the top edge of the page. */
    @SuppressWarnings("deprecation")
    private static void place(TextView pill, View window) {
        WindowInsets in = window.getRootWindowInsets();
        int bar = in == null ? 0 : in.getSystemWindowInsetTop(), w = pill.getWidth(), h = pill.getHeight(), gap = dp(pill.getContext(), 6);
        if (w == 0 || window.getWidth() == 0) return;
        int x = (window.getWidth() - w) / 2, y = (bar - h) / 2;
        Rect hole = hole(in, x - gap, x + w + gap, bar);
        boolean hangs = bar < h || (hole != null && hole.width() > dp(pill.getContext(), 60));
        if (hangs) y = bar < h ? 0 : bar;
        else if (hole != null) { x = hole.right + gap; y = Math.max(0, Math.min(bar - h, hole.centerY() - h / 2)); }
        float r = dp(pill.getContext(), TALL / 2);
        ((GradientDrawable) pill.getBackground()).setCornerRadii(hangs ? new float[] {0, 0, 0, 0, r, r, r, r} : new float[] {r, r, r, r, r, r, r, r});
        pill.setTag(new float[] {x, hole != null && !hangs ? 0 : -1});
        pill.setTranslationY(y);
        drift(pill, 0);
    }

    /** The camera in the bar between two points, or null. Android 9 and later say where it is. */
    @SuppressWarnings("unchecked")
    private static Rect hole(WindowInsets in, int from, int to, int bar) {
        try {
            Object cut = in.getClass().getMethod("getDisplayCutout").invoke(in);
            if (cut != null) for (Rect r : (List<Rect>) cut.getClass().getMethod("getBoundingRects").invoke(cut)) if (r.top < bar && r.right > from && r.left < to) return r;
        } catch (Exception e) { /* older, or no window yet */ }
        return null;
    }

    /** It moves a little each minute, so a night with the screen on can't leave a mark. Never towards a camera beside it. */
    private static void drift(View pill, int n) {
        float[] at = (float[]) pill.getTag();
        if (at != null) pill.setTranslationX(at[0] + dp(pill.getContext(), 4) * ((n < 4 ? n : 8 - n) + (at[1] < 0 && n > 0 ? -2 : 0)));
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
        g.setColor(0xFF000000);
        g.setStroke(dp(c, 1), 0xFF3A3A3C);
        pill.setBackground(g);
        pill.setOutlineProvider(null);
        pill.setTranslationZ(dp(c, 1)); // over the black that Android paints behind its bar
        pill.postDelayed(new Runnable() {
            private int n;
            @Override public void run() {
                if (!pill.isAttachedToWindow()) return;
                drift(pill, n = (n + 1) % 8);
                pill.postDelayed(this, 60000);
            }
        }, 60000);
        return pill;
    }

    private static int dp(Context c, float v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }
}
