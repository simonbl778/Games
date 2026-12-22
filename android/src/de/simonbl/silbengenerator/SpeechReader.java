package de.simonbl.silbengenerator;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** One explicitly requested, on-device German utterance. No audio is stored. */
final class SpeechReader {
    static final int MICROPHONE_PERMISSION_REQUEST = 6041;

    interface Events { void emit(JSONObject detail); }

    private final Activity activity;
    private final Events events;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Task current;
    private Task permissionTask;
    private boolean permissionInFlight;
    private boolean permissionRequestRejected;
    private boolean germanSupportVerified;
    private boolean resumed;
    private boolean destroyed;

    private static final class Task {
        final int token;
        final boolean capture;
        final SpeechTiming timing = new SpeechTiming();
        SpeechRecognizer recognizer;
        Runnable watchdog;
        boolean permissionFlow;
        boolean permissionGranted;
        Task(int token, boolean capture) { this.token = token; this.capture = capture; }
    }

    SpeechReader(Activity activity, Events events) {
        this.activity = activity;
        this.events = events;
    }

    void check(int token) {
        if (destroyed) return;
        // Explicit capability checks refresh model state, including after an
        // installation/settings change. Tentative permission-blocked checks do
        // not populate this cache.
        germanSupportVerified = false;
        Task task = replace(token, false);
        String unavailable = deviceUnavailableReason();
        if (unavailable != null) {
            availability(task, false, unavailable);
            return;
        }
        prepare(task);
    }

    void start(int token) {
        if (destroyed) return;
        Task task = replace(token, true);
        String unavailable = deviceUnavailableReason();
        if (unavailable != null) {
            error(task, "offline-unavailable", false);
            return;
        }
        if (!resumed) {
            error(task, "interrupted", true);
            return;
        }
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            permissionRequestRejected = false;
            prepare(task);
            return;
        }
        if (permissionRequestRejected) {
            error(task, "permission-denied", false);
            return;
        }
        // Only start(), invoked by the user's optional control, can request access.
        task.permissionFlow = true;
        permissionTask = task;
        if (permissionInFlight) return;
        permissionInFlight = true;
        try {
            activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MICROPHONE_PERMISSION_REQUEST);
        } catch (RuntimeException unavailablePermissionDialog) {
            permissionInFlight = false;
            permissionTask = null;
            permissionRequestRejected = true;
            error(task, "permission-denied", false);
        }
    }

    void stop(int token) {
        if (current != null && current.token == token) release(current);
    }

    void interrupt() {
        if (current != null) error(current, "interrupted", true);
    }

    void onPause() {
        resumed = false;
        // A permission dialog pauses this Activity. Preserve only that pending
        // explicit start; onStop still invalidates it if the app leaves view.
        if (current != null && !current.permissionFlow) interrupt();
    }

    void onStop() { interrupt(); }

    void onResume() {
        resumed = true;
        Task task = current;
        if (task != null && task.permissionFlow && task.permissionGranted) {
            task.permissionFlow = false;
            prepare(task);
        }
    }

    boolean onRequestPermissionsResult(int requestCode, int[] grantResults) {
        if (requestCode != MICROPHONE_PERMISSION_REQUEST) return false;
        permissionInFlight = false;
        // The user answered the OS dialog even if JS canceled its reading task.
        // Preserve rejection before discarding stale ownership, so foreground
        // retries cannot reopen the prompt. Settings grants or a fresh Activity
        // reset this process-local guard; a stale grant never starts capture.
        permissionRequestRejected = grantResults.length == 0
            || grantResults[0] != PackageManager.PERMISSION_GRANTED;
        Task task = permissionTask;
        permissionTask = null;
        if (!isCurrent(task) || !task.permissionFlow) return true;
        if (permissionRequestRejected) {
            error(task, "permission-denied", false);
            return true;
        }
        task.permissionGranted = true;
        // Android may deliver this before onResume after dismissing its dialog.
        // Never start from a stale grant or while the Activity is paused.
        handler.post(() -> {
            if (isCurrent(task) && resumed && task.permissionFlow) {
                task.permissionFlow = false;
                prepare(task);
            }
        });
        return true;
    }

    void destroy() {
        destroyed = true;
        if (current != null) release(current);
        permissionTask = null;
        handler.removeCallbacksAndMessages(null);
    }

    private Task replace(int token, boolean capture) {
        if (current != null) release(current);
        current = new Task(token, capture);
        return current;
    }

    private boolean isCurrent(Task task) { return !destroyed && task != null && current == task; }

    private String deviceUnavailableReason() {
        if (Build.VERSION.SDK_INT < 31) return "android-too-old";
        try {
            return SpeechRecognizer.isOnDeviceRecognitionAvailable(activity) ? null : "offline-unavailable";
        } catch (RuntimeException unavailableService) {
            return "offline-unavailable";
        }
    }

    private Intent recognitionIntent() {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE");
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
        // First graders can read slowly; services may ignore these hints.
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
        return intent;
    }

    private void prepare(Task task) {
        if (!isCurrent(task)) return;
        try {
            // Deliberately never use createSpeechRecognizer or an offline hint:
            // only this API guarantees the on-device recognizer selection.
            task.recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);
            task.recognizer.setRecognitionListener(new UtteranceListener(task));
            if (Build.VERSION.SDK_INT >= 33 && !germanSupportVerified) {
                watchdog(task, 6000L, "offline-unavailable", false);
                task.recognizer.checkRecognitionSupport(recognitionIntent(), activity.getMainExecutor(), new RecognitionSupportCallback() {
                    @Override public void onSupportResult(RecognitionSupport support) {
                        if (!isCurrent(task)) return;
                        clearWatchdog(task);
                        if (!hasGerman(support.getInstalledOnDeviceLanguages())) {
                            if (task.capture) error(task, "language-unavailable", false);
                            else availability(task, false, "language-unavailable");
                        } else {
                            // Only a current query confirming installed German
                            // data may remove this step from subsequent starts.
                            germanSupportVerified = true;
                            readyToListen(task);
                        }
                    }
                    @Override public void onError(int code) {
                        if (!isCurrent(task)) return;
                        if (code == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                            permissionBlocked(task);
                            return;
                        }
                        String reason = code == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED
                            || code == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ? "language-unavailable" : "offline-unavailable";
                        if (task.capture) error(task, reason, false);
                        else availability(task, false, reason);
                    }
                });
            } else {
                // API 31/32 have no support query. API 33+ reuses its verified
                // installed model until an explicit check or availability error.
                // Every start still uses a new strictly on-device recognizer.
                readyToListen(task);
            }
        } catch (SecurityException denied) {
            permissionBlocked(task);
        } catch (RuntimeException unavailableService) {
            if (task.capture) error(task, "offline-unavailable", false);
            else availability(task, false, "offline-unavailable");
        }
    }

    private void permissionBlocked(Task task) {
        if (task.capture) {
            error(task, "permission-denied", false);
        } else {
            // The on-device service/API gate already passed. Some services also
            // require microphone permission to answer a capability query. Keep
            // the opt-in reachable without requesting access here; start() will
            // request permission and recheck installed German support afterward.
            availability(task, true, "supported");
        }
    }

    private static boolean hasGerman(List<String> languages) {
        for (String language : languages) {
            if (language != null) {
                String normalized = language.replace('_', '-');
                if ("de".equalsIgnoreCase(normalized) || "de-DE".equalsIgnoreCase(normalized)) return true;
            }
        }
        return false;
    }

    private void readyToListen(Task task) {
        if (!isCurrent(task)) return;
        if (!task.capture) {
            availability(task, true, "supported");
            return;
        }
        if (!resumed) {
            error(task, "interrupted", true);
            return;
        }
        try {
            watchdog(task, 9000L, "timeout", true);
            task.recognizer.startListening(recognitionIntent());
        } catch (SecurityException denied) {
            error(task, "permission-denied", false);
        } catch (RuntimeException unavailableService) {
            error(task, "recognizer-error", true);
        }
    }

    private void watchdog(Task task, long delayMs, String code, boolean retryable) {
        clearWatchdog(task);
        task.watchdog = () -> {
            if (!isCurrent(task)) return;
            if (task.capture) error(task, code, retryable);
            else availability(task, false, code);
        };
        handler.postDelayed(task.watchdog, delayMs);
    }

    private void clearWatchdog(Task task) {
        if (task.watchdog != null) handler.removeCallbacks(task.watchdog);
        task.watchdog = null;
    }

    private void release(Task task) {
        if (current == task) current = null;
        if (permissionTask == task) permissionTask = null;
        clearWatchdog(task);
        SpeechRecognizer recognizer = task.recognizer;
        task.recognizer = null;
        if (recognizer != null) {
            try { recognizer.cancel(); } catch (RuntimeException ignored) { }
            try { recognizer.destroy(); } catch (RuntimeException ignored) { }
        }
    }

    private void availability(Task task, boolean available, String reason) {
        if (!isCurrent(task)) return;
        if (!available) germanSupportVerified = false;
        JSONObject detail = event(task, "availability");
        put(detail, "available", available);
        put(detail, "reason", reason);
        release(task);
        events.emit(detail);
    }

    private void error(Task task, String code, boolean retryable) {
        if (!isCurrent(task)) return;
        if ("language-unavailable".equals(code) || "offline-unavailable".equals(code)) {
            germanSupportVerified = false;
        }
        JSONObject detail = event(task, "error");
        put(detail, "code", code);
        put(detail, "retryable", retryable);
        release(task);
        events.emit(detail);
    }

    private static JSONObject event(Task task, String type) {
        JSONObject detail = new JSONObject();
        put(detail, "token", task.token);
        put(detail, "type", type);
        return detail;
    }

    private static void put(JSONObject object, String key, Object value) {
        try { object.put(key, value); }
        catch (JSONException invalidValue) { throw new IllegalArgumentException(invalidValue); }
    }

    private static void results(JSONObject detail, Bundle bundle) {
        JSONArray alternatives = new JSONArray();
        JSONArray confidences = new JSONArray();
        ArrayList<String> words = bundle == null ? null : bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        float[] scores = bundle == null ? null : bundle.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
        if (words != null) {
            for (int i = 0; i < words.size() && i < 5; i++) {
                String word = words.get(i);
                alternatives.put(word == null ? "" : word);
                if (scores != null && i < scores.length) {
                    float score = scores[i];
                    try { confidences.put(Float.isNaN(score) || Float.isInfinite(score) || score < 0 || score > 1 ? -1d : (double) score); }
                    catch (JSONException impossibleNumber) { throw new IllegalArgumentException(impossibleNumber); }
                }
            }
        }
        put(detail, "alternatives", alternatives);
        put(detail, "confidences", confidences);
    }

    private final class UtteranceListener implements RecognitionListener {
        private final Task task;
        UtteranceListener(Task task) { this.task = task; }

        @Override public void onReadyForSpeech(Bundle params) {
            if (!isCurrent(task)) return;
            watchdog(task, 20000L, "timeout", true);
            events.emit(event(task, "ready"));
        }

        @Override public void onBeginningOfSpeech() {
            if (!isCurrent(task)) return;
            task.timing.begin(SystemClock.elapsedRealtime());
            watchdog(task, 25000L, "timeout", true);
            events.emit(event(task, "begin"));
        }

        @Override public void onRmsChanged(float rmsDb) {
            if (isCurrent(task)) task.timing.sample(SystemClock.elapsedRealtime(), rmsDb);
        }

        @Override public void onBufferReceived(byte[] buffer) { /* Never retain raw audio. */ }

        @Override public void onEndOfSpeech() {
            if (!isCurrent(task)) return;
            task.timing.end(SystemClock.elapsedRealtime());
            watchdog(task, 7000L, "timeout", true);
            events.emit(event(task, "end"));
        }

        @Override public void onError(int code) {
            if (!isCurrent(task)) return;
            switch (code) {
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: permissionBlocked(task); break;
                case SpeechRecognizer.ERROR_NO_MATCH: error(task, "no-match", true); break;
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: error(task, "timeout", true); break;
                case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
                case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE: error(task, "language-unavailable", false); break;
                case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                case SpeechRecognizer.ERROR_TOO_MANY_REQUESTS: error(task, "busy", true); break;
                case SpeechRecognizer.ERROR_AUDIO: error(task, "audio", true); break;
                case SpeechRecognizer.ERROR_NETWORK:
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: error(task, "offline-unavailable", false); break;
                default: error(task, "recognizer-error", true); break;
            }
        }

        @Override public void onResults(Bundle bundle) {
            if (!isCurrent(task)) return;
            JSONObject detail = event(task, "result");
            results(detail, bundle);
            SpeechTiming.Result timing = task.timing.result();
            put(detail, "speechDurationMs", timing.speechDurationMs);
            put(detail, "longestPauseMs", timing.longestPauseMs);
            put(detail, "timingReliable", timing.timingReliable);
            release(task);
            events.emit(detail);
        }

        @Override public void onPartialResults(Bundle bundle) {
            if (!isCurrent(task)) return;
            JSONObject detail = event(task, "partial");
            results(detail, bundle);
            events.emit(detail);
        }

        @Override public void onEvent(int type, Bundle params) { }
    }
}
