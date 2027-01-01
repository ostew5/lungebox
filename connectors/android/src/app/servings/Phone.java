package app.servings;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;

/** What more than one part of the app asks of Android. Most of it is newer than the SDK used to build, so it is reached by name. */
final class Phone {
    private Phone() { }
    /** PendingIntent flags. */
    static final int IMMUTABLE = 1 << 26, MUTABLE = 1 << 25;

    /** Settings that can be read before the phone is first unlocked after a restart. */
    static SharedPreferences lockedPrefs(Context c, String name) {
        try { c = (Context) Context.class.getMethod("createDeviceProtectedStorageContext").invoke(c); } catch (Exception e) { throw new IllegalStateException(e); }
        return c.getSharedPreferences(name, Context.MODE_PRIVATE);
    }
    /** A kind of notification, with no dot on the app's icon. importance: 2 is silent, 4 pops up. Change it with set(), then add() it. */
    static Object channel(String id, String name, int importance) {
        try {
            Object k = Class.forName("android.app.NotificationChannel").getConstructor(String.class, CharSequence.class, int.class).newInstance(id, name, importance);
            set(k, "setShowBadge", new Class<?>[] {boolean.class}, false);
            return k;
        } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); }
    }
    static void set(Object channel, String what, Class<?>[] types, Object... to) {
        try { channel.getClass().getMethod(what, types).invoke(channel, to); } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); }
    }
    /** Shown in full on a locked phone. */
    static void onLock(Object channel) { set(channel, "setLockscreenVisibility", new Class<?>[] {int.class}, Notification.VISIBILITY_PUBLIC); }
    static void add(Context c, Object channel) {
        try { NotificationManager.class.getMethod("createNotificationChannel", channel.getClass()).invoke(c.getSystemService(Context.NOTIFICATION_SERVICE), channel); } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); }
    }
    /** A notification of that kind, in the app's blue and readable on a locked phone. */
    static Notification.Builder note(Context c, String channel, int icon) {
        Notification.Builder b;
        try { b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, channel); } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); }
        return b.setSmallIcon(icon).setColor(0xFF0088FF).setVisibility(Notification.VISIBILITY_PUBLIC);
    }
    /** The screen going off, coming on and being unlocked. Android sends these only to a receiver registered while running. */
    static IntentFilter screen() {
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_SCREEN_ON);
        f.addAction(Intent.ACTION_USER_PRESENT);
        return f;
    }
}
