package app.servings;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;

/** A backup: a zip holding data.json and photos/ID.jpg. One photo is in memory at a time, however many there are. */
final class Backup {
    private static final Pattern PHOTO = Pattern.compile("photos/([a-f0-9-]{36})\\.jpg");
    private static final int DATA_MOST = 256 << 20, PHOTO_MOST = 20 << 20;
    private static final long SPARE = 200L << 20;   // left free on the phone

    String text;                                    // data.json, or the whole file if it isn't a zip. null if a zip has none
    final List<String> came = new ArrayList<String>();   // photos that weren't here before
    boolean big;                                    // there wasn't room, and nothing was kept

    static void write(OutputStream out, byte[] data, JSONArray ids, File photos) throws IOException {
        ZipOutputStream z = new ZipOutputStream(out);
        add(z, "data.json", data);
        for (int i = 0; i < ids.length(); i++) {
            String id = ids.optString(i);
            File f = new File(photos, id + ".jpg");
            if (id.matches("[a-f0-9-]{36}") && f.exists()) add(z, "photos/" + id + ".jpg", MainActivity.read(f));
        }
        z.finish();
        z.flush();
    }

    /** Stored as it is, since photos don't get smaller. */
    private static void add(ZipOutputStream z, String name, byte[] b) throws IOException {
        ZipEntry e = new ZipEntry(name);
        CRC32 c = new CRC32();
        c.update(b);
        e.setMethod(ZipEntry.STORED);
        e.setSize(b.length);
        e.setCompressedSize(b.length);
        e.setCrc(c.getValue());
        z.putNextEntry(e);
        z.write(b);
        z.closeEntry();
    }

    /** Photos are saved as they're read, never over one that is here. If the file turns out to be damaged, they're taken away again. */
    static Backup read(InputStream from, File photos) throws IOException {
        Backup b = new Backup();
        BufferedInputStream in = new BufferedInputStream(from, 65536);
        in.mark(8);
        boolean zip = in.read() == 'P' && in.read() == 'K' && in.read() == 3 && in.read() == 4;
        in.reset();
        if (!zip) { b.text = new String(some(in, DATA_MOST), "UTF-8"); return b; }
        boolean done = false;
        try {
            ZipInputStream z = new ZipInputStream(in);
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                Matcher m = PHOTO.matcher(e.getName());
                if (e.getName().equals("data.json")) b.text = new String(some(z, DATA_MOST), "UTF-8");
                else if (m.matches()) {
                    File f = new File(photos, m.group(1) + ".jpg"), t = new File(photos, m.group(1) + ".tmp");
                    if (f.exists()) continue;
                    if (photos.getUsableSpace() < SPARE) { b.big = true; return b; }
                    byte[] p = some(z, PHOTO_MOST);
                    if (p.length < 4 || (p[0] & 255) != 0xFF || (p[1] & 255) != 0xD8) continue;
                    FileOutputStream o = new FileOutputStream(t);
                    try { o.write(p); } finally { o.close(); }
                    if (!t.renameTo(f)) throw new IOException("couldn't keep a photo");
                    b.came.add(m.group(1));
                }
            }
            done = b.text != null;
            return b;
        } finally {
            if (!done) for (String id : b.came) new File(photos, id + ".jpg").delete();
            File[] half = photos.listFiles();
            if (half != null) for (File f : half) if (f.getName().endsWith(".tmp")) f.delete();
        }
    }

    private static byte[] some(InputStream in, int most) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] buf = new byte[65536];
        for (int n; (n = in.read(buf)) > 0; ) { if (o.size() + n > most) throw new IOException("too big"); o.write(buf, 0, n); }
        return o.toByteArray();
    }
}
