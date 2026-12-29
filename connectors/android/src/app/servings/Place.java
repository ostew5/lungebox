package app.servings;

import android.content.Context;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import java.util.List;

/** One look at where the phone is. Listens for up to 15 seconds, answers once, then stops. Call from the main thread with permission granted. */
class Place implements LocationListener {
    interface Answer { void place(String status, Location at); }

    static final int GOOD_ENOUGH = 50, WAIT = 15000;
    static final long RECENT = 2 * 60000L;
    private final LocationManager manager;
    private final Answer answer;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable late = new Runnable() { @Override public void run() { finish(); } };
    private Location best;
    private boolean done;

    Place(Context c, Answer a) { manager = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE); answer = a; }

    void start() {
        int listening = 0;
        try {
            List<String> on = manager.getProviders(true);
            for (String p : new String[] {"fused", LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER}) {
                if (!on.contains(p)) continue;
                try {
                    Location l = manager.getLastKnownLocation(p);
                    if (l != null && (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1000000 < RECENT) better(l);
                    manager.requestLocationUpdates(p, 0, 0, this, Looper.getMainLooper());
                    listening++;
                } catch (SecurityException | IllegalArgumentException e) { /* this one isn't available, try the next */ }
            }
        } catch (RuntimeException e) { /* no location hardware */ }
        if (listening == 0 && best == null) { end("off"); return; }
        if (best != null && best.getAccuracy() <= GOOD_ENOUGH) { finish(); return; }
        handler.postDelayed(late, WAIT);
    }

    private void better(Location l) { if (l.hasAccuracy() && (best == null || l.getAccuracy() < best.getAccuracy())) best = l; }

    void finish() { end(best == null ? "none" : "ok"); }

    private void end(String status) {
        if (done) return;
        done = true;
        handler.removeCallbacks(late);
        try { manager.removeUpdates(this); } catch (RuntimeException e) { /* never started */ }
        answer.place(status, best);
    }

    @Override public void onLocationChanged(Location l) { if (done) return; better(l); if (best != null && best.getAccuracy() <= GOOD_ENOUGH) finish(); }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }
    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
}
