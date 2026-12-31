package app.servings;

/** Turns a tenth of a second of sound into loudness. It is measured in four bands and averaged, so a fan or the microphone's own hiss filling one of them doesn't hide breathing in the rest.
 *  In a simulation it found breathing 2 to 3 decibels quieter than one wide band could under hiss or a low hum, and about the same under noise in between. */
final class Loud {
    static final int BANDS = 4;
    private static final double[] EDGES = {200, 450, 900, 1800, 3500};
    private final double[][] f = new double[BANDS * 2][5], z = new double[BANDS * 2][2];
    /** Each band's loudness just now, in the units the file uses. */
    final byte[] bands = new byte[BANDS];
    /** The average in decibels. 0 is about one step of the microphone, 90 as loud as it goes. */
    double level;

    Loud(int rate) { for (int b = 0; b < BANDS; b++) { filter(f[b * 2], EDGES[b], rate, true); filter(f[b * 2 + 1], EDGES[b + 1], rate, false); } }

    private static void filter(double[] f, double hz, double rate, boolean high) {
        double w = 2 * Math.PI * Math.min(hz, rate * 0.45) / rate, c = Math.cos(w), a = Math.sin(w) / Math.sqrt(2), k = 1 + a, side = (high ? 1 + c : 1 - c) / 2 / k;
        f[0] = side; f[1] = (high ? -2 : 2) * side; f[2] = side; f[3] = -2 * c / k; f[4] = (1 - a) / k;
    }
    /** Half decibels from 2 up, or SleepRecorder.MUTE (1) for pure silence. */
    int of(short[] s, int at, int len) {
        double[] sum = new double[BANDS]; boolean any = false;
        for (int i = at; i < at + len; i++) {
            if (s[i] != 0) any = true;
            for (int b = 0; b < BANDS; b++) {
                double v = s[i];
                for (int k = b * 2; k < b * 2 + 2; k++) { double y = f[k][0] * v + z[k][0]; z[k][0] = f[k][1] * v - f[k][3] * y + z[k][1]; z[k][1] = f[k][2] * v - f[k][4] * y; v = y; }
                sum[b] += v * v;
            }
        }
        double all = 0;
        for (int b = 0; b < BANDS; b++) { double db = 10 * Math.log10(sum[b] / len + 1e-3); all += db / BANDS; bands[b] = (byte) (any ? half(db) : 1); }
        if (!any) return 1;
        level = Math.max(0, all);
        return half(all);
    }
    private static int half(double db) { return 2 + (int) Math.max(0, Math.min(250, Math.round((db + 30) * 2))); }
}
