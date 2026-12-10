package dev.waqt.app;

import android.content.Context;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.TextView;

/**
 * Small, non-interactive pill shown at the bottom of the screen while the user is in an Android
 * Settings page opened by the setup guide. It only displays text passed in by the app; it never
 * reads the content of other apps. Dismissed after N seconds or when waqt. returns to the front.
 */
public final class WaqtSettingsHint {
    private static final Handler HANDLER = new Handler(Looper.getMainLooper());
    private static View current;
    private static Runnable pendingDismiss;

    private WaqtSettingsHint() {}

    public static synchronized void show(final Context context, final String text, final int seconds, final boolean dark) {
        final Context app = context.getApplicationContext();
        if (text == null || text.isEmpty() || !Settings.canDrawOverlays(app)) return;
        HANDLER.post(new Runnable() {
            @Override public void run() { showOnMain(app, text, seconds, dark); }
        });
    }

    public static void dismiss() {
        HANDLER.post(new Runnable() {
            @Override public void run() { dismissOnMain(); }
        });
    }

    private static void showOnMain(Context app, String text, int seconds, boolean dark) {
        dismissOnMain();
        WindowManager wm = (WindowManager) app.getSystemService(Context.WINDOW_SERVICE);
        if (wm == null) return;
        float d = app.getResources().getDisplayMetrics().density;

        TextView pill = new TextView(app);
        pill.setText(text);
        pill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        pill.setTextColor(dark ? 0xFFF3EEE4 : 0xFF1E1B16);
        pill.setGravity(Gravity.CENTER);
        pill.setPadding((int) (20 * d), (int) (12 * d), (int) (20 * d), (int) (12 * d));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(dark ? 0xF2151412 : 0xF2FCFBF8);
        bg.setCornerRadius(999 * d);
        bg.setStroke((int) Math.max(1, d), dark ? 0xFFE9A954 : 0xFFA8661C);
        pill.setBackground(bg);

        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        p.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        p.y = (int) (72 * d);
        p.horizontalMargin = 0.04f;
        try {
            wm.addView(pill, p);
        } catch (Exception ignored) {
            return;
        }
        current = pill;
        pendingDismiss = new Runnable() {
            @Override public void run() { dismissOnMain(); }
        };
        HANDLER.postDelayed(pendingDismiss, Math.max(3, Math.min(seconds, 60)) * 1000L);
    }

    private static void dismissOnMain() {
        if (pendingDismiss != null) {
            HANDLER.removeCallbacks(pendingDismiss);
            pendingDismiss = null;
        }
        View v = current;
        current = null;
        if (v == null) return;
        try {
            WindowManager wm = (WindowManager) v.getContext().getSystemService(Context.WINDOW_SERVICE);
            if (wm != null) wm.removeViewImmediate(v);
        } catch (Exception ignored) {
        }
    }
}
