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

/** Log food: live camera, photos so far, a note, and Log it. Views only; MainActivity does the work. */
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
        void close();
    }

    static final int CARD = 0xFF1C1C1E, BLUE = 0xFF0088FF, LINK = 0xFF3AA0FF, SOFT = 0xFFC7C7CC, GREY = 0xFF98989F;
    final TextureView texture;
    final EditText note;
    private TextView search, many;
    private LinearLayout meta;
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
        ImageView close = icon(R.drawable.ic_close, "Close");
        close.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.close(); } });
        LayoutParams edge = new LayoutParams(dp(48), dp(48));
        edge.leftMargin = dp(-12);
        top.addView(close, edge);
        food = pill("Log food", false);
        fridge = pill("What to eat", true);
        top.addView(food, new LayoutParams(-2, dp(44)));
        LayoutParams gap = new LayoutParams(-2, dp(44));
        gap.leftMargin = dp(2);
        top.addView(fridge, gap);
        TextView repeat = pill("Repeat", false);
        repeat.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.again(); } });
        LayoutParams gap2 = new LayoutParams(-2, dp(44));
        gap2.leftMargin = dp(2);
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
        frame.setBackground(round(CARD, 20));
        frame.setClipToOutline(true);
        frame.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), dp(20)); }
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
        addView(strip, margin(new LayoutParams(-1, dp(64)), 10));
        many = text("", 14, SOFT, medium);
        addView(many, margin(new LayoutParams(-1, -2), 10));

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
        note.setMinLines(2);
        note.setMaxLines(4);
        note.setGravity(Gravity.TOP | Gravity.START);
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
        noteRow.setBackground(round(CARD, 14));
        day = text("", 15, LINK, medium);
        day.setGravity(Gravity.CENTER_VERTICAL);
        day.setPadding(0, 0, dp(12), 0);
        day.setSingleLine();
        day.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) {
            CharSequence[] days = new CharSequence[7];
            for (int i = 0; i < 7; i++) days[i] = dayName(i);
            new android.app.AlertDialog.Builder(getContext()).setTitle("Day eaten").setItems(days, new android.content.DialogInterface.OnClickListener() {
                @Override public void onClick(android.content.DialogInterface d, int which) { setDay(which); } }).show();
        } });
        setDay(0);
        noteRow.addView(note, new LayoutParams(0, -2, 1));
        search = text("Search foods", 15, LINK, medium);
        search.setGravity(Gravity.CENTER_VERTICAL);
        search.setPadding(dp(12), 0, 0, 0);
        android.graphics.drawable.Drawable glass = c.getDrawable(R.drawable.ic_search).mutate();
        glass.setTint(LINK);
        glass.setBounds(0, 0, dp(20), dp(20));
        search.setCompoundDrawablePadding(dp(6));
        search.setCompoundDrawables(glass, null, null, null);
        search.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { find(""); } });
        ImageView mic = icon(R.drawable.ic_mic, "Dictate a note");
        mic.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.dictate(); } });
        noteRow.addView(mic, new LayoutParams(dp(50), dp(50)));
        addView(noteRow, margin(new LayoutParams(-1, -2), 10));
        meta = new LinearLayout(c);
        meta.addView(day, new LayoutParams(-2, dp(44)));
        meta.addView(new View(c), new LayoutParams(0, 1, 1));
        meta.addView(search, new LayoutParams(-2, dp(44)));
        addView(meta, margin(new LayoutParams(-1, dp(44)), 2));

        FrameLayout row = new FrameLayout(c);
        ImageView gallery = icon(R.drawable.ic_gallery, "Choose from gallery");
        gallery.setBackground(round(CARD, 24));
        gallery.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { actions.gallery(); } });
        row.addView(gallery, new FrameLayout.LayoutParams(dp(48), dp(48), Gravity.START | Gravity.CENTER_VERTICAL));
        shutter = new View(c);
        shutter.setContentDescription("Take photo");
        GradientDrawable ring = round(Color.WHITE, 36);
        ring.setStroke(dp(4), Color.BLACK);
        android.graphics.drawable.LayerDrawable both = new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[] {round(BLUE, 40), ring});
        both.setLayerInset(1, dp(4), dp(4), dp(4), dp(4));
        shutter.setBackground(both);
        shutter.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) {
            busy(1);
            blink.setAlpha(0.7f);
            blink.animate().alpha(0).setDuration(180).start();
            actions.shoot();
        } });
        row.addView(shutter, new FrameLayout.LayoutParams(dp(76), dp(76), Gravity.CENTER));
        log = text("Log it", 16, Color.WHITE, semi);
        log.setGravity(Gravity.CENTER);
        log.setPadding(dp(20), 0, dp(20), 0);
        log.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) {
            if (!ai && tag == null && (ask || photos.isEmpty())) { find(""); return; }
            ArrayList<String> p = new ArrayList<String>(photos);
            String n = note.getText().toString().trim();
            boolean a = ask;
            String t = tag;
            int d = ago;
            used();
            actions.log(p, n, a, t, d);
        } });
        row.addView(log, new FrameLayout.LayoutParams(-2, dp(48), Gravity.END | Gravity.CENTER_VERTICAL));
        addView(row, margin(new LayoutParams(-1, dp(76)), 4));
        setMode(false);
    }

    private TextView pill(String s, final boolean mode) {
        TextView t = text(s, 15, Color.WHITE, medium);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(14), 0, dp(14), 0);
        t.setSingleLine();
        t.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { setMode(mode); } });
        return t;
    }

    boolean asking() { return ask; }
    /** Nothing has been taken, typed or asked for. */
    boolean idle() { return photos.isEmpty() && saving == 0 && tag == null && note.getText().toString().trim().isEmpty(); }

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
        day.setText("Eaten " + (n < 2 ? dayName(n).toLowerCase(java.util.Locale.ENGLISH) : dayName(n)) + " \u25be");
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

    /** Is there an AI service to read what's captured? Without one, photos are saved for later and words alone open the food list. */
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
        meta.setVisibility(aside() ? GONE : VISIBLE);
        tagHint = hint;
        tagButton = button;
        tagTitle.setText(title == null ? "" : title);
        tagDetail.setText(detail == null ? "" : detail);
        tagRow.setVisibility(t == null ? GONE : VISIBLE);
        setMode(false);
    }

    void setMode(boolean asking) {
        ask = asking;
        if (ask && tag != null) { tag = null; tagRow.setVisibility(GONE); top.setVisibility(VISIBLE); meta.setVisibility(VISIBLE); }
        food.setBackground(round(ask ? 0 : 0xFF0075DA, 22));
        fridge.setBackground(round(ask ? 0xFF0075DA : 0, 22));
        food.setSelected(!ask);
        fridge.setSelected(ask);
        note.setHint(ask ? "Snap your fridge. Feel like anything?" : tag != null ? tagHint : "Brands, how much, how it was cooked");
        many.setText(ask ? "Photos of your fridge or a menu both work." : "Take as many photos as you like. They all count as one meal.");
        day.setVisibility(ask || tag != null ? GONE : VISIBLE);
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
        v.setBackground(round(CARD, 10));
        v.setForeground(new CrossBadge());
        v.setClipToOutline(true);
        v.setContentDescription("Photo " + photos.size() + ". Tap to remove");
        v.setOnClickListener(new OnClickListener() { @Override public void onClick(View x) {
            photos.remove(id);
            thumbs.removeView(v);
            actions.removed(id);
            refresh();
        } });
        LayoutParams p = new LayoutParams(dp(64), dp(64));
        p.rightMargin = dp(8);
        thumbs.addView(v, p);
        refresh();
        strip.post(new Runnable() { @Override public void run() { strip.fullScroll(FOCUS_RIGHT); } });
    }

    private void refresh() {
        if (log == null) return;
        log.setText(ask ? "Ask" : tag != null ? tagButton : ai ? "Log it" : photos.isEmpty() ? "Find food" : "Save it");
        // Without an AI service and photos the button opens the food list, so it always has somewhere to go.
        boolean ok = saving == 0 && ((!ai && !ask) || ask || tag != null || !photos.isEmpty() || note.getText().toString().trim().length() > 0);
        strip.setVisibility(photos.isEmpty() ? GONE : VISIBLE);
        many.setVisibility(photos.isEmpty() && !aside() ? VISIBLE : GONE);
        log.setEnabled(ok);
        log.setTextColor(ok ? Color.WHITE : 0xFF6E6E73);
        log.setBackground(round(ok ? BLUE : CARD, 24));
        shutter.setEnabled(saving == 0);
        shutter.setAlpha(saving == 0 ? 1f : 0.5f);
    }

    /** The small cross on a photo that says a tap removes it. */
    private final class CrossBadge extends android.graphics.drawable.Drawable {
        private final android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        @Override public void draw(android.graphics.Canvas c) {
            float r = dp(10), x = getBounds().right - r - dp(3), y = getBounds().top + r + dp(3), k = dp(3.5f);
            p.setColor(0xB8000000);
            c.drawCircle(x, y, r, p);
            p.setColor(Color.WHITE);
            p.setStrokeWidth(dp(1.6f));
            c.drawLine(x - k, y - k, x + k, y + k, p);
            c.drawLine(x + k, y - k, x - k, y + k, p);
        }
        @Override public void setAlpha(int a) { }
        @Override public void setColorFilter(android.graphics.ColorFilter f) { }
        @Override public int getOpacity() { return android.graphics.PixelFormat.TRANSLUCENT; }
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
