package app.servings;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;

/** Which icon the app has. Android only switches between ones that ship with it, each a way in to the app that is on or off, so exactly one must be on.
 *  Named by what the bar is made of and how many plates it carries: "lava_3". build.py makes them from the same names. */
public class Icons extends BroadcastReceiver {
    static final String DEFAULT = "classic_3";
    static final String[] MADE_OF = {"classic", "pop", "lava", "thermal", "holo", "rank"};
    private static final int RANKS = 6;

    private static List<String> all() {
        List<String> out = new ArrayList<String>();
        for (String m : MADE_OF) for (int i = 0; i < RANKS; i++) out.add(m + "_" + i);
        return out;
    }
    private static ComponentName way(Context c, String name) { return new ComponentName(c, "app.servings." + (name.equals(DEFAULT) ? "MainActivity" : "Icon_" + name)); }

    /** Remembers what the person wants until the app is out of sight. */
    static void want(Context c, String name) { if (all().contains(name)) c.getSharedPreferences("icon", Context.MODE_PRIVATE).edit().putString("want", name).apply(); }
    static void settle(Context c) { use(c, c.getSharedPreferences("icon", Context.MODE_PRIVATE).getString("want", DEFAULT)); }

    /** Switches the new one on before the old one off, so there is never a moment with none. */
    static void use(Context c, String name) {
        String on = all().contains(name) ? name : DEFAULT;
        try {
            boolean changed = set(c, on, true);
            for (String x : all()) if (!x.equals(on)) changed |= set(c, x, false);
            if (changed) Widgets.refresh(c);
        } catch (RuntimeException e) { /* the phone wouldn't: the icon it has still opens the app */ }
    }
    /** Back to how the manifest has it where that is what's wanted, so a later version starts from as little as possible. */
    private static boolean set(Context c, String name, boolean on) {
        int to = on == name.equals(DEFAULT) ? PackageManager.COMPONENT_ENABLED_STATE_DEFAULT : on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        PackageManager pm = c.getPackageManager();
        ComponentName way = way(c, name);
        if (pm.getComponentEnabledSetting(way) == to) return false;
        pm.setComponentEnabledSetting(way, to, PackageManager.DONT_KILL_APP);
        return true;
    }

    /** After an update: if the one that was on is gone, the default comes back, or there would be no way in. */
    @Override public void onReceive(Context c, Intent i) { settle(c); }

    /** What it looks like on this phone, in its own shape. */
    static String picture(Context c, String name) {
        if (!all().contains(name)) return "";
        try {
            int id = c.getResources().getIdentifier(name.equals(DEFAULT) ? "ic_launcher" : "icon_" + name, "mipmap", "app.servings"), size = 216;
            Drawable d = c.getDrawable(id);
            Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            d.setBounds(0, 0, size, size);
            d.draw(new Canvas(b));
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
            return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (RuntimeException e) { return ""; }
    }
}
