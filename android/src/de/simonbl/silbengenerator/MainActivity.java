package de.simonbl.silbengenerator;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Offline shell. Every page and resource is read directly from the APK. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/silbengenerator/index.html";
    private FrameLayout container;
    private WebView webView;
    private RewardVideoPlayer rewardPlayer;
    private SpeechReader speechReader;
    private ReadingSync readingSync;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        container = new FrameLayout(this);
        container.setBackgroundColor(Color.rgb(247, 245, 238));
        container.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                boolean full = fullscreenView != null;
                view.setPadding(full ? 0 : insets.getSystemWindowInsetLeft(),
                    full ? 0 : insets.getSystemWindowInsetTop(),
                    full ? 0 : insets.getSystemWindowInsetRight(),
                    full ? 0 : insets.getSystemWindowInsetBottom());
                return insets.consumeSystemWindowInsets();
            }
        });
        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(247, 245, 238));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        // The local reward is only started by the game's explicit milestone action.
        settings.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                if (speechReader != null) speechReader.interrupt();
                if (readingSync != null) readingSync.cancelPending();
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String range = null;
                for (Map.Entry<String, String> header : request.getRequestHeaders().entrySet()) {
                    if ("Range".equalsIgnoreCase(header.getKey())) range = header.getValue();
                }
                return assetResponse(request.getUrl(), request.getMethod(), range);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocal(request.getUrl());
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                fullscreenView = view;
                fullscreenCallback = callback;
                if (speechReader != null) speechReader.interrupt();
                webView.setVisibility(View.GONE);
                container.addView(view, new FrameLayout.LayoutParams(-1, -1));
                setFullscreen(true);
            }

            @Override
            public void onHideCustomView() {
                leaveFullscreen();
            }
        });
        container.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(container);
        rewardPlayer = new RewardVideoPlayer(this, container, (token, stateName) -> {
            // Both arguments are generated locally: integer request and fixed event names.
            webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('silben-video',{detail:{token:" + token + ",state:'" + stateName + "'}}))", null);
        });
        speechReader = new SpeechReader(this, detail -> {
            if (!isTrustedPage()) return;
            // Spoken text is serialized as JSON data, never as JavaScript code.
            String encoded = JSONObject.quote(detail.toString()).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
            webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('silben-speech',{detail:JSON.parse(" + encoded + ")}))", null);
        });
        readingSync = new ReadingSync(this, detail -> {
            if (!isTrustedPage()) return;
            String encoded = JSONObject.quote(detail.toString()).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
            webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('silben-sync',{detail:JSON.parse(" + encoded + ")}))", null);
        });
        webView.addJavascriptInterface(new RewardBridge(), "SilbenReward");
        webView.addJavascriptInterface(new SpeechBridge(), "SilbenSpeech");
        webView.addJavascriptInterface(new SyncBridge(), "SilbenSync");
        webView.loadUrl(START_URL);
    }

    /** No URL/file access is exposed; only the one bundled reward can be played. */
    public final class RewardBridge {
        @JavascriptInterface public void play(int token, boolean muted, int syllables) {
            runOnUiThread(() -> {
                if (!isTrustedPage()) return;
                if (speechReader != null) speechReader.interrupt();
                rewardPlayer.play(token, muted, syllables);
            });
        }
        @JavascriptInterface public void pause(int token) { runOnUiThread(() -> rewardPlayer.pause(token)); }
        @JavascriptInterface public void resume(int token) { runOnUiThread(() -> rewardPlayer.resume(token)); }
        @JavascriptInterface public void stop(int token) { runOnUiThread(() -> rewardPlayer.stop(token)); }
    }

    /** No text, audio, URLs or recognizer selection can be supplied by a page. */
    public final class SpeechBridge {
        @JavascriptInterface public void check(int token) {
            runOnUiThread(() -> { if (isTrustedPage()) speechReader.check(token); });
        }
        @JavascriptInterface public void start(int token) {
            runOnUiThread(() -> { if (isTrustedPage()) speechReader.start(token); });
        }
        @JavascriptInterface public void stop(int token) {
            runOnUiThread(() -> { if (isTrustedPage()) speechReader.stop(token); });
        }
    }

    /** Optional local statistics only; credentials remain in private native storage. */
    public final class SyncBridge {
        @JavascriptInterface public void configure(int token, String connectionCode) {
            runOnUiThread(() -> { if (isTrustedPage()) readingSync.configure(token, connectionCode); });
        }
        @JavascriptInterface public void sync(int token, String payload) {
            runOnUiThread(() -> { if (isTrustedPage()) readingSync.sync(token, payload); });
        }
        @JavascriptInterface public void status(int token) {
            runOnUiThread(() -> { if (isTrustedPage()) readingSync.status(token); });
        }
        @JavascriptInterface public void clear(int token) {
            runOnUiThread(() -> { if (isTrustedPage()) readingSync.clear(token); });
        }
    }

    private boolean isTrustedPage() {
        String url = webView == null ? null : webView.getUrl();
        return url != null && isLocal(Uri.parse(url));
    }

    private static boolean isLocal(Uri uri) {
        String path = uri.getPath();
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443)
            && path != null && path.startsWith("/silbengenerator/")
            && !path.contains("..") && !path.contains("\\");
    }

    private WebResourceResponse assetResponse(Uri uri, String method, String range) {
        if (!isLocal(uri) || !"GET".equals(method)) return errorResponse(403, "Forbidden");
        String path = uri.getPath().substring(1);
        if (path.endsWith("/")) path += "index.html";
        try {
            InputStream stream = getAssets().open(path);
            String mime = mimeType(path);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("X-Content-Type-Options", "nosniff");
            if (mime.startsWith("video/")) {
                byte[] data;
                try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
                    data = output.toByteArray();
                }
                MediaRange part = MediaRange.parse(range, data.length);
                headers.put("Accept-Ranges", "bytes");
                if (part == null) {
                    headers.put("Content-Range", "bytes */" + data.length);
                    return new WebResourceResponse(mime, null, 416, "Range Not Satisfiable", headers, new ByteArrayInputStream(new byte[0]));
                }
                headers.put("Content-Length", String.valueOf(part.end - part.start + 1));
                if (range != null) headers.put("Content-Range", "bytes " + part.start + "-" + part.end + "/" + data.length);
                return new WebResourceResponse(mime, null, range == null ? 200 : 206, range == null ? "OK" : "Partial Content", headers,
                    new ByteArrayInputStream(data, part.start, part.end - part.start + 1));
            }
            String encoding = mime.startsWith("font/") || (mime.startsWith("image/") && !mime.endsWith("svg+xml")) ? null : "UTF-8";
            return new WebResourceResponse(mime, encoding, 200, "OK", headers, stream);
        } catch (IOException missing) {
            return errorResponse(404, "Not Found");
        }
    }

    private static WebResourceResponse errorResponse(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason,
            new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeType(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg")) return "image/jpeg";
        if (path.endsWith(".mp4")) return "video/mp4";
        if (path.endsWith(".ttf")) return "font/ttf";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    private void setFullscreen(boolean full) {
        getWindow().getDecorView().setSystemUiVisibility(full
            ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        container.requestApplyInsets();
    }

    private void leaveFullscreen() {
        if (fullscreenView == null) return;
        container.removeView(fullscreenView);
        fullscreenView = null;
        webView.setVisibility(View.VISIBLE);
        setFullscreen(false);
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        if (callback != null) callback.onCustomViewHidden();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) setFullscreen(fullscreenView != null);
    }

    @Override
    public void onBackPressed() {
        if (rewardPlayer != null && rewardPlayer.back()) return;
        if (fullscreenView != null) leaveFullscreen();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        if (speechReader != null) speechReader.onPause();
        if (rewardPlayer != null) rewardPlayer.setForeground(false);
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        if (rewardPlayer != null) rewardPlayer.setForeground(true);
        if (speechReader != null) speechReader.onResume();
    }

    @Override
    protected void onStop() {
        if (speechReader != null) speechReader.onStop();
        super.onStop();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (speechReader != null) speechReader.onRequestPermissionsResult(requestCode, grantResults);
    }

    @Override
    protected void onDestroy() {
        if (readingSync != null) readingSync.destroy();
        if (speechReader != null) speechReader.destroy();
        if (rewardPlayer != null) rewardPlayer.stop();
        container.removeAllViews();
        webView.destroy();
        super.onDestroy();
    }
}
