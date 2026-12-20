package de.simonbl.silbengenerator;

import android.app.Activity;
import android.graphics.Color;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.VideoView;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.text.NumberFormat;
import java.util.Locale;

/** Fixed, local APK video played by Android, independent of WebView autoplay. */
public final class RewardVideoPlayer {
    public interface Listener { void event(int token, String state); }
    private final Activity activity;
    private final FrameLayout container;
    private final Listener listener;
    private File clip;
    private LinearLayout layer;
    private VideoView video;
    private int token;
    private boolean foreground = true;
    private boolean suspended;
    private boolean prepared;

    public RewardVideoPlayer(Activity activity, FrameLayout container, Listener listener) {
        this.activity = activity; this.container = container; this.listener = listener;
        // Refresh on each app launch, so an updated APK never uses an old cache copy.
        File cached = new File(activity.getCacheDir(), "six-seven.mp4");
        try (InputStream input = activity.getAssets().open("silbengenerator/media/six-seven.mp4");
             FileOutputStream output = new FileOutputStream(cached)) {
            byte[] buffer = new byte[8192]; int read;
            while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            clip = cached;
        } catch (IOException unavailable) { clip = null; }
    }

    private int dp(int value) { return Math.round(value * activity.getResources().getDisplayMetrics().density); }

    public void play(final int request, final boolean muted, int syllables) {
        if (request <= 0 || syllables <= 0) return;
        if (request == token && video != null) { resume(request); return; }
        stop();
        if (clip == null) { listener.event(request, "error"); return; }
        token = request; suspended = false; prepared = false;
        layer = new LinearLayout(activity);
        layer.setOrientation(LinearLayout.VERTICAL);
        layer.setPadding(dp(12), dp(8), dp(12), dp(8));
        layer.setBackgroundColor(Color.rgb(247, 245, 238));
        TextView title = new TextView(activity);
        title.setText(NumberFormat.getIntegerInstance(Locale.GERMAN).format(syllables) + " Silben geschafft!");
        title.setTextSize(20); title.setTextColor(Color.rgb(37, 62, 56));
        title.setGravity(Gravity.CENTER); title.setPadding(0, 0, 0, dp(8));
        layer.addView(title, new LinearLayout.LayoutParams(-1, -2));
        FrameLayout screen = new FrameLayout(activity);
        screen.setBackgroundColor(Color.rgb(21, 27, 24));
        layer.addView(screen, new LinearLayout.LayoutParams(-1, 0, 1));
        final VideoView current = new VideoView(activity);
        video = current;
        current.setKeepScreenOn(true);
        current.setAudioFocusRequest(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
        screen.addView(current, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        Button skip = new Button(activity);
        skip.setText("Weiterlesen"); skip.setAllCaps(false); skip.setTextSize(14);
        skip.setTextColor(Color.rgb(49, 92, 76)); skip.setMinHeight(dp(44));
        skip.setOnClickListener(v -> finish(request, "ended"));
        LinearLayout.LayoutParams button = new LinearLayout.LayoutParams(-2, -2);
        button.gravity = Gravity.END; button.topMargin = dp(6);
        layer.addView(skip, button);
        container.addView(layer, new FrameLayout.LayoutParams(-1, -1));
        skip.requestFocus();
        current.setOnPreparedListener(player -> {
            if (request != token || video != current) return;
            prepared = true;
            player.setLooping(false); player.setVolume(muted ? 0f : 1f, muted ? 0f : 1f);
            if (foreground && !suspended) current.start();
        });
        current.setOnInfoListener((player, what, extra) -> {
            if (request == token && video == current && what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) listener.event(request, "playing");
            return false;
        });
        current.setOnCompletionListener(player -> finish(request, "ended"));
        current.setOnErrorListener((player, what, extra) -> { finish(request, "error"); return true; });
        try { current.setVideoURI(Uri.fromFile(clip)); }
        catch (RuntimeException unavailable) { finish(request, "error"); }
    }

    public void pause(int request) {
        if (request != token || video == null) return;
        suspended = true;
        if (prepared) video.pause();
    }
    public void resume(int request) {
        if (request != token || video == null) return;
        suspended = false;
        if (foreground && prepared) video.start();
    }
    public void setForeground(boolean visible) {
        foreground = visible;
        if (video != null && prepared) {
            if (visible && !suspended) video.start(); else video.pause();
        }
    }
    public void stop(int request) { if (request == token) stop(); }
    public void stop() {
        token = 0; prepared = false; suspended = false;
        VideoView previous = video; video = null;
        if (previous != null) previous.stopPlayback();
        if (layer != null) { container.removeView(layer); layer = null; }
    }
    private void finish(int request, String state) {
        if (request != token) return;
        stop(); listener.event(request, state);
    }
    public boolean back() {
        if (token == 0) return false;
        finish(token, "ended"); return true;
    }
}
