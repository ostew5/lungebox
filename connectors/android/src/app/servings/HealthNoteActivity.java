package app.servings;

import android.app.Activity;
import android.os.Bundle;
import android.widget.ScrollView;
import android.widget.TextView;

/** Android opens this from Health Connect to show how the data is used. Without it, access can't be granted. */
public class HealthNoteActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        int p = Math.round(24 * getResources().getDisplayMetrics().density);
        TextView t = new TextView(this);
        t.setTextSize(17);
        t.setTextColor(0xFFFFFFFF);
        t.setLineSpacing(0, 1.3f);
        t.setPadding(p, p, p, p);
        t.setText("How Lungebox uses your health data\n\nLungebox reads your workouts, sleep, weight, body fat and height. It uses them to set goals, show how you slept, show your weight trend, and compare what you ate with how you trained.\n\n"
            + "It only reads. It never changes anything in Health Connect.\n\nThe data stays on this phone. When you ask what to eat or ask for a day review, the name and time of that day's workouts and how long you slept are sent to your AI service with your food diary.\n\nYou can turn access off in Health Connect at any time.");
        ScrollView s = new ScrollView(this);
        s.addView(t);
        Stage.show(this, s);
    }
}
