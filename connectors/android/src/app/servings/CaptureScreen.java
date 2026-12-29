package app.servings;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;

/** First screen: live camera, photos so far, a note, and Log it. Views only; MainActivity does the work. */
final class CaptureScreen extends LinearLayout {
    interface Actions {
        void shoot();
        void gallery();
        void dictate();
        void torch(boolean on);
        void face(boolean front);
        void again();
        void resume();
        void log(ArrayList<String> photos, String note, boolean ask, String tag, int ago);
        void removed(String id);
        void askCamera();
        void typed(String text);
        void find(String text, String pick, ArrayList<String> photos, boolean ask, int ago);
        void cancel();
    }

    static final int CARD = 0xFF1C1C1E, BLUE = 0xFF0088FF, GREY = 0xFF98989F;
    final TextureView texture;
    final EditText note;
    private ImageView search;
    final ArrayList<String> photos = new ArrayList<String>();
    private final Actions actions;
    private final Typeface medium, semi;
    private final FrameLayout frame;
    private final TextView message, log;
    private final LinearLayout thumbs, top;
    private final HorizontalScrollView strip;
    private final View shutter, blink;
    private final ImageView torch;
    private final TextView food, fridge;
    final TextView tagTitle, tagDetail;
    String tagHint, tagButton;
    private final LinearLayout tagRow;
    String tag;
    private boolean torchOn, front, ask, ai = true;
    private final LinearLayout found;
    private int saving;

    CaptureScreen(Context c, Typeface medium, Typeface semi, Actions a) {
        super(c);
        this.medium = medium;
        this.semi = semi;
        actions = a;
        setOrientation(VERTICAL);
        setBackgroundColor(Color.BLACK);
        setPadding(dp(16), dp(8), dp(16), dp(10));

        top = new LinearLayout(c);
        top.setGravity(Gravity.CENTER_VERTICAL);
        food = pill("Log food", false);
        fridge = pill("What to eat", true);
        top.addView(food, new LayoutParams(-2, dp(44)));
        LayoutParams gap = new LayoutParams(-2, dp(44));
        gap.leftMargin = dp(8);
        top.addView(fridge, gap);
        TextView repeat = pill("Repeat", false);
        repeat.setBackground(round(CARD, 22));
        repeat.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.again(); } });
        LayoutParams gap2 = new LayoutParams(-2, dp(44));
        gap2.leftMargin = dp(8);
        top.addView(repeat, gap2);
        top.setMinimumHeight(dp(48));
        addView(top);

        // A workout in progress stays in reach here too.
        going = text("", 16, Color.WHITE, semi);
        going.setGravity(Gravity.CENTER_VERTICAL);
        going.setPadding(dp(16), 0, dp(16), 0);
        going.setSingleLine();
        going.setEllipsize(android.text.TextUtils.TruncateAt.END);
        going.setBackground(round(0xFF0F3A63, 12));
        going.setVisibility(GONE);
        going.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.resume(); } });
        addView(going, new LayoutParams(-1, dp(48)));

        frame = new FrameLayout(c);
        frame.setBackground(round(CARD, 12));
        frame.setClipToOutline(true);
        frame.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), dp(12)); }
        });
        texture = new TextureView(c);
        frame.addView(texture, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        message = text("", 16, GREY, medium);
        message.setGravity(Gravity.CENTER);
        message.setPadding(dp(32), dp(16), dp(32), dp(16));
        message.setBackgroundColor(CARD);
        message.setVisibility(GONE);
        message.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.askCamera(); } });
        frame.addView(message, new FrameLayout.LayoutParams(-1, -1));
        LinearLayout tools = new LinearLayout(c);
        tools.setOrientation(VERTICAL);
        ImageView flip = icon(R.drawable.ic_flip, "Switch camera");
        flip.setBackground(round(0x73000000, 24));
        flip.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { setFront(!front); } });
        tools.addView(flip, new LayoutParams(dp(48), dp(48)));
        torch = icon(R.drawable.ic_torch, "Torch");
        torch.setBackground(round(0x73000000, 24));
        torch.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { setTorch(!torchOn); actions.torch(torchOn); } });
        tools.addView(torch, margin(new LayoutParams(dp(48), dp(48)), 8));
        FrameLayout.LayoutParams corner = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.END);
        corner.setMargins(0, dp(8), dp(8), 0);
        blink = new View(c);
        blink.setBackgroundColor(Color.WHITE);
        blink.setAlpha(0);
        frame.addView(blink, new FrameLayout.LayoutParams(-1, -1));
        frame.addView(tools, corner);
        // Fill the frame with the 3:4 portrait preview, cropping the overflow, so it never looks stretched.
        frame.addOnLayoutChangeListener(new OnLayoutChangeListener() {
            @Override public void onLayoutChange(View v, int l, int t, int r, int b, int a1, int a2, int a3, int a4) {
                int w = r - l, h = b - t;
                final int tw = Math.max(w, h * 3 / 4), th = Math.max(h, w * 4 / 3);
                ViewGroup.LayoutParams p = texture.getLayoutParams();
                if (p.width == tw && p.height == th) return;
                post(new Runnable() { @Override public void run() {
                    texture.setLayoutParams(new FrameLayout.LayoutParams(tw, th, Gravity.CENTER));
                } });
            }
        });
        addView(frame, margin(new LayoutParams(-1, 0, 1), 4));

        thumbs = new LinearLayout(c);
        strip = new HorizontalScrollView(c);
        strip.setHorizontalScrollBarEnabled(false);
        strip.addView(thumbs);
        strip.setVisibility(GONE);
        addView(strip, margin(new LayoutParams(-1, dp(60)), 10));

        // A suggestion being logged. Photos and a note are optional extras to it.
        tagRow = new LinearLayout(c);
        tagRow.setGravity(Gravity.CENTER_VERTICAL);
        tagRow.setBackground(round(0xFF0F3A63, 12));
        tagRow.setPadding(dp(16), dp(8), 0, dp(8));
        LinearLayout words = new LinearLayout(c);
        words.setOrientation(VERTICAL);
        tagTitle = text("", 16, Color.WHITE, semi);
        tagDetail = text("", 14, 0xFFB9D4EE, medium);
        tagDetail.setSingleLine();
        tagDetail.setEllipsize(android.text.TextUtils.TruncateAt.END);
        words.addView(tagTitle);
        words.addView(tagDetail);
        tagRow.addView(words, new LayoutParams(0, -2, 1));
        TextView drop = text("\u2715", 18, Color.WHITE, medium);
        drop.setGravity(Gravity.CENTER);
        drop.setContentDescription("Cancel this");
        drop.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { if (aside()) actions.cancel(); else compose(null, null, null, null, null); } });
        tagRow.addView(drop, new LayoutParams(dp(48), dp(44)));
        tagRow.setVisibility(GONE);
        addView(tagRow, margin(new LayoutParams(-1, -2), 10));

        // Foods and meals matching what's been typed.
        found = new LinearLayout(c);
        found.setOrientation(VERTICAL);
        found.setBackground(round(CARD, 12));
        found.setVisibility(GONE);
        addView(found, margin(new LayoutParams(-1, -2), 10));

        note = new EditText(c);
        note.setId(R.id.note);
        note.setTypeface(medium);
        note.setTextSize(16);
        note.setTextColor(Color.WHITE);
        note.setHintTextColor(GREY);
        note.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        note.setMaxLines(3);
        note.setBackground(null);
        note.setPadding(dp(16), dp(13), dp(4), dp(13));
        note.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) {
                refresh();
                if (ask || tag != null) clearFound();
                else actions.typed(s.toString());
            }
        });
        LinearLayout noteRow = new LinearLayout(c);
        noteRow.setBackground(round(CARD, 12));
        noteRow.setGravity(Gravity.CENTER_VERTICAL);
        day = text("", 14, GREY, medium);
        day.setGravity(Gravity.CENTER);
        day.setPadding(dp(12), 0, dp(4), 0);
        day.setSingleLine();
        day.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) {
            CharSequence[] days = new CharSequence[7];
            for (int i = 0; i < 7; i++) days[i] = dayName(i);
            new android.app.AlertDialog.Builder(getContext()).setTitle("Day eaten").setItems(days, new android.content.DialogInterface.OnClickListener() {
                @Override public void onClick(android.content.DialogInterface d, int which) { setDay(which); } }).show();
        } });
        setDay(0);
        noteRow.addView(day, new LayoutParams(-2, dp(50)));
        noteRow.addView(note, new LayoutParams(0, -2, 1));
        search = icon(R.drawable.ic_search, "Search the food list");
        search.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { find(""); } });
        noteRow.addView(search, new LayoutParams(dp(50), dp(50)));
        ImageView mic = icon(R.drawable.ic_mic, "Dictate a note");
        mic.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.dictate(); } });
        noteRow.addView(mic, new LayoutParams(dp(50), dp(50)));
        addView(noteRow, margin(new LayoutParams(-1, -2), 10));

        FrameLayout row = new FrameLayout(c);
        ImageView gallery = icon(R.drawable.ic_gallery, "Choose from gallery");
        gallery.setBackground(round(CARD, 24));
        gallery.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.gallery(); } });
        row.addView(gallery, new FrameLayout.LayoutParams(dp(48), dp(48), Gravity.START | Gravity.CENTER_VERTICAL));
        shutter = new View(c);
        shutter.setContentDescription("Take photo");
        GradientDrawable ring = round(Color.WHITE, 36);
        ring.setStroke(dp(5), 0xFF6E6E73);
        shutter.setBackground(ring);
        shutter.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) {
            busy(1);
            blink.setAlpha(0.7f);
            blink.animate().alpha(0).setDuration(180).start();
            actions.shoot();
        } });
        row.addView(shutter, new FrameLayout.LayoutParams(dp(72), dp(72), Gravity.CENTER));
        log = text("Log it", 16, Color.WHITE, semi);
        log.setGravity(Gravity.CENTER);
        log.setPadding(dp(20), 0, dp(20), 0);
        log.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) {
            if (!ai && tag == null) { find(""); return; }
            ArrayList<String> p = new ArrayList<String>(photos);
            String n = note.getText().toString().trim();
            boolean a = ask;
            String t = tag;
            int d = ago;
            used();
            actions.log(p, n, a, t, d);
        } });
        row.addView(log, new FrameLayout.LayoutParams(-2, dp(48), Gravity.END | Gravity.CENTER_VERTICAL));
        addView(row, margin(new LayoutParams(-1, dp(76)), 10));
        setMode(false);
    }

    private TextView pill(String s, final boolean mode) {
        TextView t = text(s, 15, Color.WHITE, medium);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(16), 0, dp(16), 0);
        t.setSingleLine();
        t.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { setMode(mode); } });
        return t;
    }

    boolean asking() { return ask; }

    /** How many days ago it was eaten. Today unless chosen. */
    private int ago;
    private TextView day;
    private static String dayName(int ago) {
        if (ago < 2) return ago == 0 ? "Today" : "Yesterday";
        java.util.Calendar c = java.util.Calendar.getInstance();
        c.add(java.util.Calendar.DATE, -ago);
        return new java.text.SimpleDateFormat("EEEE", java.util.Locale.ENGLISH).format(c.getTime());
    }
    private void setDay(int n) {
        ago = n;
        day.setText(dayName(n) + " \u25be");
        day.setContentDescription("Day eaten, " + dayName(n));
    }

    private TextView going;
    private long restUntil;
    private String workout;
    private final Runnable tick = new Runnable() { @Override public void run() {
        long left = (restUntil - System.currentTimeMillis() + 999) / 1000;
        going.setText("Resume " + workout + (left > 0 ? ", rest " + left / 60 + (left % 60 < 10 ? ":0" : ":") + left % 60 : ""));
        if (left > 0) postDelayed(this, 500);
    } };
    /** w is what WorkoutService.now gives: null when no workout is running. */
    void running(org.json.JSONObject w) {
        removeCallbacks(tick);
        going.setVisibility(w == null ? GONE : VISIBLE);
        if (w == null) return;
        workout = w.optString("title");
        restUntil = w.optLong("restUntil");
        tick.run();
    }

    /** Is there an AI service to read what's captured? Without one the button opens the food list. */
    void assist(boolean on) {
        if (ai == on) return;
        ai = on;
        setMode(ask);
    }

    private void find(String pick) {
        actions.find(note.getText().toString().trim(), pick, ask ? new ArrayList<String>() : new ArrayList<String>(photos), ask, ago);
    }

    /** Clears the note and photos, once they've been logged. */
    void used() {
        photos.clear();
        thumbs.removeAllViews();
        note.setText("");
        setDay(0);
        compose(null, null, null, null, null);
        setFront(false);
    }

    private void clearFound() {
        found.removeAllViews();
        found.setVisibility(GONE);
    }

    void matches(org.json.JSONArray list) {
        clearFound();
        if (ask || tag != null) return;
        for (int i = 0; i < list.length(); i++) {
            final org.json.JSONObject m = list.optJSONObject(i);
            if (m == null) continue;
            LinearLayout row = new LinearLayout(getContext());
            row.setOrientation(VERTICAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setMinimumHeight(dp(48));
            row.setPadding(dp(16), dp(4), dp(16), dp(4));
            TextView name = text(m.optString("name"), 15, Color.WHITE, semi), sub = text(m.optString("sub"), 13, GREY, medium);
            name.setSingleLine();
            name.setEllipsize(android.text.TextUtils.TruncateAt.END);
            sub.setSingleLine();
            row.addView(name);
            row.addView(sub);
            row.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { find(m.optString("id")); } });
            found.addView(row, new LayoutParams(-1, -2));
        }
        found.setVisibility(found.getChildCount() == 0 ? GONE : VISIBLE);
    }

    /** A photo that isn't food (a machine, a workout). The food buttons hide, and cancelling goes back where it came from. */
    boolean aside() { return tag != null && (tag.startsWith("{\"gear\"") || tag.startsWith("{\"workout\"")); }
    private int had;

    /** Forgets the photo being taken for something else. */
    void dropAside() {
        if (!aside()) return;
        for (int i = thumbs.getChildCount() - 1; i >= had; i--) thumbs.getChildAt(i).performClick();
        note.setText("");
        compose(null, null, null, null, null);
    }

    /** Logging food, or photographing the fridge to ask what to eat. */
    void compose(String title, String detail, String t, String hint, String button) {
        tag = t;
        had = thumbs.getChildCount();
        top.setVisibility(aside() ? GONE : VISIBLE);
        search.setVisibility(aside() ? GONE : VISIBLE);
        tagHint = hint;
        tagButton = button;
        tagTitle.setText(title == null ? "" : title);
        tagDetail.setText(detail == null ? "" : detail);
        tagRow.setVisibility(t == null ? GONE : VISIBLE);
        setMode(false);
    }

    void setMode(boolean asking) {
        ask = asking;
        if (ask && tag != null) { tag = null; tagRow.setVisibility(GONE); top.setVisibility(VISIBLE); search.setVisibility(VISIBLE); }
        food.setBackground(round(ask ? CARD : 0xFF0075DA, 22));
        fridge.setBackground(round(ask ? 0xFF0075DA : CARD, 22));
        food.setSelected(!ask);
        fridge.setSelected(ask);
        note.setHint(ask ? "Snap your fridge. Feel like anything?" : tag != null ? tagHint : ai ? "How much? e.g. I ate 3 servings" : "What did you eat?");
        day.setVisibility(ask || tag != null ? GONE : VISIBLE);
        log.setText(ask ? "Ask" : tag != null ? tagButton : ai ? "Log it" : "Find food");
        if (ask || tag != null) clearFound();
        refresh();
    }

    private void setFront(boolean on) {
        front = on;
        setTorch(false);
        torch.setVisibility(on ? GONE : VISIBLE);
        actions.face(on);
    }

    void setTorch(boolean on) { torchOn = on; torch.setColorFilter(on ? BLUE : Color.WHITE); }

    /** +1 when a photo starts saving, -1 when it is done or failed. */
    void busy(int change) { saving = Math.max(0, saving + change); refresh(); }

    /** Adds dictated words after whatever is already in the note. */
    void dictated(String s) {
        String old = note.getText().toString().trim();
        note.setText(old.isEmpty() ? s : old + " " + s);
        note.setSelection(note.length());
    }

    void show(String text) {
        message.setText(text == null ? "" : text);
        message.setVisibility(text == null ? GONE : VISIBLE);
    }

    void add(final String id, Bitmap b) {
        photos.add(id);
        final ImageView v = new ImageView(getContext());
        v.setImageBitmap(b);
        v.setScaleType(ImageView.ScaleType.CENTER_CROP);
        v.setBackground(round(CARD, 8));
        v.setClipToOutline(true);
        v.setContentDescription("Photo " + photos.size() + ". Tap to remove");
        v.setOnClickListener(new OnClickListener() { @Override public void onClick(View x) {
            photos.remove(id);
            thumbs.removeView(v);
            actions.removed(id);
            refresh();
        } });
        LayoutParams p = new LayoutParams(dp(60), dp(60));
        p.rightMargin = dp(8);
        thumbs.addView(v, p);
        refresh();
        strip.post(new Runnable() { @Override public void run() { strip.fullScroll(FOCUS_RIGHT); } });
    }

    private void refresh() {
        if (log == null) return;
        // Without an AI service the button opens the food list, so it always has somewhere to go.
        boolean ok = saving == 0 && ((!ai && !ask) || ask || tag != null || !photos.isEmpty() || note.getText().toString().trim().length() > 0);
        strip.setVisibility(photos.isEmpty() ? GONE : VISIBLE);
        log.setEnabled(ok);
        log.setTextColor(ok ? Color.WHITE : 0xFF6E6E73);
        log.setBackground(round(ok ? BLUE : CARD, 24));
        shutter.setEnabled(saving == 0);
        shutter.setAlpha(saving == 0 ? 1f : 0.5f);
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private LayoutParams margin(LayoutParams p, int top) { p.topMargin = dp(top); return p; }

    private GradientDrawable round(int color, int r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(r));
        return g;
    }

    private TextView text(String s, int sp, int color, Typeface f) {
        TextView t = new TextView(getContext());
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setTypeface(f);
        return t;
    }

    private ImageView icon(int res, String label) {
        ImageView i = new ImageView(getContext());
        i.setImageResource(res);
        i.setScaleType(ImageView.ScaleType.CENTER);
        i.setContentDescription(label);
        return i;
    }
}
