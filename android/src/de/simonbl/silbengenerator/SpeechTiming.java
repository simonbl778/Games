package de.simonbl.silbengenerator;

import java.util.Arrays;

/**
 * A conservative estimate from recognizer RMS callbacks, never from recorded audio.
 * This is a rough practice aid, not a clinical measure of fluency. Recognizers that
 * do not supply a useful, regular RMS trace produce unavailable timing instead.
 */
public final class SpeechTiming {
    private static final int MAX_SAMPLES = 1024;
    private static final int MIN_SAMPLES = 12;
    private static final long MAX_SESSION_MS = 60000;
    private static final long MIN_TRACE_MS = 500;
    private static final long MAX_MEDIAN_INTERVAL_MS = 150;
    private static final long MAX_CALLBACK_GAP_MS = 350;
    private static final long MAX_EDGE_GAP_MS = 250;
    private static final long MIN_VOICE_CLUSTER_MS = 100;
    private static final long MIN_VOICED_SPAN_MS = 200;
    private static final long MIN_PAUSE_MS = 300;
    private static final float MIN_RMS_RANGE_DB = 4.0f;

    private final long[] times = new long[MAX_SAMPLES];
    private final float[] levels = new float[MAX_SAMPLES];
    private int count;
    private long beginningMs;
    private long endingMs;
    private boolean started;
    private boolean ended;
    private boolean invalid;

    public static final class Result {
        /** First-to-last sustained voiced observation, including internal pauses. */
        public final long speechDurationMs;
        /** Observed quiet span inside speech; recognition's trailing silence is excluded. */
        public final long longestPauseMs;
        public final boolean timingReliable;

        private Result(long speechDurationMs, long longestPauseMs, boolean timingReliable) {
            this.speechDurationMs = speechDurationMs;
            this.longestPauseMs = longestPauseMs;
            this.timingReliable = timingReliable;
        }
    }

    private static final Result UNAVAILABLE = new Result(0, 0, false);

    /** Starts a new observation, using a monotonic elapsed-realtime clock. */
    public void begin(long elapsedMs) {
        count = 0;
        beginningMs = elapsedMs;
        endingMs = elapsedMs;
        started = true;
        ended = false;
        invalid = elapsedMs < 0;
    }

    public void sample(long elapsedMs, float rmsDb) {
        if (!started || ended) return;
        if (elapsedMs < beginningMs || elapsedMs - beginningMs > MAX_SESSION_MS
                || (count > 0 && elapsedMs <= times[count - 1])
                || Float.isNaN(rmsDb) || Float.isInfinite(rmsDb)
                || rmsDb < -120.0f || rmsDb > 120.0f) {
            invalid = true;
            return;
        }
        if (count == MAX_SAMPLES) {
            invalid = true;
            return;
        }
        times[count] = elapsedMs;
        levels[count] = rmsDb;
        count++;
    }

    public void end(long elapsedMs) {
        if (!started || ended) return;
        ended = true;
        endingMs = elapsedMs;
        if (elapsedMs < beginningMs || elapsedMs - beginningMs > MAX_SESSION_MS
                || (count > 0 && elapsedMs < times[count - 1])) {
            invalid = true;
        }
    }

    public Result result() {
        if (!started || !ended || invalid || count < MIN_SAMPLES) return UNAVAILABLE;
        long traceMs = times[count - 1] - times[0];
        if (traceMs < MIN_TRACE_MS
                || times[0] - beginningMs > MAX_EDGE_GAP_MS
                || endingMs - times[count - 1] > MAX_EDGE_GAP_MS) return UNAVAILABLE;

        long[] intervals = new long[count - 1];
        for (int i = 1; i < count; i++) intervals[i - 1] = times[i] - times[i - 1];
        Arrays.sort(intervals);
        long cadenceMs = intervals[intervals.length / 2];
        long allowedGapMs = Math.min(MAX_CALLBACK_GAP_MS, Math.max(250, cadenceMs * 3));
        if (cadenceMs > MAX_MEDIAN_INTERVAL_MS
                || traceMs > MAX_MEDIAN_INTERVAL_MS * intervals.length
                || intervals[intervals.length - 1] > allowedGapMs) return UNAVAILABLE;
        int steadyIntervals = 0;
        long minimumSteadyMs = Math.max(1, cadenceMs / 2);
        long maximumSteadyMs = cadenceMs * 2 + 10;
        for (long interval : intervals) {
            if (interval >= minimumSteadyMs && interval <= maximumSteadyMs) steadyIntervals++;
        }
        if (steadyIntervals * 4 < intervals.length * 3) return UNAVAILABLE;

        // Local medians reject isolated extremes without letting an arbitrarily
        // long quiet tail outweigh a short spoken segment, as whole-trace quantiles
        // would. The thresholds leave a deliberately uncertain band.
        float quietLevel = Float.POSITIVE_INFINITY;
        float voiceLevel = Float.NEGATIVE_INFINITY;
        float[] window = new float[5];
        for (int i = 0; i <= count - window.length; i++) {
            System.arraycopy(levels, i, window, 0, window.length);
            Arrays.sort(window);
            quietLevel = Math.min(quietLevel, window[2]);
            voiceLevel = Math.max(voiceLevel, window[2]);
        }
        float range = voiceLevel - quietLevel;
        if (range < MIN_RMS_RANGE_DB) return UNAVAILABLE;
        float quietThreshold = quietLevel + range * 0.25f;
        float voiceThreshold = quietLevel + range * 0.60f;

        // Voice needs several neighboring high observations. A lone RMS spike must
        // not turn preceding or following silence into an internal pause.
        int firstVoice = -1;
        int lastVoice = -1;
        int clusterStart = -1;
        int clusterLast = -1;
        int clusterCount = 0;
        long voiceLinkMs = Math.max(150, Math.min(300, cadenceMs * 2 + 1));
        for (int i = 0; i <= count; i++) {
            boolean voiced = i < count && levels[i] >= voiceThreshold;
            boolean newCluster = voiced && clusterLast >= 0
                    && times[i] - times[clusterLast] > voiceLinkMs;
            if (i == count || newCluster) {
                if (clusterCount >= 3
                        && times[clusterLast] - times[clusterStart] >= MIN_VOICE_CLUSTER_MS) {
                    if (firstVoice < 0) firstVoice = clusterStart;
                    lastVoice = clusterLast;
                }
                clusterStart = -1;
                clusterLast = -1;
                clusterCount = 0;
            }
            if (voiced) {
                if (clusterStart < 0) clusterStart = i;
                clusterLast = i;
                clusterCount++;
            }
        }
        if (firstVoice < 0 || lastVoice < 0
                || times[lastVoice] - times[firstVoice] < MIN_VOICED_SPAN_MS) return UNAVAILABLE;

        long longestPauseMs = 0;
        int quietStart = -1;
        for (int i = firstVoice + 1; i <= lastVoice; i++) {
            if (levels[i] <= quietThreshold) {
                if (quietStart < 0) quietStart = i;
            } else if (quietStart >= 0) {
                long quietMs = times[i - 1] - times[quietStart];
                // Use the actually observed quiet span, not the distance between
                // callbacks around it. Brief dips and ordinary cadence add no pause.
                if (i - quietStart >= 4 && quietMs >= MIN_PAUSE_MS) {
                    longestPauseMs = Math.max(longestPauseMs, quietMs);
                }
                quietStart = -1;
            }
        }
        return new Result(times[lastVoice] - times[firstVoice], longestPauseMs, true);
    }
}
