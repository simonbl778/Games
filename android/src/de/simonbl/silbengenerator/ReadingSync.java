package de.simonbl.silbengenerator;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/** Optional, paired local statistics transport. WebView networking stays blocked. */
final class ReadingSync {
    private static final int REQUEST_LIMIT = 2 * 1024 * 1024;
    private static final int RESPONSE_LIMIT = 8 * 1024 * 1024;
    private static final int CONNECT_TIMEOUT_MS = 6000;
    private static final int READ_TIMEOUT_MS = 8000;
    private static final int TOTAL_TIMEOUT_MS = 30000;
    private static final String PREFERENCE_KEY = "paired_server";
    interface Events { void emit(JSONObject detail); }

    private final Activity activity;
    private final Events events;
    private final SharedPreferences preferences;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ThreadPoolExecutor executor = new ThreadPoolExecutor(1, 1, 0L,
        TimeUnit.MILLISECONDS, new ArrayBlockingQueue<Runnable>(1));
    private Pairing pairing;
    private Job current;
    private Future<?> future;
    private boolean destroyed;

    private static final class Job {
        final int token;
        final Pairing pairing;
        volatile boolean canceled;
        volatile Socket socket;
        Runnable deadline;
        Job(int token, Pairing pairing) { this.token = token; this.pairing = pairing; }
        void requireActive() throws IOException {
            if (canceled || Thread.currentThread().isInterrupted()) throw new IOException();
        }
        synchronized void attach(Socket connection) throws IOException {
            if (canceled) { connection.close(); throw new IOException(); }
            socket = connection;
        }
        synchronized void cancel() {
            canceled = true;
            Socket connection = socket;
            if (connection != null) try { connection.close(); } catch (IOException ignored) { }
        }
    }

    private static final class Failure extends Exception {
        final String code;
        Failure(String code) { this.code = code; }
    }

    private static final class Pairing {
        final URI endpoint;
        final String serverId;
        final String certificateSha256;
        final String credential;
        final String serialized;
        Pairing(JSONObject data) throws Exception {
            exactKeys(data, "version", "endpoint", "serverId", "certificateSha256", "token");
            if (integer(data.get("version"), 1, 1) != 1) throw new Exception();
            endpoint = ReadingSyncPolicy.endpoint(text(data, "endpoint", 512));
            if (endpoint == null) throw new Exception();
            serverId = text(data, "serverId", 36);
            if (!uuid(serverId)) throw new Exception();
            certificateSha256 = text(data, "certificateSha256", 64);
            if (!certificateSha256.matches("[0-9a-f]{64}")) throw new Exception();
            credential = text(data, "token", 43);
            if (!credential.matches("[A-Za-z0-9_-]{43}")) throw new Exception();
            byte[] secret = Base64.decode(credential, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
            if (secret.length != 32 || !credential.equals(Base64.encodeToString(secret,
                    Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING))) throw new Exception();
            serialized = data.toString();
        }
    }

    ReadingSync(Activity activity, Events events) {
        this.activity = activity;
        this.events = events;
        preferences = activity.getSharedPreferences("reading_sync", Context.MODE_PRIVATE);
        try {
            String saved = preferences.getString(PREFERENCE_KEY, null);
            if (saved != null) pairing = new Pairing(new JSONObject(saved));
        } catch (Exception invalidSavedPairing) {
            preferences.edit().remove(PREFERENCE_KEY).apply();
        }
    }

    void configure(int token, String connectionCode) {
        if (destroyed) return;
        cancelCurrent();
        try {
            if (connectionCode == null || connectionCode.length() > 8192) throw new Exception();
            String code = connectionCode.trim();
            if (code.startsWith("SILBEN1:")) code = code.substring(8);
            if (code.length() == 0 || !code.matches("[A-Za-z0-9_-]+={0,2}")) throw new Exception();
            byte[] decoded = Base64.decode(code, Base64.URL_SAFE | Base64.NO_WRAP);
            Pairing next = new Pairing(new JSONObject(utf8(decoded)));
            pairing = next;
            preferences.edit().putString(PREFERENCE_KEY, next.serialized).apply();
            emit(event(token, "configured"));
        } catch (Exception invalidPairing) {
            emit(error(token, "pairing-invalid"));
        }
    }

    void status(int token) { if (!destroyed) emit(event(token, "status")); }

    void clear(int token) {
        if (destroyed) return;
        cancelCurrent();
        pairing = null;
        preferences.edit().remove(PREFERENCE_KEY).apply();
        emit(event(token, "configured"));
    }

    void cancelPending() { cancelCurrent(); }

    void sync(int token, String payload) {
        if (destroyed) return;
        cancelCurrent();
        if (pairing == null) { emit(error(token, "not-configured")); return; }
        if (payload == null || payload.length() > REQUEST_LIMIT) { emit(error(token, "invalid-data")); return; }
        Job job = new Job(token, pairing);
        current = job;
        job.deadline = () -> {
            if (current != job || destroyed) return;
            cancelCurrent();
            emit(error(token, "unreachable"));
        };
        handler.postDelayed(job.deadline, TOTAL_TIMEOUT_MS);
        try {
            future = executor.submit(() -> execute(job, payload));
        } catch (RuntimeException unavailableExecutor) {
            finish(job, null, "unreachable");
        }
    }

    void destroy() {
        destroyed = true;
        cancelCurrent();
        executor.shutdownNow();
        handler.removeCallbacksAndMessages(null);
    }

    private void execute(Job job, String payload) {
        JSONObject result = null;
        String failure = null;
        try {
            job.requireActive();
            if (payload.getBytes(StandardCharsets.UTF_8).length > REQUEST_LIMIT) throw new Failure("invalid-data");
            JSONObject request;
            try {
                request = new JSONObject(payload);
                exactKeys(request, "sessions");
                validateSessions(request.getJSONArray("sessions"), 200);
            } catch (Exception invalidData) { throw new Failure("invalid-data"); }
            // Send only the validated structure, not original JSON containing
            // shadowed duplicate keys or other ignored source representation.
            byte[] body = request.toString().getBytes(StandardCharsets.UTF_8);
            if (body.length > REQUEST_LIMIT) throw new Failure("invalid-data");
            result = exchange(job, body);
        } catch (Failure expected) {
            failure = expected.code;
        } catch (Exception unavailable) {
            failure = "unreachable";
        } finally {
            Socket socket = job.socket;
            if (socket != null) try { socket.close(); } catch (IOException ignored) { }
        }
        final JSONObject completed = result;
        final String code = failure;
        handler.post(() -> finish(job, completed, code));
    }

    private void finish(Job job, JSONObject result, String code) {
        if (destroyed || current != job || job.canceled || pairing != job.pairing) return;
        handler.removeCallbacks(job.deadline);
        current = null;
        future = null;
        if (code != null) emit(error(job.token, code));
        else {
            JSONObject detail = event(job.token, "result");
            put(detail, "result", result);
            emit(detail);
        }
    }

    private void cancelCurrent() {
        Job job = current;
        current = null;
        if (job != null) {
            handler.removeCallbacks(job.deadline);
            job.cancel();
        }
        if (future != null) { future.cancel(true); future = null; executor.purge(); }
    }

    private boolean wifi(Network network) {
        if (network == null) return false;
        ConnectivityManager manager = (ConnectivityManager) activity.getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkCapabilities capabilities = manager.getNetworkCapabilities(network);
        return capabilities != null && capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
            && !capabilities.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
            && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN);
    }

    private Network wifiNetwork() throws Failure {
        ConnectivityManager manager = (ConnectivityManager) activity.getSystemService(Context.CONNECTIVITY_SERVICE);
        Network active = manager.getActiveNetwork();
        if (wifi(active)) return active;
        for (Network network : manager.getAllNetworks()) if (wifi(network)) return network;
        throw new Failure("wifi-required");
    }

    private JSONObject exchange(Job job, byte[] body) throws Exception {
        job.requireActive();
        Network network = wifiNetwork();
        String host = job.pairing.endpoint.getHost();
        if (host.startsWith("[") && host.endsWith("]")) host = host.substring(1, host.length() - 1);
        int port = job.pairing.endpoint.getPort() < 0 ? 443 : job.pairing.endpoint.getPort();
        job.requireActive();
        InetAddress[] addresses = network.getAllByName(host);
        job.requireActive();
        if (addresses.length == 0) throw new Failure("unreachable");
        for (InetAddress address : addresses) {
            if (!ReadingSyncPolicy.localAddress(address)) throw new Failure("pairing-invalid");
        }
        Exception last = null;
        for (InetAddress address : addresses) {
            job.requireActive();
            if (!wifi(network)) throw new Failure("wifi-required");
            Socket raw = new Socket();
            job.attach(raw);
            try {
                // Bind before connecting to the already checked address. There
                // is no second DNS lookup, process-wide binding or proxy route.
                network.bindSocket(raw);
                raw.connect(new InetSocketAddress(address, port), CONNECT_TIMEOUT_MS);
                raw.setSoTimeout(READ_TIMEOUT_MS);
                job.requireActive();
                PinnedTrustManager trust = new PinnedTrustManager(job.pairing.certificateSha256);
                SSLContext context = SSLContext.getInstance("TLS");
                context.init(null, new TrustManager[]{trust}, null);
                SSLSocket tls = (SSLSocket) context.getSocketFactory().createSocket(raw, host, port, true);
                job.attach(tls);
                tls.setSoTimeout(READ_TIMEOUT_MS);
                java.util.ArrayList<String> protocols = new java.util.ArrayList<>();
                for (String protocol : tls.getSupportedProtocols()) {
                    if ("TLSv1.2".equals(protocol) || "TLSv1.3".equals(protocol)) protocols.add(protocol);
                }
                tls.setEnabledProtocols(protocols.toArray(new String[protocols.size()]));
                SSLParameters parameters = tls.getSSLParameters();
                if (host.indexOf(':') < 0 && !host.matches("[0-9.]+")) {
                    parameters.setServerNames(Collections.singletonList(new SNIHostName(host)));
                }
                // Pairing authenticates the exact configured host and leaf pin;
                // a local self-signed certificate need not have a public-PKI SAN.
                // Trust is still pin + validity + standard X509 trust evaluation.
                tls.setSSLParameters(parameters);
                try { tls.startHandshake(); }
                catch (IOException failedHandshake) {
                    if (trust.rejected) throw new Failure("server-mismatch");
                    throw failedHandshake;
                }
                job.requireActive();
                if (!wifi(network)) throw new Failure("wifi-required");
                return request(job, tls, body);
            } catch (Failure failure) {
                throw failure;
            } catch (Exception failedAddress) {
                last = failedAddress;
            } finally {
                try { job.socket.close(); } catch (Exception ignored) { }
            }
        }
        if (last != null) throw last;
        throw new Failure("unreachable");
    }

    private JSONObject request(Job job, SSLSocket tls, byte[] body) throws Exception {
        String authority = job.pairing.endpoint.getRawAuthority();
        String headers = "POST /api/v1/sync HTTP/1.1\r\nHost: " + authority
            + "\r\nAuthorization: Bearer " + job.pairing.credential
            + "\r\nContent-Type: application/json; charset=utf-8\r\nAccept: application/json"
            + "\r\nAccept-Encoding: identity\r\nConnection: close\r\nContent-Length: " + body.length + "\r\n\r\n";
        OutputStream output = tls.getOutputStream();
        output.write(headers.getBytes(StandardCharsets.US_ASCII));
        for (int offset = 0; offset < body.length; offset += 8192) {
            job.requireActive();
            output.write(body, offset, Math.min(8192, body.length - offset));
        }
        output.flush();
        InputStream input = tls.getInputStream();
        String status = line(input, 2048);
        if (!status.matches("HTTP/1\\.[01] [0-9]{3}( .*)?")) throw new Failure("invalid-data");
        int code = Integer.parseInt(status.substring(9, 12));
        int length = -1;
        int headerBytes = status.length();
        String contentType = null;
        for (int count = 0; ; count++) {
            job.requireActive();
            String header = line(input, 4096);
            headerBytes += header.length() + 2;
            if (headerBytes > 32768 || count > 64) throw new Failure("invalid-data");
            if (header.length() == 0) break;
            int colon = header.indexOf(':');
            if (colon < 1) throw new Failure("invalid-data");
            String name = header.substring(0, colon).trim();
            String value = header.substring(colon + 1).trim();
            if ("Content-Length".equalsIgnoreCase(name)) {
                if (length >= 0 || !value.matches("[0-9]{1,9}")) throw new Failure("invalid-data");
                long parsed = Long.parseLong(value);
                if (parsed > RESPONSE_LIMIT) throw new Failure("invalid-data");
                length = (int) parsed;
            } else if ("Content-Type".equalsIgnoreCase(name)) contentType = value;
            else if ("Transfer-Encoding".equalsIgnoreCase(name)
                    || ("Content-Encoding".equalsIgnoreCase(name) && !"identity".equalsIgnoreCase(value))) {
                throw new Failure("invalid-data");
            }
        }
        if (code < 200 || code >= 300) {
            if (code == 401 || code == 403) throw new Failure("pairing-invalid");
            if (code == 400 || code == 409 || code == 413 || code == 415 || code == 422 || code == 507) {
                throw new Failure("invalid-data");
            }
            throw new Failure("unreachable");
        }
        if (length < 0 || contentType == null || !contentType.toLowerCase(java.util.Locale.ROOT).matches("application/json(\\s*;.*)?")) {
            throw new Failure("invalid-data");
        }
        byte[] response = new byte[length];
        for (int offset = 0; offset < length; ) {
            job.requireActive();
            int count = input.read(response, offset, length - offset);
            if (count < 0) throw new Failure("invalid-data");
            offset += count;
        }
        try {
            JSONObject result = new JSONObject(utf8(response));
            exactKeys(result, "serverId", "sessions", "accepted");
            if (!job.pairing.serverId.equals(result.get("serverId"))) throw new Failure("server-mismatch");
            validateSessions(result.getJSONArray("sessions"), Integer.MAX_VALUE);
            JSONArray accepted = result.getJSONArray("accepted");
            if (accepted.length() > 200) throw new Exception();
            for (int i = 0; i < accepted.length(); i++) if (!(accepted.get(i) instanceof String)
                    || !uuid(accepted.getString(i))) throw new Exception();
            return result;
        } catch (Failure mismatch) { throw mismatch; }
        catch (Exception invalidResponse) { throw new Failure("invalid-data"); }
    }

    /** Pin checks precede standard X509 validation against that exact leaf. */
    static final class PinnedTrustManager implements X509TrustManager {
        private final String expected;
        boolean rejected;
        PinnedTrustManager(String expected) { this.expected = expected; }
        @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        @Override public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            throw new CertificateException();
        }
        @Override public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            try {
                if (chain == null || chain.length == 0 || chain.length > 8) throw new CertificateException();
                X509Certificate leaf = chain[0];
                byte[] digest = MessageDigest.getInstance("SHA-256").digest(leaf.getEncoded());
                StringBuilder hex = new StringBuilder();
                for (byte value : digest) hex.append(String.format(java.util.Locale.ROOT, "%02x", value & 255));
                if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                        hex.toString().getBytes(StandardCharsets.US_ASCII))) throw new CertificateException();
                leaf.checkValidity();
                KeyStore anchors = KeyStore.getInstance(KeyStore.getDefaultType());
                anchors.load(null, null);
                anchors.setCertificateEntry("paired-server", leaf);
                TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
                factory.init(anchors);
                for (TrustManager trust : factory.getTrustManagers()) if (trust instanceof X509TrustManager) {
                    ((X509TrustManager) trust).checkServerTrusted(chain, authType);
                    return;
                }
                throw new CertificateException();
            } catch (Exception failure) {
                rejected = true;
                throw new CertificateException();
            }
        }
    }

    private static String line(InputStream input, int limit) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        boolean carriage = false;
        while (bytes.size() <= limit) {
            int value = input.read();
            if (value < 0 || value > 127) throw new IOException();
            if (carriage) {
                if (value != '\n') throw new IOException();
                return new String(bytes.toByteArray(), StandardCharsets.US_ASCII);
            }
            if (value == '\r') carriage = true;
            else if (value < 32 && value != '\t') throw new IOException();
            else bytes.write(value);
        }
        throw new IOException();
    }

    private static String utf8(byte[] bytes) throws Exception {
        return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
    }

    private static boolean uuid(String value) {
        try { return value.equals(UUID.fromString(value).toString()); }
        catch (RuntimeException invalid) { return false; }
    }

    private static void exactKeys(JSONObject value, String... names) throws Exception {
        Set<String> allowed = new HashSet<>(Arrays.asList(names));
        if (value.length() != allowed.size()) throw new Exception();
        for (Iterator<String> keys = value.keys(); keys.hasNext(); ) if (!allowed.contains(keys.next())) throw new Exception();
    }

    private static String text(JSONObject value, String name, int maximum) throws Exception {
        Object raw = value.get(name);
        if (!(raw instanceof String) || ((String) raw).length() == 0 || ((String) raw).length() > maximum) throw new Exception();
        return (String) raw;
    }

    private static long integer(Object value, long minimum, long maximum) throws Exception {
        if (!(value instanceof Integer) && !(value instanceof Long)) throw new Exception();
        long number = ((Number) value).longValue();
        if (number < minimum || number > maximum) throw new Exception();
        return number;
    }

    private static void validateSessions(JSONArray sessions, int maximum) throws Exception {
        if (sessions.length() > maximum) throw new Exception();
        for (int i = 0; i < sessions.length(); i++) {
            JSONObject session = sessions.getJSONObject(i);
            exactKeys(session, "version", "id", "reader", "startedAt", "finishedAt", "day", "levelId", "practiceMode", "tasks");
            integer(session.get("version"), 1, 1);
            if (!uuid(text(session, "id", 36))) throw new Exception();
            String reader = text(session, "reader", 5);
            if (!"luis".equals(reader) && !"viola".equals(reader)) throw new Exception();
            String started = text(session, "startedAt", 40);
            String finished = text(session, "finishedAt", 40);
            if (!started.endsWith("Z") || !finished.endsWith("Z")
                    || Instant.parse(finished).isBefore(Instant.parse(started))) throw new Exception();
            String day = text(session, "day", 10);
            if (!day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) throw new Exception();
            LocalDate.parse(day);
            text(session, "levelId", 64);
            String mode = text(session, "practiceMode", 5);
            if (!"auto".equals(mode) && !"words".equals(mode) && !"mixed".equals(mode)) throw new Exception();
            JSONArray tasks = session.getJSONArray("tasks");
            if (tasks.length() == 0 || tasks.length() > 2000) throw new Exception();
            for (int index = 0; index < tasks.length(); index++) {
                JSONObject task = tasks.getJSONObject(index);
                exactKeys(task, "syllables", "elapsedMs", "timed", "source");
                JSONArray syllables = task.getJSONArray("syllables");
                if (syllables.length() == 0 || syllables.length() > 5) throw new Exception();
                for (int syllable = 0; syllable < syllables.length(); syllable++) {
                    Object raw = syllables.get(syllable);
                    if (!(raw instanceof String) || !((String) raw).matches("[a-zäöüß]{1,24}")) throw new Exception();
                }
                long elapsed = integer(task.get("elapsedMs"), 0, 86400000);
                Object timed = task.get("timed");
                if (!(timed instanceof Boolean) || ((Boolean) timed && (elapsed < 200 || elapsed > 10000))) throw new Exception();
                String source = text(task, "source", 6);
                if (!"auto".equals(source) && !"manual".equals(source)) throw new Exception();
            }
        }
    }

    private JSONObject event(int token, String type) {
        JSONObject detail = new JSONObject();
        put(detail, "token", token);
        put(detail, "type", type);
        put(detail, "configured", pairing != null);
        return detail;
    }

    private JSONObject error(int token, String code) {
        JSONObject detail = event(token, "error");
        put(detail, "code", code);
        return detail;
    }

    private void emit(JSONObject detail) { if (!destroyed) events.emit(detail); }
    private static void put(JSONObject value, String key, Object content) {
        try { value.put(key, content); }
        catch (JSONException invalidValue) { throw new IllegalArgumentException(); }
    }
}
