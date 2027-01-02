package app.servings;

import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * core/stages.js again, for the one time it's needed with the app closed: choosing when an easy wake-up rings. test/android/StagesTest.java checks that both give the same answers,
 * so change them together. The trained numbers are read from the app's own stages-net.js. No Android in here, so it can be tested anywhere.
 */
final class Stages {
    static final int EPOCH = 300, FEATURES = 10;
    private static final double HEARD = 0.27;
    private final Map<String, float[]> net = new HashMap<String, float[]>();
    private int H;

    Stages(String js) {
        Matcher m = Pattern.compile("\"([a-z0-9_.]+)\":\\{\"shape\":\\[([0-9, ]+)\\],\"by\":([-0-9.eE]+),\"w\":\"([^\"]+)\"\\}").matcher(js);
        while (m.find()) {
            byte[] b = decode(m.group(4));
            double by = Double.parseDouble(m.group(3));
            float[] a = new float[b.length];
            for (int i = 0; i < a.length; i++) a[i] = (float) (b[i] * by);
            net.put(m.group(1), a);
        }
        H = w("f.bias").length;
    }
    private float[] w(String k) { float[] a = net.get(k); if (a == null) throw new IllegalStateException("no " + k); return a; }
    private static byte[] decode(String s) {
        String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        int len = s.length();
        while (len > 0 && s.charAt(len - 1) == '=') len--;
        byte[] out = new byte[len * 6 / 8];
        for (int i = 0, bits = 0, have = 0, n = 0; i < len; i++) { bits = bits << 6 | abc.indexOf(s.charAt(i)); have += 6; if (have >= 8) { have -= 8; out[n++] = (byte) (bits >> have); } }
        return out;
    }

    /** What the last two minutes look like, hearing only what came before: the chances of awake, light, deep and REM, and the share of the last hour with breathing in it. Null if there isn't enough. */
    double[] now(byte[] kept) {
        float[] loud = new float[kept.length];
        for (int i = 0; i < loud.length; i++) { int v = kept[i] & 255; loud[i] = v < 2 ? Float.NaN : (v - 2) / 2f; }
        int n = loud.length / EPOCH;
        if (n < 180) return null;
        float[] x = new float[n * FEATURES], clear = new float[n];
        byte[] wave = new byte[n * EPOCH / 2];
        boolean[] have = new boolean[n];
        breathing(loud, x, clear, have, wave);
        float[] p = chances(n, x, wave);
        double[] out = new double[5];
        for (int e = n - 4; e < n; e++) for (int j = 0; j < 4; j++) out[j] += p[e * 4 + j] / 4;
        for (int e = n - 120; e < n; e++) if (have[e] && clear[e] > HEARD) out[4] += 1 / 120.0;
        return out;
    }

    // ---- breathing(), as in core/stages.js ----

    private static float rank(float[] sorted, double p) { return sorted[Math.min(sorted.length - 1, Math.max(0, (int) Math.floor(p * sorted.length)))]; }
    private static float[] sorted(float[] a, int n) { float[] s = Arrays.copyOf(a, n); Arrays.sort(s); return s; }
    private static boolean ok(float v) { return v == v; }

    static void breathing(float[] loud, float[] out, float[] clear, boolean[] have, byte[] wave) {
        int N = loud.length, n = N / EPOCH;
        float[] floor = new float[n], mid = new float[n], s = new float[11 * EPOCH / 4 + 4];
        for (int e = 0; e < n; e++) {
            int c = 0, good = 0;
            for (int i = Math.max(0, (e - 5) * EPOCH); i < Math.min(N, (e + 6) * EPOCH); i += 4) if (ok(loud[i])) s[c++] = loud[i];
            for (int i = e * EPOCH; i < (e + 1) * EPOCH; i++) if (ok(loud[i])) good++;
            float[] q = sorted(s, c);
            have[e] = good > EPOCH * 0.8 && c > 50;
            floor[e] = c > 0 ? rank(q, 0.1) : 0; mid[e] = c > 0 ? rank(q, 0.5) : 0;
        }
        float[] x = new float[N];
        for (int i = 0; i < N; i++) {
            int e = Math.min(n - 1, i / EPOCH), c = 0;
            double t = 0;
            for (int j = Math.max(0, i - 2); j <= Math.min(N - 1, i + 2); j++) if (ok(loud[j])) { t += loud[j]; c++; }
            x[i] = c > 0 ? (float) Math.max(-3, Math.min(mid[e] - floor[e] + 12, t / c - floor[e])) : 0;
        }
        float[] strong = new float[n], period = new float[n], us = new float[n];
        double[][][] small = new double[n][][];
        int uc = 0;
        for (int e = 0; e < n; e++) {
            if (!have[e]) continue;
            double[] b = beat(x, e * EPOCH - 150, 600);
            strong[e] = (float) b[0]; period[e] = (float) b[1]; clear[e] = (float) b[2];
            small[e] = new double[][] {beat(x, e * EPOCH - 50, 200), beat(x, e * EPOCH + 50, 200), beat(x, e * EPOCH + 150, 200)};
            if (strong[e] > 0.3) us[uc++] = period[e];
        }
        double usual = uc > 0 ? rank(sorted(us, uc), 0.5) : 4;
        float[] rise = new float[n], burst = new float[n], uneven = new float[n], r = new float[n];
        int rc = 0;
        for (int e = 0; e < n; e++) {
            if (!have[e]) continue;
            double t = 0, mean = 0, v = 0;
            int b = 0;
            for (int i = e * EPOCH; i < (e + 1) * EPOCH; i++) { t += x[i]; if (loud[i] > mid[e] + 12) b++; }
            double[] tops = new double[10];
            for (int k = 0; k < 10; k++) { int i = e * EPOCH + k * 30; tops[k] = -99; for (int j = i; j < Math.min(N, i + 40); j++) tops[k] = Math.max(tops[k], x[j]); mean += tops[k] / 10; }
            for (double k : tops) v += (k - mean) * (k - mean) / 10;
            rise[e] = (float) (t / EPOCH); burst[e] = (float) b / EPOCH; uneven[e] = (float) Math.sqrt(v);
            r[rc++] = rise[e];
        }
        double level = rc > 0 ? rank(sorted(r, rc), 0.5) : 0;
        for (int e = 0; e < n; e++) {
            if (!have[e]) continue;
            double near = (small[e][0][0] + small[e][1][0] + small[e][2][0]) / 3;
            double[] f = {strong[e] * 2 - 1, near * 2 - 1, period[e] > 0 ? fold(period[e], usual) * 5 : 0, spread(small, e, 1, usual) * 6 - 1, spread(small, e, 5, usual) * 6 - 1,
                    (rise[e] - level) / 3, uneven[e] / 2 - 1, Math.min(1, burst[e] * 5) * 2, Math.min(e / 960.0, 1.5), 1};
            for (int k = 0; k < FEATURES; k++) out[e * FEATURES + k] = (float) f[k];
            for (int i = 0; i < EPOCH / 2; i++) { int j = e * EPOCH + i * 2; wave[e * EPOCH / 2 + i] = (byte) Math.max(-127, Math.min(127, Math.round(((double) x[j] + x[j + 1]) / 2 * 8 - level * 8))); }
        }
    }
    private static double fold(double t, double usual) { double v = Math.log(t / usual); while (v > 0.45) v -= Math.log(2); while (v < -0.45) v += Math.log(2); return v; }
    private static double spread(double[][][] small, int e, int k, double usual) {
        double[] v = new double[33];
        int c = 0;
        for (int j = Math.max(0, e - k); j <= Math.min(small.length - 1, e + k); j++) if (small[j] != null) for (double[] b : small[j]) if (b[0] > 0.25) v[c++] = fold(b[1], usual);
        if (c < 2) return 0.35;
        double m = 0, s = 0;
        for (int i = 0; i < c; i++) m += v[i] / c;
        for (int i = 0; i < c; i++) s += (v[i] - m) * (v[i] - m) / c;
        return Math.sqrt(s);
    }
    private static final int LO = 16, HI = 80;
    private static double[] beat(float[] x, int a, int len) {
        a = Math.max(0, Math.min(x.length - len, a));
        double m = 0, p = 0;
        for (int i = a; i < a + len; i++) m += x[i];
        m /= len;
        float[] y = new float[len], r = new float[HI + 2];
        for (int i = 0; i < len; i++) { y[i] = (float) (x[a + i] - m); p += (double) y[i] * y[i]; }
        if (p < 1e-6) return new double[3];
        for (int l = 6; l <= HI + 1; l++) { double s = 0; for (int i = l; i < len; i++) s += (double) y[i] * y[i - l]; r[l] = (float) (s / p * len / (len - l)); }
        double best = 0;
        int at = 0;
        for (int l = LO; l <= HI; l++) if (r[l] > best && r[l] >= r[l - 1] && r[l] >= r[l + 1]) { best = r[l]; at = l; }
        if (at == 0) return new double[3];
        double dip = best;
        for (int l = 6; l < at; l++) dip = Math.min(dip, r[l]);
        double a1 = r[at - 1], c1 = r[at + 1], d = a1 - 2 * best + c1;
        return new double[] {Math.min(1, best), (at + (d < 0 ? 0.5 * (a1 - c1) / d : 0)) / 10, Math.min(1, Math.min(best, best - dip))};
    }

    // ---- stageChances(), as in core/stages.js ----

    private float[] filter(float[] x, int chans, String name, int step, int edge) {
        float[] a = w(name + ".weight"), bias = w(name + ".bias");
        int out = bias.length, size = a.length / out / chans, len = x.length / chans, n = (len + 2 * edge - size) / step + 1;
        float[] y = new float[out * n];
        for (int o = 0; o < out; o++) for (int i = 0; i < n; i++) {
            double s = bias[o];
            for (int c = 0; c < chans; c++) for (int k = 0; k < size; k++) { int j = i * step - edge + k; if (j >= 0 && j < len) s += x[c * len + j] * a[(o * chans + c) * size + k]; }
            y[o * n + i] = s > 0 ? (float) s : 0;
        }
        return y;
    }
    private float[] bothWays(String name, float[] x, int n, int size) {
        float[] y = new float[n * 2 * H];
        for (int back = 0; back < 2; back++) {
            String q = back == 1 ? "_reverse" : "";
            float[] wi = w(name + ".weight_ih_l0" + q), wh = w(name + ".weight_hh_l0" + q), bi = w(name + ".bias_ih_l0" + q), bh = w(name + ".bias_hh_l0" + q), h = new float[H], next = new float[H];
            double[] i3 = new double[3 * H], h3 = new double[3 * H];
            for (int t = 0; t < n; t++) {
                int e = back == 1 ? n - 1 - t : t;
                for (int r = 0; r < 3 * H; r++) { double s = bi[r], u = bh[r]; for (int c = 0; c < size; c++) s += wi[r * size + c] * x[e * size + c]; for (int c = 0; c < H; c++) u += wh[r * H + c] * h[c]; i3[r] = s; h3[r] = u; }
                for (int j = 0; j < H; j++) { double z = sig(i3[H + j] + h3[H + j]); next[j] = (float) ((1 - z) * Math.tanh(i3[2 * H + j] + sig(i3[j] + h3[j]) * h3[2 * H + j]) + z * h[j]); y[e * 2 * H + back * H + j] = next[j]; }
                float[] o = h; h = next; next = o;
            }
        }
        return y;
    }
    private static double sig(double v) { return 1 / (1 + Math.exp(-v)); }
    float[] chances(int n, float[] x, byte[] wave) {
        float[] rows = new float[n * H], out = new float[n * 4], w = w("f.weight"), b = w("f.bias");
        for (int e = 0; e < n; e++) {
            float[] y = new float[EPOCH / 2];
            for (int i = 0; i < y.length; i++) y[i] = wave[e * y.length + i] / 24f;
            y = filter(filter(filter(y, 1, "c1", 3, 4), 16, "c2", 2, 3), 24, "c3", 5, 0);
            int size = w.length / H; // the rest of a row is for movement, which isn't used while the night is still going
            for (int h = 0; h < H; h++) { double s = b[h]; for (int i = 0; i < y.length; i++) s += w[h * size + i] * y[i]; for (int i = 0; i < FEATURES; i++) s += w[h * size + y.length + i] * x[e * FEATURES + i]; rows[e * H + h] = s > 0 ? (float) s : 0; }
        }
        float[] y = bothWays("b", bothWays("a", rows, n, H), n, 2 * H), ow = w("o.weight"), ob = w("o.bias");
        for (int e = 0; e < n; e++) {
            double sum = 0;
            double[] v = new double[4];
            for (int j = 0; j < 4; j++) { double s = ob[j]; for (int i = 0; i < 2 * H; i++) s += ow[j * 2 * H + i] * y[e * 2 * H + i]; v[j] = Math.exp(s); sum += v[j]; }
            for (int j = 0; j < 4; j++) out[e * 4 + j] = (float) (v[j] / sum);
        }
        return out;
    }
}
