package app.servings;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Process;
import android.view.Gravity;
import android.widget.TextView;
import java.io.File;
import java.security.KeyStore;

/** Deletes everything this app has saved, then opens it as if it had just been installed. It runs in a process of its own (see the manifest) and closes the app's
 *  first, so nothing is left running that could write anything back. Android keeps every app's files apart, so the other Lungebox apps can't be reached from here. */
public class WipeActivity extends Activity {
    /** Called by the app. Whatever runs outside its screens is stopped here, as Android could start that again. */
    static void begin(Activity a) {
        SleepRecorder.drop(a);
        Alarm.clear(a);
        WorkoutService.update(a, "");
        ((NotificationManager) a.getSystemService(NOTIFICATION_SERVICE)).cancelAll();
        a.startActivity(new Intent(a, WipeActivity.class).putExtra("app", Process.myPid()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        TextView t = new TextView(this);
        t.setText("Deleting everything");
        t.setTextSize(20);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        Stage.show(this, t);
        final int app = getIntent().getIntExtra("app", 0);
        if (app > 0 && app != Process.myPid()) Process.killProcess(app);
        new Handler().postDelayed(new Runnable() { @Override public void run() { wipe(); } }, 400);
    }
    /** Half way through is no place to leave it. */
    @Override public void onBackPressed() { }

    private void wipe() {
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            for (String k : java.util.Collections.list(ks.aliases())) ks.deleteEntry(k);
        } catch (Exception e) { /* the saved keys go with the files below, so what's left opens nothing */ }
        empty(getFilesDir().getParentFile());
        Icons.use(this, Icons.DEFAULT);
        // What the alarm keeps where it can be read before the phone is unlocked.
        try { empty(((Context) Context.class.getMethod("createDeviceProtectedStorageContext").invoke(this)).getFilesDir().getParentFile()); } catch (Exception e) { /* cleared by Alarm.clear already */ }
        startActivity(new Intent(this, Home.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        finish();
        new Handler().postDelayed(new Runnable() { @Override public void run() { Runtime.getRuntime().exit(0); } }, 1500);
    }
    /** Everything in the app's own folder. The folders Android made stay, empty. */
    private static void empty(File home) {
        File[] all = home.listFiles();
        if (all != null) for (File f : all) if (f.isDirectory() && !f.getName().equals("lib")) inside(f); else if (f.isFile()) f.delete();
    }
    private static void inside(File dir) {
        File[] all = dir.listFiles();
        // A link is removed, never followed.
        if (all != null) for (File f : all) { if (!link(f)) inside(f); f.delete(); }
    }
    private static boolean link(File f) { try { return !f.getCanonicalFile().equals(new File(f.getParentFile().getCanonicalFile(), f.getName())); } catch (java.io.IOException e) { return true; } }
}
