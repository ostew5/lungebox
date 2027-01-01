package app.servings;

import android.app.Activity;
import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Typeface;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkRequest;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/** The Android connector: the shared app (core/ and ui/) in a WebView, with a native camera screen that opens over it. See core/connector.js for the contract. Also files, key storage and API calls. */
public class MainActivity extends Activity implements Cam.Listener, CaptureScreen.Actions {
    private static final String ORIGIN = "https://servings.invalid/";
    private static final int GALLERY = 2, EXPORT = 3, PERMISSION = 4, SPEECH = 5, IMPORT = 6, NOTIFY = 8, PLACE = 9;
    static final int HEALTH = 7, MIC = 10, BAR = 11, BARS = 12;
    private Place looking;
    private static final int MAX_EDGE = 2048;
    private static final long AWAY = 5 * 60 * 1000;
    /** The app's own pages. The camera opens over them. */
    private static final List<String> PAGES = Arrays.asList("train", "eat", "sleep");
    private static boolean known(String name) { return "camera".equals(name) || "me".equals(name) || PAGES.contains(name); }

    private WebView web;
    private FrameLayout stage;
    private CaptureScreen capture;
    private String composedFrom = "train";
    private Cam cam;
    private KeyVault vault;
    Health health;
    private final Extras extras = new Extras(this);
    long healthAsked, micAsked, barAsked;
    int healthHad;
    private SharedPreferences prefs;
    private File data, photos;
    private byte[] exportData;
    private JSONArray exportPhotos;   // the photos that go with it, for a backup. null for any other file
    /** The live screen, if there is one, for the workout service to tell about logged sets. */
    static MainActivity current;
    static volatile boolean inFront;
    /** What is showing, and the page the camera goes back to. */
    private volatile String tab = "train", page = "train";
    volatile boolean resumed;
    private boolean dictateToWeb, loaded;
    private String waiting;
    private long leftAt;
    final ExecutorService io = Executors.newFixedThreadPool(3);
    private ConnectivityManager.NetworkCallback online;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        saveCrashes();
        current = this;
        vault = new KeyVault(this);
        health = new Health(this);
        prefs = getSharedPreferences("app", MODE_PRIVATE);
        data = new File(getFilesDir(), "data");
        photos = new File(getFilesDir(), "photos");
        data.mkdirs();
        photos.mkdirs();

        Typeface medium = Typeface.createFromAsset(getAssets(), "figtree-500.ttf");
        Typeface semi = Typeface.createFromAsset(getAssets(), "figtree-600.ttf");
        final LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.BLACK);
        stage = new FrameLayout(this);
        capture = new CaptureScreen(this, medium, semi, this);
        capture.assist(vault.any()); // a first guess: the app says for sure once it has loaded
        stage.addView(capture, new FrameLayout.LayoutParams(-1, -1));
        root.addView(stage, new LinearLayout.LayoutParams(-1, 0, 1));
        Stage.show(this, root);
        cam = new Cam(this, capture.texture, this);

        if (state != null) {
            ArrayList<String> kept = state.getStringArrayList("photos");
            capture.setMode(state.getBoolean("ask"));
            if (state.getString("from") != null) composedFrom = state.getString("from");
            if (state.getString("tag") != null) capture.compose(state.getString("tagTitle"), state.getString("tagDetail"), state.getString("tag"), state.getString("tagHint"), state.getString("tagButton"));
            if (kept != null) for (String id : kept) capture.add(id, thumb(id));
        }
        boolean again = (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0; // reopened from recents, so an old widget tap is spent
        String from = state == null && !again ? getIntent().getStringExtra("tab") : null; // opened from a widget
        if (state != null) page = pageOf(state.getString("page"));
        String start = from != null ? from : state != null ? state.getString("tab", "train") : "train";
        if (!known(start)) start = "train"; // saved by a version with other tabs
        show(start);
        begin(state == null && !again ? getIntent() : null);
        // The WebView doesn't notice the connection coming back, so it's told.
        online = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) { js("window.onOnline&&onOnline()"); }
        };
        ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).registerNetworkCallback(new NetworkRequest.Builder().build(), online);
        // Normally the first camera frame triggers this; the timer covers a missing or refused camera.
        stage.postDelayed(new Runnable() { @Override public void run() { loadWeb(); } }, 1200);
    }

    private boolean training() { return WorkoutService.saved(this) != null; }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String to = i.getStringExtra("tab");
        if (to != null && known(to)) { leftAt = 0; if ("camera".equals(to)) capture.setMode(false); show(to); begin(i); return; }
        if (!i.getBooleanExtra("workout", false)) return;
        leftAt = 0;
        show("train");
        js("window.onWorkoutOpen&&onWorkoutOpen()");
    }

    /** Something a widget asked the app to start: a routine, or the morning check-in. */
    private void begin(Intent i) { String s = i == null ? null : i.getStringExtra("start"); if (s != null && !s.isEmpty()) later("window.onStart&&onStart(" + JSONObject.quote(s) + ")"); }
    /** Runs once the shared app has loaded. */
    private void later(String code) { if (loaded) js(code); else { waiting = code; loadWeb(); } }
    /** Called by a widget when it logged something. */
    void queued() { js("window.onQueue&&onQueue()"); }
    /** Called by the workout service when a set is logged from its notification. */
    void logged() { js("window.onLogged&&onLogged()"); }

    /** "me" is what widgets and older versions call the page with the day's food. */
    private static String pageOf(String name) { return "me".equals(name) ? "eat" : PAGES.contains(name) ? name : "train"; }

    private void show(String to) {
        boolean camera = "camera".equals(to);
        String name = camera ? to : pageOf(to);
        tab = name;
        if (!camera) page = name;
        View focus = getCurrentFocus();
        if (focus != null) ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(focus.getWindowToken(), 0);
        if (!camera) { capture.dropAside(); loadWeb(); }
        if (web != null) web.setVisibility(camera ? View.INVISIBLE : View.VISIBLE);
        capture.setVisibility(camera ? View.VISIBLE : View.INVISIBLE);
        if (!camera) js("window.onTab&&onTab(" + JSONObject.quote(name) + ")");
        else { capture.running(WorkoutService.now(this)); js("window.onCapture&&onCapture()"); }
        updateCamera();
    }

    private void updateCamera() {
        boolean want = resumed && "camera".equals(tab);
        if (want && !cam.allowed()) {
            capture.show("Tap to allow the camera.\n\nYou can also use the gallery or type what you ate.");
            if (!prefs.getBoolean("asked", false)) askCamera();
        } else if (want) {
            capture.show(null);
            cam.start();
        } else {
            cam.stop();
            capture.setTorch(false);
            capture.busy(-99); // a shot cut off by leaving never reports back
        }
    }

    @Override public void askCamera() {
        if (cam.allowed()) { updateCamera(); return; }
        if (prefs.getBoolean("asked", false) && !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) {
            open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())), 0);
            return;
        }
        prefs.edit().putBoolean("asked", true).apply();
        requestPermissions(new String[] {Manifest.permission.CAMERA}, PERMISSION);
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code == NOTIFY) { WorkoutService.refresh(this); return; }
        if (code == PLACE) { if (mayLocate()) look(); else tellPlace("denied", null); return; }
        if (code == MIC) {
            if (!SleepRecorder.allowed(this) && System.currentTimeMillis() - micAsked < 700) open(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())), 0); // refused twice before, so Android showed nothing
            js("window.onMic&&onMic()");
            return;
        }
        if (code == BAR) {
            if (!BarTest.allowed(this) && System.currentTimeMillis() - barAsked < 700) open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())), 0);
            js("window.onBar&&onBar()");
            return;
        }
        if (code != HEALTH) { updateCamera(); return; }
        // Android answers at once, without showing anything, after two refusals. Then only its settings can turn this on.
        if (health.allowed() <= healthHad && System.currentTimeMillis() - healthAsked < 700)
            open(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS"), 0);
        tellHealth(null);
    }

    private boolean mayLocate() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    private void look() {
        if (looking != null) return;
        looking = new Place(this, new Place.Answer() { @Override public void place(String status, android.location.Location at) { looking = null; tellPlace(status, at); } });
        looking.start();
    }

    private void tellPlace(String status, android.location.Location at) {
        String json = at == null ? "null" : JSONObject.quote("{\"lat\":" + at.getLatitude() + ",\"lon\":" + at.getLongitude() + ",\"acc\":" + Math.round(at.getAccuracy()) + "}");
        js("window.onPlace&&onPlace(" + JSONObject.quote(status) + "," + json + ")");
    }

    /** The night screen: stays on, as dim as the phone goes, until it's put away. */
    void night(final boolean on) {
        SleepRecorder.nightShown = on;
        runOnUiThread(new Runnable() { @Override public void run() {
            android.view.WindowManager.LayoutParams p = getWindow().getAttributes();
            if (on) p.flags |= android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON; else p.flags &= ~android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
            p.screenBrightness = on ? 0.01f : android.view.WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
            getWindow().setAttributes(p);
        } });
    }
    /** Keeps the screen on, at its usual brightness. */
    void stayOn(final boolean on) {
        runOnUiThread(new Runnable() { @Override public void run() {
            if (on) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } });
    }
    void tellSleep(String json) { js("window.onSleep&&onSleep(" + (json == null ? "null" : JSONObject.quote(json)) + ")"); }

    void tellTime(String time) { js("window.onTime&&onTime(" + JSONObject.quote(time) + ")"); }

    void tellHealth(String json) {
        js("window.onHealth&&onHealth(" + JSONObject.quote(health.status()) + "," + (json == null ? "null" : JSONObject.quote(json)) + ")");
    }

    private void loadWeb() {
        if (web != null || isDestroyed()) return;
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom(100);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "Native");
        extras.attach(web);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return serve(r.getUrl());
            }
            @Override public void onPageFinished(WebView v, String url) {
                loaded = true;
                if (waiting != null) { String w = waiting; waiting = null; js(w); }
            }
            @SuppressWarnings("deprecation")
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("https://")) open(new Intent(Intent.ACTION_VIEW, Uri.parse(url)), 0);
                return true;
            }
        });
        web.setVisibility("camera".equals(tab) ? View.INVISIBLE : View.VISIBLE);
        stage.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.loadUrl(ORIGIN + "index.html");
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = inFront = true;
        SleepRecorder.away = false;
        WorkoutService.opened(this);
        if (leftAt > 0 && System.currentTimeMillis() - leftAt > AWAY && !training() && "camera".equals(tab) && capture.idle()) show("train");
        else updateCamera();
        leftAt = 0;
        js("window.onResumeApp&&onResumeApp()");
    }

    /** Once the app is out of sight, so a home screen that redraws isn't seen doing it. Not while something is being recorded, in case a phone closes the app over it. */
    @Override protected void onStop() {
        super.onStop();
        if (!wiped && !training() && !SleepRecorder.running()) Icons.settle(this);
    }

    @Override protected void onPause() {
        super.onPause();
        resumed = inFront = false;
        leftAt = System.currentTimeMillis();
        if (looking != null) looking.finish();  // never looks while the app is away
        SleepRecorder.listen(this, false);
        SleepRecorder.left(this);
        BarTest.halt(); Hold.stop(); stayOn(false); // the camera is only ever used while the app is in front
        updateCamera();
    }

    @Override protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        b.putStringArrayList("photos", capture.photos);
        b.putString("tab", tab);
        b.putString("page", page);
        b.putBoolean("ask", capture.asking());
        b.putString("tag", capture.tag);
        b.putString("from", composedFrom);
        b.putString("tagTitle", capture.tagTitle.getText().toString());
        b.putString("tagHint", capture.tagHint);
        b.putString("tagButton", capture.tagButton);
        b.putString("tagDetail", capture.tagDetail.getText().toString());
    }

    @Override protected void onDestroy() {
        if (current == this) current = null;
        if (online != null) ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).unregisterNetworkCallback(online);
        cam.destroy();
        io.shutdown();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    /** A photo for a machine or a workout was called off: back to where it was asked for, with the same screen open. */
    @Override public void cancel() {
        capture.dropAside();
        js("window.onComposeCancel&&onComposeCancel()");
        show(composedFrom);
    }

    @Override public void onBackPressed() {
        if ("camera".equals(tab) && capture.aside()) { cancel(); return; }
        if ("camera".equals(tab)) { show(page); return; }
        if (web == null) { moveTaskToBack(true); return; }
        web.evaluateJavascript("!!(window.onBack&&onBack())", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                if ("true".equals(handled)) return;
                moveTaskToBack(true);
            }
        });
    }

    /** Keeps the last crash so it can be read in Settings. */
    private void saveCrashes() {
        final Thread.UncaughtExceptionHandler old = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread t, Throwable e) {
                try {
                    StringWriter w = new StringWriter();
                    e.printStackTrace(new PrintWriter(w));
                    write(new File(getFilesDir(), "crash.txt"), w.toString().getBytes("UTF-8"));
                } catch (Throwable x) { /* nothing more to do */ }
                if (old != null) old.uncaughtException(t, e);
            }
        });
    }

    // ---- camera and capture screen ----

    @Override public void onFirstFrame() {
        stage.postDelayed(new Runnable() { @Override public void run() { loadWeb(); } }, 150);
    }

    @Override public void onShot(final byte[] jpeg) {
        io.execute(new Runnable() { @Override public void run() {
            File t = null;
            try {
                t = File.createTempFile("shot", ".jpg", getCacheDir());
                write(t, jpeg);
                importPhoto(t);
            } catch (Throwable e) { toast("Couldn't save that photo"); } finally { if (t != null) t.delete(); }
            busy(-1);
        } });
    }

    @Override public void onCameraError(final String m) {
        runOnUiThread(new Runnable() { @Override public void run() {
            if (m.startsWith("The camera is unavailable")) capture.show(m); else toast(m);
            capture.busy(-1);
        } });
    }

    private void busy(final int n) {
        runOnUiThread(new Runnable() { @Override public void run() { capture.busy(n); } });
    }

    @Override public void shoot() { cam.shoot(); }
    @Override public void torch(boolean on) { cam.setTorch(on); }
    @Override public void face(boolean front) { cam.face(front); }
    /** Meals to repeat are picked in the shared app. If it is still loading, it is told once it's ready. */
    @Override public void resume() {
        show("train");
        later("window.onWorkoutOpen&&onWorkoutOpen()");
    }
    @Override public void again() {
        show("eat");
        later("window.onAgain&&onAgain()");
    }

    /** Closed without logging. Anything taken or typed stays for next time. */
    @Override public void close() { show(page); }

    @Override public void gallery() {
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.setType("image/*");
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        open(i, GALLERY);
    }

    @Override public void dictate() { listen(false); }

    /** Uses the phone's own speech screen, so this app never needs microphone access. */
    private void listen(boolean toWeb) {
        dictateToWeb = toWeb;
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "What did you eat, and how much?");
        open(i, SPEECH);
    }

    @Override public void removed(String id) {
        try { photo(id).delete(); } catch (IOException e) { /* already gone */ }
    }

    /** Saved to disk first, so an entry survives even if the diary hasn't loaded yet. */
    @Override public void log(ArrayList<String> ids, String note, boolean ask, String tag, int ago) {
        synchronized (prefs) {
            try {
                JSONArray q = new JSONArray(prefs.getString("queue", "[]"));
                q.put(new JSONObject().put("photos", new JSONArray(ids)).put("note", note).put("ask", ask).put("at", System.currentTimeMillis()).put("tag", tag).put("ago", ago)); // a null tag is left out
                prefs.edit().putString("queue", q.toString()).commit();
            } catch (org.json.JSONException e) { toast("Couldn't save that entry"); return; }
        }
        show("eat");
        js("window.onQueue&&onQueue()");
    }

    @Override public void typed(String text) {
        loadWeb();
        js("window.onTyped&&onTyped(" + JSONObject.quote(text) + ")");
    }

    /** Over to the food list. The note and photos stay on the capture screen until something is saved from it. */
    @Override public void find(String text, String pick, ArrayList<String> photos, boolean ask, int ago) {
        show("eat");
        later("window.onFind&&onFind(" + JSONObject.quote(text) + "," + JSONObject.quote(pick) + "," + JSONObject.quote(new JSONArray(photos).toString()) + "," + ask + "," + ago + ")");
    }

    private Bitmap thumb(String id) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 8;
            return BitmapFactory.decodeFile(photo(id).getPath(), o);
        } catch (IOException e) { return null; }
    }

    /** Serves the bundled UI and saved photos. Everything else is refused, so the page has no network access. */
    private WebResourceResponse serve(Uri u) {
        try {
            if ("servings.invalid".equals(u.getHost())) {
                String p = u.getPath().substring(1);
                if (p.startsWith("thumb/"))
                    return new WebResourceResponse("image/jpeg", null, new FileInputStream(small(p.substring(6))));
                if (p.startsWith("photo/"))
                    return new WebResourceResponse("image/jpeg", null, new FileInputStream(photo(p.substring(6))));
                String type = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript"
                        : p.endsWith(".css") ? "text/css" : "font/woff2";
                return new WebResourceResponse(type, "utf-8", getAssets().open(p));
            }
        } catch (IOException e) { /* falls through to 404 */ }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }

    private File photo(String id) throws IOException {
        if (!id.matches("[a-f0-9-]{36}")) throw new IOException("bad photo id");
        return new File(photos, id + ".jpg");
    }

    /** A 480 px copy for lists and the grid, made once and kept in the cache. */
    private File small(String id) throws IOException {
        File src = photo(id), dir = new File(getCacheDir(), "small"), out = new File(dir, id + ".jpg");
        if (out.exists()) return out;
        dir.mkdirs();
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inSampleSize = 4;
        Bitmap b = BitmapFactory.decodeFile(src.getPath(), o);
        if (b == null) return src;
        File t = File.createTempFile("small", ".tmp", dir);
        FileOutputStream f = new FileOutputStream(t);
        try { b.compress(Bitmap.CompressFormat.JPEG, 85, f); } finally { f.close(); }
        return t.renameTo(out) ? out : src;
    }

    private File dataFile(String name) {
        if (!name.matches("[a-z0-9-]{1,40}")) throw new IllegalArgumentException("bad name");
        return new File(data, name + ".json");
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() {
            @Override public void run() { if (web != null && !isDestroyed()) web.evaluateJavascript(code, null); }
        });
    }

    private void toast(final String s) {
        runOnUiThread(new Runnable() {
            @Override public void run() { Toast.makeText(MainActivity.this, s, Toast.LENGTH_LONG).show(); }
        });
    }

    void open(final Intent i, final int code) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    if (code == 0) startActivity(i); else startActivityForResult(i, code);
                } catch (ActivityNotFoundException e) {
                    toast("No app on this phone can do that");
                }
            }
        });
    }

    @Override protected void onActivityResult(final int code, int result, final Intent in) {
        if (result != RESULT_OK || in == null) return;
        if (code == SPEECH) {
            ArrayList<String> said = in.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (said == null || said.isEmpty()) return;
            if (dictateToWeb) js("window.onDictate&&onDictate(" + JSONObject.quote(said.get(0)) + ")");
            else capture.dictated(said.get(0));
            return;
        }
        io.execute(new Runnable() {
            @Override public void run() {
                try {
                    if (code == EXPORT) {
                        final JSONArray ids = exportPhotos;
                        if (ids != null && ids.length() > 20) toast("Saving. Keep the app open");
                        OutputStream o = getContentResolver().openOutputStream(in.getData(), "wt");
                        try { if (ids == null) o.write(exportData); else Backup.write(o, exportData, ids, photos); } finally { o.close(); }
                        toast(ids == null ? "Exported" : "Backup saved");
                        return;
                    }
                    if (code == BARS) {
                        toast("Saving. Keep the app open");
                        OutputStream o = getContentResolver().openOutputStream(in.getData(), "wt");
                        try { BarTest.zip(MainActivity.this, o); } finally { o.close(); }
                        toast("Recordings saved");
                        return;
                    }
                    if (code == IMPORT) {
                        InputStream is = getContentResolver().openInputStream(in.getData());
                        try {
                            Backup b = Backup.read(is, photos);
                            if (b.big) toast("There isn't room on this phone, so nothing was brought in");
                            else if (b.text == null) toast("That file isn't a Lungebox backup");
                            else js("window.onImport&&onImport(" + JSONObject.quote(b.text) + "," + JSONObject.quote(new JSONArray(b.came).toString()) + ")");
                        } finally { is.close(); }
                        return;
                    }
                    List<Uri> uris = new ArrayList<Uri>();
                    ClipData clip = in.getClipData();
                    if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
                    else if (in.getData() != null) uris.add(in.getData());
                    for (Uri u : uris) {
                        File tmp = File.createTempFile("pick", ".img", getCacheDir());
                        try {
                            InputStream is = getContentResolver().openInputStream(u);
                            try { write(tmp, read(is)); } finally { is.close(); }
                            importPhoto(tmp);
                        } finally { tmp.delete(); }
                    }
                } catch (Throwable e) {
                    // Half a backup would look like a whole one, so it doesn't stay.
                    if (code == EXPORT || code == BARS) try { android.provider.DocumentsContract.deleteDocument(getContentResolver(), in.getData()); } catch (Exception x) { /* wherever it was saved can't delete */ }
                    toast(code == EXPORT || code == BARS ? "Couldn't save that file" : code == IMPORT ? "Couldn't read that file, so nothing was brought in" : "Couldn't read that photo");
                }
            }
        });
    }

    /** Shrinks, turns upright and stores a photo. Re-encoding also drops its location data. */
    private void importPhoto(File src) throws IOException {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(src.getPath(), o);
        int edge = Math.max(o.outWidth, o.outHeight);
        if (edge <= 0) throw new IOException("not an image");
        o.inJustDecodeBounds = false;
        o.inSampleSize = 1;
        while (edge / (o.inSampleSize * 2) >= MAX_EDGE) o.inSampleSize *= 2;
        Bitmap b = BitmapFactory.decodeFile(src.getPath(), o);
        if (b == null) throw new IOException("not an image");
        Matrix m = new Matrix();
        float s = Math.min(1f, (float) MAX_EDGE / Math.max(b.getWidth(), b.getHeight()));
        m.postScale(s, s);
        int turn = 0;
        try {
            int e = new ExifInterface(src.getPath()).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
            turn = e == 6 ? 90 : e == 3 ? 180 : e == 8 ? 270 : 0;
        } catch (IOException e) { /* no EXIF */ }
        m.postRotate(turn);
        b = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
        final String id = UUID.randomUUID().toString();
        FileOutputStream f = new FileOutputStream(photo(id));
        try { b.compress(Bitmap.CompressFormat.JPEG, 88, f); } finally { f.close(); }
        final Bitmap small = thumb(id);
        runOnUiThread(new Runnable() { @Override public void run() { capture.add(id, small); } });
    }

    static byte[] read(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        for (int n; (n = in.read(buf)) > 0; ) o.write(buf, 0, n);
        return o.toByteArray();
    }

    static byte[] read(File f) throws IOException {
        InputStream in = new FileInputStream(f);
        try { return read(in); } finally { in.close(); }
    }

    private static void write(File f, byte[] b) throws IOException {
        FileOutputStream o = new FileOutputStream(f);
        try { o.write(b); o.getFD().sync(); } finally { o.close(); }
    }

    /** Swaps "photo-base64:ID" and "photo-dataurl:ID" strings anywhere in the request for the pictures themselves. */
    private Object fillPhotos(Object x) throws Exception {
        if (x instanceof String) {
            java.util.regex.Matcher m = PHOTO.matcher((String) x);
            if (!m.matches()) return x;
            return ("dataurl".equals(m.group(1)) ? "data:image/jpeg;base64," : "") + Base64.encodeToString(read(photo(m.group(2))), Base64.NO_WRAP);
        }
        if (x instanceof JSONArray) { JSONArray a = (JSONArray) x; for (int i = 0; i < a.length(); i++) a.put(i, fillPhotos(a.get(i))); }
        if (x instanceof JSONObject) {
            JSONObject o = (JSONObject) x;
            List<String> names = new ArrayList<String>();
            for (java.util.Iterator<String> i = o.keys(); i.hasNext(); ) names.add(i.next());
            for (String n : names) o.put(n, fillPhotos(o.get(n)));
        }
        return x;
    }
    private static final java.util.regex.Pattern PHOTO = java.util.regex.Pattern.compile("photo-(base64|dataurl):([a-f0-9-]{36})");
    /** Plain http only to this phone or the local network. The same rule as isLocalHost in core/providers.js. */
    private static final String LOCAL = "(?i)localhost|\\[::1\\]|127\\.\\d+\\.\\d+\\.\\d+|10\\.\\d+\\.\\d+\\.\\d+|192\\.168\\.\\d+\\.\\d+|172\\.(1[6-9]|2\\d|3[01])\\.\\d+\\.\\d+|100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])\\.\\d+\\.\\d+|[a-z0-9-]+\\.local";

    private void callApi(String id, String json) {
        int status = 0;
        String out;
        HttpURLConnection c = null;
        try {
            JSONObject req = new JSONObject(json), body = req.optJSONObject("body"), headers = req.getJSONObject("headers"), auth = req.optJSONObject("auth");
            URL url = new URL(req.getString("url"));
            boolean secure = "https".equals(url.getProtocol());
            if (!secure && !("http".equals(url.getProtocol()) && url.getHost().matches(LOCAL))) throw new IOException("Use https unless the server is on your own network");
            String origin = url.getProtocol() + "://" + url.getHost().toLowerCase(java.util.Locale.ROOT) + (url.getPort() == -1 || url.getPort() == url.getDefaultPort() ? "" : ":" + url.getPort());
            String key = auth == null ? null : vault.get(auth.getString("key"), origin);
            if (auth != null && key == null) throw new IOException("nokey");
            c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false); // a redirect could carry the key somewhere else
            c.setRequestMethod(req.optString("method", "POST"));
            c.setConnectTimeout(20000);
            c.setReadTimeout(240000);
            for (java.util.Iterator<String> i = headers.keys(); i.hasNext(); ) {
                String h = i.next();
                c.setRequestProperty(h, headers.getString(h));
            }
            if (key != null) c.setRequestProperty(auth.getString("header"), auth.getString("prefix") + key);
            if (body != null) {
            c.setDoOutput(true);
            byte[] b = fillPhotos(body).toString().getBytes("UTF-8");
            c.setFixedLengthStreamingMode(b.length);
            OutputStream o = c.getOutputStream();
            o.write(b);
            o.close();
            }
            status = c.getResponseCode();
            InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream();
            out = in == null ? "" : new String(read(in), "UTF-8");
        } catch (java.net.UnknownHostException e) {
            status = 0;
            out = "offline";
        } catch (java.net.ConnectException e) {
            status = 0;
            out = "Couldn't reach that server";
        } catch (java.net.SocketTimeoutException e) {
            status = 0;
            out = "timeout";
        } catch (Exception e) {
            status = 0;
            out = e.getMessage() == null ? "Something went wrong" : e.getMessage();
        } finally {
            if (c != null) c.disconnect();
        }
        js("onApi(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(out) + ")");
    }

    private volatile boolean wiped;

    private final class Bridge {
        @JavascriptInterface public void wipe() {
            wiped = true;
            runOnUiThread(new Runnable() { @Override public void run() { WipeActivity.begin(MainActivity.this); } });
        }

        @JavascriptInterface public String read(String name) {
            try {
                File f = dataFile(name);
                return f.exists() ? new String(MainActivity.read(f), "UTF-8") : null;
            } catch (IOException e) { return null; }
        }

        @JavascriptInterface public synchronized boolean write(String name, String json) {
            if (wiped) return false;
            try {
                File f = dataFile(name), t = new File(data, name + ".tmp");
                MainActivity.write(t, json.getBytes("UTF-8"));
                return t.renameTo(f);
            } catch (IOException e) { return false; }
        }

        @JavascriptInterface public String list() {
            JSONArray a = new JSONArray();
            String[] names = data.list();
            if (names != null) {
                Arrays.sort(names);
                for (String n : names) if (n.endsWith(".json")) a.put(n.substring(0, n.length() - 5));
            }
            return a.toString();
        }

        @JavascriptInterface public boolean hasKey(String id) { return vault.has(id); }

        @JavascriptInterface public boolean setKey(String id, String k, String origin) {
            try { vault.set(id, k.trim(), origin); return true; } catch (Exception e) { return false; }
        }

        @JavascriptInterface public void locate() {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (mayLocate()) look();
                else requestPermissions(new String[] {Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, PLACE);
            } });
        }

        @JavascriptInterface public void assist(final boolean on) {
            runOnUiThread(new Runnable() { @Override public void run() { capture.assist(on); } });
        }

        @JavascriptInterface public void matches(final String json) {
            runOnUiThread(new Runnable() { @Override public void run() {
                try { capture.matches(new JSONArray(json)); } catch (org.json.JSONException e) { /* nothing to offer */ }
            } });
        }

        @JavascriptInterface public void used() {
            runOnUiThread(new Runnable() { @Override public void run() { capture.used(); } });
        }

        @JavascriptInterface public String country() { return java.util.Locale.getDefault().getCountry(); }

        @JavascriptInterface public String takeQueue() {
            synchronized (prefs) {
                String q = prefs.getString("queue", "[]");
                prefs.edit().remove("queue").commit();
                return q;
            }
        }

        @JavascriptInterface public boolean hasPhoto(String id) {
            try { return photo(id).exists(); } catch (IOException e) { return false; }
        }

        @JavascriptInterface public void dictate() {
            runOnUiThread(new Runnable() { @Override public void run() { listen(true); } });
        }

        @JavascriptInterface public void restore() {
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.setType("*/*"); // some file apps don't recognise .json
            i.addCategory(Intent.CATEGORY_OPENABLE);
            open(i, IMPORT);
        }

        @JavascriptInterface public String tab() { return page; }

        @JavascriptInterface public void lit(final String name) {
            runOnUiThread(new Runnable() { @Override public void run() { if (!"camera".equals(tab) && PAGES.contains(name)) tab = page = name; } });
        }
        @JavascriptInterface public void tabBar(final boolean show) {
            // The pages carry their own.
        }
        @JavascriptInterface public void go(final String name) {
            runOnUiThread(new Runnable() { @Override public void run() { show(name); } });
        }

        /** Opens the camera ready for fridge photos. */
        @JavascriptInterface public void ask() {
            runOnUiThread(new Runnable() { @Override public void run() { capture.setMode(true); show("camera"); } });
        }

        /** Opens the camera to log a suggestion. */
        @JavascriptInterface public void compose(final String title, final String detail, final String tag, final String hint, final String button) {
            runOnUiThread(new Runnable() { @Override public void run() { if (!"camera".equals(tab)) composedFrom = tab; capture.compose(title, detail, tag, hint, button); show("camera"); } });
        }

        @JavascriptInterface public void workout(final String json) {
            runOnUiThread(new Runnable() { @Override public void run() {
                boolean on = WorkoutService.update(MainActivity.this, json);
                capture.running(WorkoutService.now(MainActivity.this));
                if (!on) return;
                // Android 13 and later ask before an app may show notifications. Asked once, when the first workout starts.
                if (android.os.Build.VERSION.SDK_INT >= 33 && !prefs.getBoolean("notify", false) && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    prefs.edit().putBoolean("notify", true).apply();
                    requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, NOTIFY);
                }
            } });
        }

        @JavascriptInterface public String crash() {
            try { return new String(MainActivity.read(new File(getFilesDir(), "crash.txt")), "UTF-8"); }
            catch (IOException e) { return null; }
        }

        @JavascriptInterface public void deletePhoto(String id) {
            try { photo(id).delete(); } catch (IOException e) { /* already gone */ }
        }

        @JavascriptInterface public void api(final String id, final String body) {
            io.execute(new Runnable() { @Override public void run() { callApi(id, body); } });
        }

        @JavascriptInterface public void backup(String name, String json, String ids) {
            try { save(name, "application/zip", json.getBytes("UTF-8"), new JSONArray(ids)); } catch (Exception e) { toast("Couldn't make the backup"); }
        }

        @JavascriptInterface public void exportFile(String name, String type, String base64) { save(name, type, Base64.decode(base64, Base64.DEFAULT), null); }

        private void save(String name, String type, byte[] bytes, JSONArray photos) {
            exportData = bytes;
            exportPhotos = photos;
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.setType(type);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.putExtra(Intent.EXTRA_TITLE, name);
            open(i, EXPORT);
        }
    }
}
