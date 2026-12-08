package dev.waqt.app;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class WaqtOverlayManager {
    private static WaqtOverlayManager instance;

    private final Context appContext;
    private final WindowManager windowManager;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private View overlayView;
    private Runnable khushuTicker;

    private WaqtOverlayManager(Context context) {
        this.appContext = context.getApplicationContext();
        this.windowManager = (WindowManager) appContext.getSystemService(Context.WINDOW_SERVICE);
    }

    public static synchronized WaqtOverlayManager getInstance(Context context) {
        if (instance == null) {
            instance = new WaqtOverlayManager(context);
        }
        return instance;
    }

    public synchronized void showIfNotShowing(String prayerTitle, boolean khushuMode) {
        if (!Settings.canDrawOverlays(appContext)) return;
        if (overlayView != null) return;

        WaqtPrefs prefs = new WaqtPrefs(appContext);
        boolean dark = prefs.isDarkTheme();

        int bgColor = dark ? Color.parseColor("#0A0A0C") : Color.parseColor("#F6F4EF");
        int cardColor = dark ? Color.parseColor("#141418") : Color.parseColor("#FFFFFF");
        int textColor = dark ? Color.parseColor("#F5F4F0") : Color.parseColor("#16161A");
        int mutedColor = dark ? Color.parseColor("#9E9B93") : Color.parseColor("#5B5851");
        int accentColor = dark ? Color.parseColor("#E8A85A") : Color.parseColor("#A35812");
        int accentText = dark ? Color.parseColor("#0A0A0C") : Color.parseColor("#FFFFFF");

        LinearLayout root = new LinearLayout(appContext);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        root.setBackgroundColor(bgColor);
        int pad = dp(24);
        root.setPadding(pad, dp(48), pad, dp(36));

        renderContent(root, prayerTitle, khushuMode, prefs, cardColor, textColor, mutedColor, accentColor, accentText);

        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.CENTER;

        try {
            windowManager.addView(root, params);
            overlayView = root;
        } catch (Exception ignored) {
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private void renderContent(
            LinearLayout root,
            String prayerTitle,
            boolean khushuMode,
            WaqtPrefs prefs,
            int cardColor,
            int textColor,
            int mutedColor,
            int accentColor,
            int accentText
    ) {
        root.removeAllViews();
        stopTicker();

        TextView badge = new TextView(appContext);
        badge.setText(khushuMode ? "KHUSHU MODE · DUNYA ON PAUSE" : "WAQT · ADHAN ACTIVE");
        badge.setTextColor(accentColor);
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        badge.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        root.addView(badge);

        TextView title = new TextView(appContext);
        title.setText(prayerTitle != null ? prayerTitle : "Prayer Time");
        title.setTextColor(textColor);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 38);
        title.setTypeface(Typeface.SERIF, Typeface.NORMAL);
        title.setPadding(0, dp(8), 0, dp(8));
        root.addView(title);

        TextView sub = new TextView(appContext);
        sub.setText(khushuMode
                ? "Stay locked in for 10 minutes. Returning to social apps brings this reminder right back."
                : "Pause your feed. Your screen will still be here in 10 minutes.");
        sub.setTextColor(mutedColor);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        sub.setPadding(0, 0, 0, dp(16));
        root.addView(sub);

        // Arabic Verse Card
        LinearLayout card = new LinearLayout(appContext);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(cardColor);
        cardBg.setCornerRadius(dp(18));
        cardBg.setStroke(dp(1), Color.argb(40, 232, 168, 90));
        card.setBackground(cardBg);
        card.setPadding(dp(16), dp(16), dp(16), dp(16));

        TextView arabic = new TextView(appContext);
        arabic.setText(khushuMode
                ? "قَدْ أَفْلَحَ الْمُؤْمِنُونَ ۝ الَّذِينَ هُمْ فِي صَلَاتِهِمْ خَاشِعُونَ"
                : "إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا");
        arabic.setTextColor(textColor);
        arabic.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        arabic.setGravity(Gravity.END);
        card.addView(arabic);

        TextView cite = new TextView(appContext);
        cite.setText(khushuMode
                ? "\"Successful indeed are the believers—those who are humbly focused in their prayers.\" (23:1-2)"
                : "\"Indeed, prayer has been decreed upon the believers at specified times.\" (4:103)");
        cite.setTextColor(mutedColor);
        cite.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        cite.setPadding(0, dp(8), 0, 0);
        card.addView(cite);

        root.addView(card);

        if (khushuMode) {
            TextView timerView = new TextView(appContext);
            timerView.setTextColor(accentColor);
            timerView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 44);
            timerView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            timerView.setGravity(Gravity.CENTER);
            timerView.setPadding(0, dp(24), 0, dp(24));
            root.addView(timerView);

            khushuTicker = new Runnable() {
                @Override
                public void run() {
                    long remMs = Math.max(0L, prefs.getKhushuUntilMs() - System.currentTimeMillis());
                    long secs = remMs / 1000L;
                    long m = secs / 60L;
                    long s = secs % 60L;
                    timerView.setText(String.format("%02d:%02d", m, s));
                    if (remMs <= 0L) {
                        prefs.completeKhushu(10);
                        dismiss();
                        openWaqtApp();
                    } else {
                        handler.postDelayed(this, 500L);
                    }
                }
            };
            handler.post(khushuTicker);

            TextView doneBtn = makeButton("I Have Prayed · Open Waqt", accentColor, accentText);
            doneBtn.setOnClickListener(v -> {
                prefs.completeKhushu(10);
                dismiss();
                openWaqtApp();
            });
            root.addView(doneBtn);
        } else {
            LinearLayout spacer = new LinearLayout(appContext);
            spacer.setPadding(0, dp(20), 0, 0);
            root.addView(spacer);

            TextView lockBtn = makeButton("Enter Prayer (10 min)", accentColor, accentText);
            lockBtn.setOnClickListener(v -> {
                prefs.startKhushuMinutes(10);
                renderContent(root, prayerTitle, true, prefs, cardColor, textColor, mutedColor, accentColor, accentText);
            });
            root.addView(lockBtn);

            TextView snoozeBtn = makeButton("Hold 5s to Snooze (5 min)", cardColor, mutedColor);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );
            lp.topMargin = dp(12);
            snoozeBtn.setLayoutParams(lp);

            final Runnable[] holdTick = new Runnable[1];
            final long[] holdStart = new long[1];
            snoozeBtn.setOnTouchListener((v, event) -> {
                int action = event.getAction();
                if (action == MotionEvent.ACTION_DOWN) {
                    holdStart[0] = System.currentTimeMillis();
                    holdTick[0] = new Runnable() {
                        @Override
                        public void run() {
                            long elapsed = System.currentTimeMillis() - holdStart[0];
                            if (elapsed >= 5000L) {
                                prefs.addSnooze5Min();
                                dismiss();
                                return;
                            }
                            double rem = (5000L - elapsed) / 1000.0;
                            snoozeBtn.setText(String.format("Keep holding (%.1fs)...", rem));
                            handler.postDelayed(this, 100L);
                        }
                    };
                    handler.post(holdTick[0]);
                    return true;
                } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                    if (holdTick[0] != null) handler.removeCallbacks(holdTick[0]);
                    snoozeBtn.setText("Hold 5s to Snooze (5 min)");
                    return true;
                }
                return false;
            });
            root.addView(snoozeBtn);
        }
    }

    private TextView makeButton(String label, int bgColor, int fgColor) {
        TextView btn = new TextView(appContext);
        btn.setText(label);
        btn.setTextColor(fgColor);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setGravity(Gravity.CENTER);
        btn.setPadding(dp(16), dp(15), dp(16), dp(15));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(bgColor);
        bg.setCornerRadius(dp(16));
        btn.setBackground(bg);
        return btn;
    }

    private void openWaqtApp() {
        Intent intent = new Intent(appContext, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        appContext.startActivity(intent);
    }

    private void stopTicker() {
        if (khushuTicker != null) {
            handler.removeCallbacks(khushuTicker);
            khushuTicker = null;
        }
    }

    public synchronized void dismiss() {
        stopTicker();
        if (overlayView != null) {
            try {
                windowManager.removeView(overlayView);
            } catch (Exception ignored) {
            }
            overlayView = null;
        }
    }

    private int dp(int val) {
        return Math.round(val * appContext.getResources().getDisplayMetrics().density);
    }
}
