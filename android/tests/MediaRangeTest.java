package de.simonbl.silbengenerator;
public final class MediaRangeTest {
    private static void expect(String header, int start, int end) {
        MediaRange range = MediaRange.parse(header, 10);
        if (range == null || range.start != start || range.end != end) throw new AssertionError(header);
    }
    public static void main(String[] args) {
        expect(null, 0, 9); expect("bytes=0-3", 0, 3); expect("bytes=5-", 5, 9);
        expect("bytes=-3", 7, 9); expect("bytes=8-99", 8, 9); expect("bytes=-99", 0, 9);
        for (String invalid : new String[]{"bytes=10-", "bytes=6-3", "bytes=-0", "bytes=-", "bytes=0-1,4-5", "nonsense", "bytes=999999999999999999999999-"}) {
            if (MediaRange.parse(invalid, 10) != null) throw new AssertionError(invalid);
        }
        if (MediaRange.parse(null, 0) != null) throw new AssertionError("empty file");
        System.out.println("Native offline video byte ranges passed.");
    }
}
