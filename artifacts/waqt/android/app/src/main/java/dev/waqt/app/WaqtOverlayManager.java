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
import android.widget.ScrollView;
import android.widget.TextView;

public final class WaqtOverlayManager {
    private static final int[] DURATION_OPTIONS = {5, 10, 15, 20, 30};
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
        String lang = prefs.getLang();

        int bgColor = dark ? Color.parseColor("#0A0A0C") : Color.parseColor("#F6F4EF");
        int cardColor = dark ? Color.parseColor("#141418") : Color.parseColor("#FFFFFF");
        int textColor = dark ? Color.parseColor("#F5F4F0") : Color.parseColor("#16161A");
        int mutedColor = dark ? Color.parseColor("#9E9B93") : Color.parseColor("#5B5851");
        int accentColor = dark ? Color.parseColor("#E8A85A") : Color.parseColor("#A35812");
        int accentText = dark ? Color.parseColor("#0A0A0C") : Color.parseColor("#FFFFFF");

        ScrollView scroll = new ScrollView(appContext);
        scroll.setBackgroundColor(bgColor);
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(appContext);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        root.setLayoutDirection(WaqtStrings.isRtl(lang) ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        int pad = dp(24);
        root.setPadding(pad, dp(48), pad, dp(36));
        scroll.addView(root, new ScrollView.LayoutParams(
                ScrollView.LayoutParams.MATCH_PARENT,
                ScrollView.LayoutParams.WRAP_CONTENT
        ));

        renderContent(root, prayerTitle, khushuMode, prefs, lang, cardColor, textColor, mutedColor, accentColor, accentText);

        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.CENTER;

        try {
            windowManager.addView(scroll, params);
            overlayView = scroll;
        } catch (Exception ignored) {
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private void renderContent(
            LinearLayout root,
            String prayerTitle,
            boolean khushuMode,
            WaqtPrefs prefs,
            String lang,
            int cardColor,
            int textColor,
            int mutedColor,
            int accentColor,
            int accentText
    ) {
        root.removeAllViews();
        stopTicker();

        TextView badge = new TextView(appContext);
        badge.setText(WaqtStrings.badge(lang, khushuMode));
        badge.setTextColor(accentColor);
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        badge.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        root.addView(badge);

        TextView title = new TextView(appContext);
        title.setText(prayerTitle != null && !prayerTitle.isEmpty() ? prayerTitle : WaqtStrings.prayerTimeTitle(lang));
        title.setTextColor(textColor);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 36);
        title.setTypeface(Typeface.SERIF, Typeface.NORMAL);
        title.setPadding(0, dp(8), 0, dp(8));
        root.addView(title);

        TextView sub = new TextView(appContext);
        sub.setText(WaqtStrings.subtitle(lang, khushuMode));
        sub.setTextColor(mutedColor);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        sub.setPadding(0, 0, 0, dp(16));
        root.addView(sub);

        // Verse Card with Surah header, Arabic, active language, and Bahasa Indonesia
        LinearLayout card = new LinearLayout(appContext);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(cardColor);
        cardBg.setCornerRadius(dp(18));
        cardBg.setStroke(dp(1), Color.argb(40, 232, 168, 90));
        card.setBackground(cardBg);
        card.setPadding(dp(16), dp(14), dp(16), dp(16));

        TextView surah = new TextView(appContext);
        surah.setText(WaqtStrings.surahLabel(lang, khushuMode));
        surah.setTextColor(accentColor);
        surah.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        surah.setTypeface(Typeface.DEFAULT_BOLD);
        surah.setPadding(0, 0, 0, dp(8));
        card.addView(surah);

        TextView arabic = new TextView(appContext);
        arabic.setText(khushuMode
                ? "قَدْ أَفْلَحَ الْمُؤْمِنُونَ ۝ الَّذِينَ هُمْ فِي صَلَاتِهِمْ خَاشِعُونَ"
                : "إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا");
        arabic.setTextColor(textColor);
        arabic.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        arabic.setGravity(Gravity.END);
        card.addView(arabic);

        String primaryMeaning = WaqtStrings.verseMeaning(lang, khushuMode);
        if (!primaryMeaning.isEmpty()) {
            TextView meaning = new TextView(appContext);
            meaning.setText(primaryMeaning);
            meaning.setTextColor(mutedColor);
            meaning.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            meaning.setPadding(0, dp(8), 0, 0);
            card.addView(meaning);
        }

        if (!"id".equals(lang)) {
            TextView idMeaning = new TextView(appContext);
            idMeaning.setText(WaqtStrings.verseMeaningId(khushuMode));
            idMeaning.setTextColor(mutedColor);
            idMeaning.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            idMeaning.setPadding(0, dp(6), 0, 0);
            card.addView(idMeaning);
        }

        root.addView(card);

        if (khushuMode) {
            TextView timerView = new TextView(appContext);
            timerView.setTextColor(accentColor);
            timerView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 44);
            timerView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            timerView.setGravity(Gravity.CENTER);
            timerView.setPadding(0, dp(22), 0, dp(18));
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
                        prefs.completeKhushu();
                        dismiss();
                        openWaqtApp();
                    } else {
                        handler.postDelayed(this, 500L);
                    }
                }
            };
            handler.post(khushuTicker);

            TextView doneBtn = makeButton(WaqtStrings.finishedBtn(lang), accentColor, accentText);
            doneBtn.setOnClickListener(v -> {
                prefs.completeKhushu();
                dismiss();
                openWaqtApp();
            });
            root.addView(doneBtn);

            TextView extendBtn = makeButton(WaqtStrings.plusFiveBtn(lang), cardColor, textColor);
            LinearLayout.LayoutParams extLp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );
            extLp.topMargin = dp(10);
            extendBtn.setLayoutParams(extLp);
            extendBtn.setOnClickListener(v -> {
                prefs.extendKhushuMinutes(5);
            });
            root.addView(extendBtn);
        } else {
            final int[] selectedMin = new int[]{prefs.getKhushuDurationMin()};

            TextView durLabel = new TextView(appContext);
            durLabel.setText(WaqtStrings.durationLabel(lang));
            durLabel.setTextColor(mutedColor);
            durLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            durLabel.setPadding(0, dp(18), 0, dp(8));
            root.addView(durLabel);

            LinearLayout chipRow = new LinearLayout(appContext);
            chipRow.setOrientation(LinearLayout.HORIZONTAL);
            chipRow.setGravity(Gravity.CENTER_VERTICAL);
            root.addView(chipRow);

            final TextView[] chipViews = new TextView[DURATION_OPTIONS.length];
            final TextView lockBtn = makeButton(WaqtStrings.enterPrayerBtn(lang, selectedMin[0]), accentColor, accentText);

            Runnable refreshChips = () -> {
                for (int i = 0; i < DURATION_OPTIONS.length; i++) {
                    boolean active = DURATION_OPTIONS[i] == selectedMin[0];
                    TextView chip = chipViews[i];
                    GradientDrawable bg = new GradientDrawable();
                    bg.setColor(active ? accentColor : cardColor);
                    bg.setCornerRadius(dp(999));
                    bg.setStroke(dp(1), active ? accentColor : Color.argb(55, 158, 155, 147));
                    chip.setBackground(bg);
                    chip.setTextColor(active ? accentText : textColor);
                }
                lockBtn.setText(WaqtStrings.enterPrayerBtn(lang, selectedMin[0]));
            };

            for (int i = 0; i < DURATION_OPTIONS.length; i++) {
                final int mins = DURATION_OPTIONS[i];
                TextView chip = new TextView(appContext);
                chip.setText(WaqtStrings.minChip(lang, mins));
                chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                chip.setTypeface(Typeface.DEFAULT_BOLD);
                chip.setGravity(Gravity.CENTER);
                chip.setPadding(dp(10), dp(10), dp(10), dp(10));
                LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                        0,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        1f
                );
                if (i > 0) clp.setMarginStart(dp(6));
                chip.setLayoutParams(clp);
                chip.setOnClickListener(v -> {
                    selectedMin[0] = mins;
                    prefs.setKhushuDurationMin(mins);
                    refreshChips.run();
                });
                chipViews[i] = chip;
                chipRow.addView(chip);
            }
            refreshChips.run();

            LinearLayout.LayoutParams lockLp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );
            lockLp.topMargin = dp(16);
            lockBtn.setLayoutParams(lockLp);
            lockBtn.setOnClickListener(v -> {
                prefs.startKhushuMinutes(selectedMin[0]);
                renderContent(root, prayerTitle, true, prefs, lang, cardColor, textColor, mutedColor, accentColor, accentText);
            });
            root.addView(lockBtn);

            TextView snoozeBtn = makeButton(WaqtStrings.holdSnoozeBtn(lang), cardColor, mutedColor);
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
                            snoozeBtn.setText(WaqtStrings.keepHoldingBtn(lang, rem));
                            handler.postDelayed(this, 100L);
                        }
                    };
                    handler.post(holdTick[0]);
                    return true;
                } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                    if (holdTick[0] != null) handler.removeCallbacks(holdTick[0]);
                    snoozeBtn.setText(WaqtStrings.holdSnoozeBtn(lang));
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
