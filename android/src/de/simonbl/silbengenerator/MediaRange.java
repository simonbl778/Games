package de.simonbl.silbengenerator;

/** One HTTP byte range for the small bundled reward clip. No network access. */
public final class MediaRange {
    public final int start;
    public final int end;
    private MediaRange(int start, int end) { this.start = start; this.end = end; }
    public static MediaRange parse(String header, int length) {
        if (length <= 0) return null;
        if (header == null) return new MediaRange(0, length - 1);
        if (!header.matches("bytes=[0-9]*-[0-9]*")) return null;
        String[] parts = header.substring(6).split("-", -1);
        try {
            long first, last = length - 1;
            if (parts[0].isEmpty()) {
                long suffix = Long.parseLong(parts[1]);
                if (suffix <= 0) return null;
                first = Math.max(0L, length - suffix);
            } else {
                first = Long.parseLong(parts[0]);
                if (!parts[1].isEmpty()) last = Math.min(last, Long.parseLong(parts[1]));
            }
            if (first < 0 || first >= length || last < first) return null;
            return new MediaRange((int) first, (int) last);
        } catch (NumberFormatException invalid) { return null; }
    }
}
