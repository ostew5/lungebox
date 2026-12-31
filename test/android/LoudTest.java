package app.servings;
import java.nio.ByteOrder;
import java.nio.file.*;
/** Sound in (16 bit, 8 kHz), loudness out. */
public class LoudTest { public static void main(String[] a) throws Exception {
    java.nio.ShortBuffer b = java.nio.ByteBuffer.wrap(Files.readAllBytes(Paths.get(a[0]))).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer();
    short[] s = new short[b.remaining()]; b.get(s); byte[] o = new byte[s.length / 800]; Loud l = new Loud(8000);
    for (int i = 0; i < o.length; i++) o[i] = (byte) l.of(s, i * 800, 800);
    Files.write(Paths.get(a[1]), o);
} }
