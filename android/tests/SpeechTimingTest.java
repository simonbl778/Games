package de.simonbl.silbengenerator;

/** Standalone tests: no Android runtime or speech service is required. */
public final class SpeechTimingTest {
    private static int checks;

    private static void expect(boolean condition, String description) {
        checks++;
        if (!condition) throw new AssertionError(description);
    }

    private static void unavailable(SpeechTiming timing, String description) {
        SpeechTiming.Result result = timing.result();
        expect(!result.timingReliable, description + " is unavailable");
        expect(result.speechDurationMs == 0 && result.longestPauseMs == 0,
                description + " has no numeric metadata");
    }

    private static float voice(int index) {
        return new float[] {7, 9, 8, 10, 8, 9}[index % 6];
    }

    private static SpeechTiming continuous(long offset) {
        SpeechTiming timing = new SpeechTiming();
        timing.begin(offset);
        for (int i = 0; i <= 25; i++) {
            // Leading/trailing silence and one brief internal low observation.
            float rms = i < 2 || i > 18 || i == 9 ? 0 : voice(i);
            timing.sample(offset + i * 100L, rms);
        }
        timing.end(offset + 2500);
        return timing;
    }

    private static void testContinuousSpeech() {
        SpeechTiming.Result result = continuous(10000).result();
        expect(result.timingReliable, "variable voice with regular callbacks is usable");
        expect(result.speechDurationMs == 1600, "leading and trailing silence excluded");
        expect(result.longestPauseMs == 0, "one low sample is not a pause");

        SpeechTiming longTail = new SpeechTiming();
        longTail.begin(0);
        for (int i = 0; i < 80; i++) longTail.sample(i * 100L, i < 8 ? voice(i) : 0);
        longTail.end(7900);
        result = longTail.result();
        expect(result.timingReliable, "long recognition tail cannot hide sustained speech");
        expect(result.speechDurationMs == 700 && result.longestPauseMs == 0,
                "very long trailing silence neither extends speech nor becomes a pause");
    }

    private static void testInternalPause() {
        SpeechTiming timing = new SpeechTiming();
        timing.begin(0);
        for (int i = 0; i <= 36; i++) {
            boolean voiced = (i >= 1 && i <= 8) || (i >= 21 && i <= 29);
            timing.sample(i * 100L, voiced ? voice(i) : 0);
        }
        timing.end(3600);
        SpeechTiming.Result result = timing.result();
        expect(result.timingReliable, "long internal quiet span has adequate RMS coverage");
        expect(result.speechDurationMs == 2800, "duration includes the internal pause");
        expect(result.longestPauseMs == 1100, "only the observed internal quiet span counts");
    }

    private static void testUnusableTraces() {
        SpeechTiming timing = new SpeechTiming();
        unavailable(timing, "no beginning");
        for (int i = 0; i < 30; i++) timing.sample(i * 100L, voice(i));
        timing.end(2900);
        unavailable(timing, "samples without beginning");

        timing.begin(0);
        for (int i = 0; i < 26; i++) timing.sample(i * 100L, i < 19 ? voice(i) : 0);
        unavailable(timing, "missing end callback");

        timing.begin(0);
        for (int i = 0; i < 30; i++) timing.sample(i * 100L, 4);
        timing.end(2900);
        unavailable(timing, "flat RMS");

        timing.begin(0);
        for (int i = 0; i < 6; i++) timing.sample(i * 100L, i % 2 == 0 ? 0 : 9);
        timing.end(500);
        unavailable(timing, "too few observations");

        timing.begin(0);
        for (int i = 0; i < 20; i++) timing.sample(i * 300L, i < 14 ? voice(i) : 0);
        timing.end(5700);
        unavailable(timing, "sparse callbacks");

        timing.begin(0);
        for (int i = 0; i < 24; i++) {
            long elapsed = i * 100L + (i >= 12 ? 1000 : 0);
            timing.sample(elapsed, i < 18 ? voice(i) : 0);
        }
        timing.end(3300);
        unavailable(timing, "unexplained callback gap");

        timing.begin(0);
        long irregularMs = 0;
        for (int i = 0; i < 29; i++) {
            timing.sample(irregularMs, i < 20 ? voice(i) : 0);
            irregularMs += i % 2 == 0 ? 50 : 250;
        }
        timing.end(irregularMs - 50);
        unavailable(timing, "no stable callback cadence");

        timing.begin(0);
        for (int i = 0; i < 26; i++) timing.sample(1000 + i * 100L, i < 19 ? voice(i) : 0);
        timing.end(3500);
        unavailable(timing, "missing beginning coverage");

        timing.begin(0);
        for (int i = 0; i < 26; i++) timing.sample(i * 100L, i < 19 ? voice(i) : 0);
        timing.end(3500);
        unavailable(timing, "missing end coverage");
    }

    private static void testInvalidAndBoundedData() {
        for (float invalid : new float[] {Float.NaN, Float.POSITIVE_INFINITY,
                Float.NEGATIVE_INFINITY, Float.MAX_VALUE, -121}) {
            SpeechTiming timing = new SpeechTiming();
            timing.begin(0);
            timing.sample(0, invalid);
            for (int i = 1; i <= 25; i++) timing.sample(i * 100L, i < 19 ? voice(i) : 0);
            timing.end(2500);
            unavailable(timing, "invalid RMS");
        }

        SpeechTiming timing = new SpeechTiming();
        timing.begin(0);
        for (int i = 0; i < 26; i++) timing.sample(i * 100L, i < 19 ? voice(i) : 0);
        timing.sample(2400, 8);
        timing.end(2500);
        unavailable(timing, "out-of-order sample");

        timing.begin(0);
        for (int i = 0; i < 26; i++) timing.sample(i * 100L, i < 19 ? voice(i) : 0);
        timing.sample(2500, 8);
        timing.end(2500);
        unavailable(timing, "duplicate sample timestamp");

        timing.begin(10000);
        for (int i = 0; i < 26; i++) timing.sample(10000 + i * 100L, i < 19 ? voice(i) : 0);
        timing.sample(9999, 8);
        timing.end(12500);
        unavailable(timing, "out-of-order sample before beginning");

        timing.begin(0);
        for (int i = 0; i < 26; i++) timing.sample(i * 100L, i < 19 ? voice(i) : 0);
        timing.end(2400);
        unavailable(timing, "end before last observation");

        timing.begin(0);
        for (int i = 0; i < 1100; i++) timing.sample(i * 20L, i % 20 < 12 ? voice(i) : 0);
        timing.end(21980);
        unavailable(timing, "sample capacity exceeded");

        timing.begin(0);
        for (int i = 0; i < 26; i++) timing.sample(i * 100L, i < 19 ? voice(i) : 0);
        timing.end(2500);
        expect(timing.result().timingReliable, "begin recovers fully after a capped trace");

        timing.begin(-1);
        timing.sample(0, 8);
        timing.end(1000);
        unavailable(timing, "negative beginning");

        timing.begin(0);
        timing.sample(0, 8);
        timing.sample(60001, 0);
        timing.end(60001);
        unavailable(timing, "unbounded session duration");

        timing = continuous(0);
        timing.sample(2600, Float.NaN);
        timing.end(50000);
        expect(timing.result().timingReliable, "callbacks after ending cannot alter result");
        timing.begin(0);
        unavailable(timing, "new beginning resets old trace");
    }

    private static void testVoiceEvidence() {
        SpeechTiming timing = new SpeechTiming();
        timing.begin(0);
        for (int i = 0; i < 30; i++) timing.sample(i * 100L, i == 8 ? 12 : 0);
        timing.end(2900);
        unavailable(timing, "one high RMS outlier");

        timing.begin(0);
        for (int i = 0; i < 30; i++) timing.sample(i * 100L, i == 8 || i == 20 ? 12 : 0);
        timing.end(2900);
        unavailable(timing, "isolated high RMS observations separated by quiet");

        timing.begin(0);
        for (int i = 0; i <= 30; i++) {
            // An isolated late spike must not make trailing silence internal.
            timing.sample(i * 100L, i < 15 ? voice(i) : (i == 28 ? 10 : 0));
        }
        timing.end(3000);
        SpeechTiming.Result result = timing.result();
        expect(result.timingReliable, "sustained voice remains measurable beside a late spike");
        expect(result.speechDurationMs == 1400 && result.longestPauseMs == 0,
                "late unsupported RMS spike cannot extend speech or create a pause");
    }

    public static void main(String[] args) {
        testContinuousSpeech();
        testInternalPause();
        testUnusableTraces();
        testInvalidAndBoundedData();
        testVoiceEvidence();
        System.out.println("Conservative native speech timing checks passed (" + checks + ").");
    }
}
