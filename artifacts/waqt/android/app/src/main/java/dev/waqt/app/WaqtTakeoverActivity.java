package dev.waqt.app;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.appcompat.app.AppCompatActivity;

/**
 * Full-screen prayer pause Activity launched when a user-selected distracting app
 * comes to the foreground during a prayer window or active Khushu session.
 *
 * Uses a normal Activity instead of a floating WindowManager overlay so no overlay
 * window ever sits on top of another app (avoids banking-app tapjacking alerts).
 */
public class WaqtTakeoverActivity extends AppCompatActivity {
    public static final String EXTRA_PRAYER_TITLE = "prayer_title";
    public static final String EXTRA_KHUSHU_MODE = "khushu_mode";

    private static volatile boolean showing = false;
    private static volatile long lastLaunchMs = 0L;
    private static final long LAUNCH_COOLDOWN_MS = 1500L;
    private Runnable cleanupCallback;

    public static boolean isShowing() {
        return showing;
    }

    /**
     * Routes directly to the unified React Native MainActivity screen:
     * - khushuMode == true  -> waqt://focus    (exact same Khushu timer & Qibla screen)
     * - khushuMode == false -> waqt://takeover (exact same Prayer Pause screen)
     */
    public static void launch(Context ctx, String prayerTitle, boolean khushuMode) {
        long now = System.currentTimeMillis();
        if (now - lastLaunchMs < LAUNCH_COOLDOWN_MS) {
            return;
        }
        lastLaunchMs = now;

        String route = khushuMode ? "waqt://focus" : "waqt://takeover";
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(route));
        intent.setPackage(ctx.getPackageName());
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(EXTRA_PRAYER_TITLE, prayerTitle);
        intent.putExtra(EXTRA_KHUSHU_MODE, khushuMode);
        try {
            ctx.startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applySystemBars();
        renderIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        renderIntent(intent);
    }

    private void applySystemBars() {
        WaqtPrefs prefs = new WaqtPrefs(this);
        boolean dark = prefs.isDarkTheme();
        int bg = Color.parseColor(dark ? "#080706" : "#F7F4EE");
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(bg);
        w.setNavigationBarColor(bg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            View decor = w.getDecorView();
            int flags = decor.getSystemUiVisibility();
            if (dark) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            } else {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            }
            decor.setSystemUiVisibility(flags);
        }
    }

    private void renderIntent(Intent intent) {
        if (cleanupCallback != null) {
            cleanupCallback.run();
            cleanupCallback = null;
        }
        String prayerTitle = intent != null ? intent.getStringExtra(EXTRA_PRAYER_TITLE) : null;
        boolean khushuMode = intent != null && intent.getBooleanExtra(EXTRA_KHUSHU_MODE, false);

        WaqtOverlayManager.PauseView built = WaqtOverlayManager.getInstance(this).buildView(
                this,
                prayerTitle,
                khushuMode,
                this::finish
        );
        cleanupCallback = built.cleanup;
        setContentView(built.view);
    }

    @Override
    protected void onResume() {
        super.onResume();
        showing = true;
    }

    @Override
    protected void onPause() {
        showing = false;
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        showing = false;
        if (cleanupCallback != null) {
            cleanupCallback.run();
            cleanupCallback = null;
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        // Return to the home screen rather than bypassing the pause back into the blocked app.
        Intent home = new Intent(Intent.ACTION_MAIN);
        home.addCategory(Intent.CATEGORY_HOME);
        home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(home);
    }
}
