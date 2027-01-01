package app.servings;

/** Runs the recorder's own shift over a file of 48 kHz sound, for test/bar.js. */
public class BarShiftTest {
    public static void main(String[] a) throws Exception {
        byte[] b = java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(a[0]));
        short[] s = new short[b.length / 2];
        java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(s);
        java.io.OutputStream o = new java.io.BufferedOutputStream(new java.io.FileOutputStream(a[1]));
        BarTest.Shift f = new BarTest.Shift();
        short[] some = new short[2400];
        for (int i = 0; i + 2400 <= s.length; i += 2400) { System.arraycopy(s, i, some, 0, 2400); f.take(some, 2400, o); }
        o.close();
        System.out.println(f.level());
    }
}
