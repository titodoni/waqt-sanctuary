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
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.Locale;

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

        // Same hex values as constants/colors.ts (DESIGN_SYSTEM.md 1.1 and 1.3).
        Theme th = new Theme(dark);
        int bgColor = th.bg;

        ScrollView scroll = new ScrollView(appContext);
        scroll.setBackgroundColor(bgColor);
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(appContext);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setLayoutDirection(WaqtStrings.isRtl(lang) ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        int pad = dp(24);
        root.setPadding(pad, dp(40), pad, dp(32));
        scroll.addView(root, new ScrollView.LayoutParams(
                ScrollView.LayoutParams.MATCH_PARENT,
                ScrollView.LayoutParams.WRAP_CONTENT
        ));

        renderContent(root, prayerTitle, khushuMode, prefs, lang, th);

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
            Theme th
    ) {
        root.removeAllViews();
        stopTicker();
        final boolean rtl = WaqtStrings.isRtl(lang);
        root.setGravity(Gravity.CENTER_HORIZONTAL);

        // Brand mark over a warm radial glow (same idea as BrandMark halo + skyGlow).
        FrameLayout hero = new FrameLayout(appContext);
        View glow = new View(appContext);
        GradientDrawable glowBg = new GradientDrawable();
        glowBg.setShape(GradientDrawable.OVAL);
        glowBg.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        glowBg.setGradientRadius(dp(84));
        glowBg.setColors(new int[]{th.glow, Color.TRANSPARENT});
        glow.setBackground(glowBg);
        hero.addView(glow, new FrameLayout.LayoutParams(dp(168), dp(168), Gravity.CENTER));
        ImageView mark = new ImageView(appContext);
        mark.setImageDrawable(new WaqtGlyphs.Mark(th.accent));
        mark.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        hero.addView(mark, new FrameLayout.LayoutParams(dp(84), dp(84), Gravity.CENTER));
        root.addView(hero, new LinearLayout.LayoutParams(dp(168), dp(168)));

        TextView badge = new TextView(appContext);
        badge.setText(WaqtStrings.badge(lang, khushuMode));
        badge.setTextColor(th.accentText2);
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setGravity(Gravity.CENTER);
        badge.setPadding(dp(14), dp(6), dp(14), dp(6));
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setColor(th.badgeGold);
        badgeBg.setCornerRadius(dp(999));
        badge.setBackground(badgeBg);
        root.addView(badge, centered(0));

        TextView title = new TextView(appContext);
        title.setText(prayerTitle != null && !prayerTitle.isEmpty() ? prayerTitle : WaqtStrings.prayerTimeTitle(lang));
        title.setTextColor(th.text);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 32);
        title.setTypeface(Typeface.SERIF, Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        if (rtl) title.setLineSpacing(0f, 1.4f);
        title.setPadding(0, dp(12), 0, dp(6));
        root.addView(title, centered(0));

        TextView sub = new TextView(appContext);
        sub.setText(WaqtStrings.subtitle(lang, khushuMode));
        sub.setTextColor(th.soft);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        sub.setGravity(Gravity.CENTER);
        sub.setLineSpacing(0f, rtl ? 1.6f : 1.2f);
        sub.setPadding(0, 0, 0, dp(16));
        root.addView(sub, centered(0));

        // Verse card (moon tint). The verse body scrolls when it is taller than ~30% of the screen,
        // so the buttons below always stay on a 360x640 display.
        LinearLayout card = new LinearLayout(appContext);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable cardBg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, th.tintMoon);
        cardBg.setCornerRadius(dp(18));
        cardBg.setStroke(dp(1), th.border);
        card.setBackground(cardBg);
        card.setPadding(dp(16), dp(14), dp(16), dp(14));

        TextView surah = new TextView(appContext);
        surah.setText(WaqtStrings.surahLabel(lang, khushuMode));
        surah.setTextColor(th.accentText2);
        surah.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        surah.setTypeface(Typeface.DEFAULT_BOLD);
        surah.setGravity(Gravity.CENTER);
        surah.setPadding(0, 0, 0, dp(8));
        card.addView(surah, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        int maxVerseH = Math.max(dp(120), Math.round(appContext.getResources().getDisplayMetrics().heightPixels * 0.30f));
        CappedScrollView verseScroll = new CappedScrollView(appContext, maxVerseH);
        verseScroll.setVerticalScrollBarEnabled(false);
        verseScroll.setOverScrollMode(View.OVER_SCROLL_NEVER);
        LinearLayout verseBody = new LinearLayout(appContext);
        verseBody.setOrientation(LinearLayout.VERTICAL);
        verseScroll.addView(verseBody, new ScrollView.LayoutParams(
                ScrollView.LayoutParams.MATCH_PARENT, ScrollView.LayoutParams.WRAP_CONTENT));

        TextView arabic = new TextView(appContext);
        arabic.setText(WaqtStrings.verseArabic(khushuMode));
        arabic.setTextColor(th.text);
        arabic.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        arabic.setGravity(Gravity.CENTER);
        arabic.setTextDirection(View.TEXT_DIRECTION_RTL);
        arabic.setLineSpacing(0f, 1.7f);
        verseBody.addView(arabic);

        String primaryMeaning = WaqtStrings.verseMeaning(lang, khushuMode);
        if (!primaryMeaning.isEmpty()) {
            TextView meaning = new TextView(appContext);
            meaning.setText(primaryMeaning);
            meaning.setTextColor(th.soft);
            meaning.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            meaning.setGravity(Gravity.CENTER);
            meaning.setLineSpacing(0f, 1.2f);
            meaning.setPadding(0, dp(10), 0, 0);
            verseBody.addView(meaning);
        }
        card.addView(verseScroll, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        root.addView(card, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        if (khushuMode) {
            // Countdown card: raised surface, label + large gold time (same look as the in-app ring state).
            LinearLayout timerCard = new LinearLayout(appContext);
            timerCard.setOrientation(LinearLayout.VERTICAL);
            timerCard.setGravity(Gravity.CENTER);
            timerCard.setPadding(dp(16), dp(14), dp(16), dp(14));
            GradientDrawable tbg = new GradientDrawable();
            tbg.setColor(th.cardRaised);
            tbg.setCornerRadius(dp(18));
            tbg.setStroke(dp(1), th.border);
            timerCard.setBackground(tbg);

            TextView timerLabel = new TextView(appContext);
            timerLabel.setText(WaqtStrings.timeLeftLabel(lang));
            timerLabel.setTextColor(th.soft);
            timerLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            timerLabel.setGravity(Gravity.CENTER);
            timerCard.addView(timerLabel);

            TextView timerView = new TextView(appContext);
            timerView.setTextColor(th.accentText2);
            timerView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 48);
            timerView.setTypeface(Typeface.SERIF, Typeface.BOLD);
            timerView.setGravity(Gravity.CENTER);
            timerView.setTextDirection(View.TEXT_DIRECTION_LTR);
            timerView.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
            timerCard.addView(timerView);
            LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            tlp.topMargin = dp(16);
            root.addView(timerCard, tlp);

            khushuTicker = new Runnable() {
                @Override
                public void run() {
                    long remMs = Math.max(0L, prefs.getKhushuUntilMs() - System.currentTimeMillis());
                    long secs = remMs / 1000L;
                    long m = secs / 60L;
                    long s = secs % 60L;
                    timerView.setText(String.format(Locale.US, "%02d:%02d", m, s));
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

            TextView doneBtn = makeButton(WaqtStrings.finishedBtn(lang), th.accent, th.onAccent, true);
            doneBtn.setOnClickListener(v -> {
                prefs.completeKhushu();
                dismiss();
                openWaqtApp();
            });
            root.addView(doneBtn, buttonLp(16));

            TextView extendBtn = makeButton(WaqtStrings.plusFiveBtn(lang), th.card, th.text, false);
            extendBtn.setBackground(outlineBg(th));
            extendBtn.setOnClickListener(v -> prefs.extendKhushuMinutes(5));
            root.addView(extendBtn, buttonLp(10));
        } else {
            final int[] selectedMin = new int[]{prefs.getKhushuDurationMin()};

            TextView durLabel = new TextView(appContext);
            durLabel.setText(WaqtStrings.durationLabel(lang));
            durLabel.setTextColor(th.soft);
            durLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            durLabel.setPadding(0, dp(18), 0, dp(8));
            durLabel.setGravity(Gravity.START);
            root.addView(durLabel, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

            LinearLayout chipRow = new LinearLayout(appContext);
            chipRow.setOrientation(LinearLayout.HORIZONTAL);
            chipRow.setGravity(Gravity.CENTER_VERTICAL);
            root.addView(chipRow, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

            final TextView[] chipViews = new TextView[DURATION_OPTIONS.length];
            final TextView lockBtn = makeButton(WaqtStrings.enterPrayerBtn(lang, selectedMin[0]), th.accent, th.onAccent, true);

            Runnable refreshChips = () -> {
                for (int i = 0; i < DURATION_OPTIONS.length; i++) {
                    boolean active = DURATION_OPTIONS[i] == selectedMin[0];
                    TextView chip = chipViews[i];
                    GradientDrawable bg = new GradientDrawable();
                    bg.setColor(active ? th.accent : th.cardRaised);
                    bg.setCornerRadius(dp(999));
                    bg.setStroke(dp(1), active ? th.accent : th.border);
                    chip.setBackground(bg);
                    chip.setTextColor(active ? th.onAccent : th.text);
                    chip.setContentDescription(WaqtStrings.minChip(lang, DURATION_OPTIONS[i]) + (active ? " ✓" : ""));
                }
                lockBtn.setText(WaqtStrings.enterPrayerBtn(lang, selectedMin[0]));
            };

            for (int i = 0; i < DURATION_OPTIONS.length; i++) {
                final int mins = DURATION_OPTIONS[i];
                TextView chip = new TextView(appContext);
                chip.setText(WaqtStrings.minChip(lang, mins));
                chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
                chip.setTypeface(Typeface.DEFAULT_BOLD);
                chip.setGravity(Gravity.CENTER);
                chip.setSingleLine(true);
                chip.setMinHeight(dp(48));
                chip.setPadding(dp(4), dp(8), dp(4), dp(8));
                LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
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

            lockBtn.setOnClickListener(v -> {
                prefs.startKhushuMinutes(selectedMin[0]);
                renderContent(root, prayerTitle, true, prefs, lang, th);
            });
            root.addView(lockBtn, buttonLp(16));

            // Hold-5s snooze: bordered pill, fill grows left to right in badgeGold (hold fill, DESIGN_SYSTEM 1.3).
            FrameLayout holdWrap = new FrameLayout(appContext);
            holdWrap.setBackground(outlineBg(th));
            holdWrap.setMinimumHeight(dp(52));
            holdWrap.setContentDescription(WaqtStrings.holdSnoozeBtn(lang));
            View fill = new View(appContext);
            GradientDrawable fillBg = new GradientDrawable();
            fillBg.setColor(th.badgeGold);
            fillBg.setCornerRadius(dp(999));
            fill.setBackground(fillBg);
            holdWrap.addView(fill, new FrameLayout.LayoutParams(0, FrameLayout.LayoutParams.MATCH_PARENT));
            TextView snoozeBtn = new TextView(appContext);
            snoozeBtn.setText(WaqtStrings.holdSnoozeBtn(lang));
            snoozeBtn.setTextColor(th.text);
            snoozeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            snoozeBtn.setTypeface(Typeface.DEFAULT_BOLD);
            snoozeBtn.setGravity(Gravity.CENTER);
            snoozeBtn.setMinHeight(dp(52));
            snoozeBtn.setPadding(dp(16), dp(12), dp(16), dp(12));
            holdWrap.addView(snoozeBtn, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER_VERTICAL));

            final Runnable[] holdTick = new Runnable[1];
            final long[] holdStart = new long[1];
            holdWrap.setOnTouchListener((v, event) -> {
                int action = event.getAction();
                if (action == MotionEvent.ACTION_DOWN) {
                    v.getParent().requestDisallowInterceptTouchEvent(true);
                    holdStart[0] = System.currentTimeMillis();
                    holdTick[0] = new Runnable() {
                        @Override
                        public void run() {
                            long elapsed = System.currentTimeMillis() - holdStart[0];
                            setFill(fill, holdWrap.getWidth(), Math.min(1f, elapsed / (float) HOLD_MS));
                            if (elapsed >= HOLD_MS) {
                                prefs.addSnooze5Min();
                                dismiss();
                                return;
                            }
                            double rem = (HOLD_MS - elapsed) / 1000.0;
                            snoozeBtn.setText(WaqtStrings.keepHoldingBtn(lang, rem));
                            handler.postDelayed(this, 100L);
                        }
                    };
                    handler.post(holdTick[0]);
                    return true;
                } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                    if (holdTick[0] != null) handler.removeCallbacks(holdTick[0]);
                    setFill(fill, holdWrap.getWidth(), 0f);
                    snoozeBtn.setText(WaqtStrings.holdSnoozeBtn(lang));
                    return true;
                }
                return false;
            });
            root.addView(holdWrap, buttonLp(12));
        }
    }

    private static final long HOLD_MS = 5000L;

    private static void setFill(View fill, int fullWidth, float frac) {
        ViewGroup.LayoutParams lp = fill.getLayoutParams();
        lp.width = Math.round(fullWidth * frac);
        fill.setLayoutParams(lp);
    }

    private LinearLayout.LayoutParams centered(int topMargin) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        lp.topMargin = topMargin;
        return lp;
    }

    private LinearLayout.LayoutParams buttonLp(int topDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(topDp);
        return lp;
    }

    private GradientDrawable outlineBg(Theme th) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(th.card);
        bg.setCornerRadius(dp(999));
        bg.setStroke(dp(1), th.border);
        return bg;
    }

    /** Pill button, at least 48dp high. `lamp` adds the lamp glyph before the label (Enter Prayer). */
    private TextView makeButton(String label, int bgColor, int fgColor, boolean lamp) {
        TextView btn = new TextView(appContext);
        btn.setText(label);
        btn.setTextColor(fgColor);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setGravity(Gravity.CENTER);
        btn.setMinHeight(dp(52));
        btn.setPadding(dp(20), dp(12), dp(20), dp(12));
        if (lamp) {
            btn.setCompoundDrawablesRelativeWithIntrinsicBounds(new WaqtGlyphs.Lamp(fgColor, dp(20)), null, null, null);
            btn.setCompoundDrawablePadding(dp(8));
        }
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(bgColor);
        bg.setCornerRadius(dp(999));
        btn.setBackground(bg);
        return btn;
    }

    /** Palette: the same hex values as constants/colors.ts (dark / light). */
    private static final class Theme {
        final int bg, card, cardRaised, border, text, soft, accent, accentText2, onAccent, badgeGold, glow;
        final int[] tintMoon;

        Theme(boolean dark) {
            bg = Color.parseColor(dark ? "#080706" : "#F7F4EE");
            card = Color.parseColor(dark ? "#0D0C0B" : "#FCFBF8");
            cardRaised = Color.parseColor(dark ? "#151412" : "#F0ECE3");
            border = Color.parseColor(dark ? "#24201B" : "#E2DDD2");
            text = Color.parseColor(dark ? "#F3EEE4" : "#1E1B16");
            soft = Color.parseColor(dark ? "#B3AA9B" : "#5E574C");
            accent = Color.parseColor(dark ? "#E9A954" : "#A8661C");
            accentText2 = Color.parseColor(dark ? "#E9A954" : "#9A5C16");
            onAccent = Color.parseColor(dark ? "#140D04" : "#FFFFFF");
            badgeGold = dark ? Color.argb(41, 244, 196, 122) : Color.argb(36, 168, 102, 28);
            glow = dark ? Color.argb(51, 244, 196, 122) : Color.argb(77, 217, 150, 40);
            tintMoon = dark
                    ? new int[]{Color.parseColor("#1D1936"), Color.parseColor("#11101C"), Color.parseColor("#0D0C0B")}
                    : new int[]{Color.parseColor("#E4E0F4"), Color.parseColor("#EFEDF8"), Color.parseColor("#FCFBF8")};
        }
    }

    /** ScrollView that is at most `maxHeight` tall and claims touches while the verse can scroll. */
    private static final class CappedScrollView extends ScrollView {
        private final int maxHeight;

        CappedScrollView(Context context, int maxHeight) {
            super(context);
            this.maxHeight = maxHeight;
        }

        @Override
        protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
            super.onMeasure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(maxHeight, MeasureSpec.AT_MOST));
        }

        @Override
        public boolean onInterceptTouchEvent(MotionEvent ev) {
            if (ev.getAction() == MotionEvent.ACTION_DOWN && getParent() != null
                    && (canScrollVertically(1) || canScrollVertically(-1))) {
                getParent().requestDisallowInterceptTouchEvent(true);
            }
            return super.onInterceptTouchEvent(ev);
        }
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
