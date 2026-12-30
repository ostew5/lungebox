package app.servings;

import java.nio.file.*;

/** The same night through Stages.java. Prints what test/alarm.js compares with core/stages.js.   java StagesTest stages-net.js night.bin */
public class StagesTest {
    public static void main(String[] a) throws Exception {
        long t = System.currentTimeMillis();
        double[] r = new Stages(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8")).now(Files.readAllBytes(Paths.get(a[1])));
        System.err.println(System.currentTimeMillis() - t + " ms");
        System.out.println(java.util.Arrays.toString(r));
    }
}
