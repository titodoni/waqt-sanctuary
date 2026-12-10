package dev.waqt.app;

import android.accessibilityservice.AccessibilityService;
import android.view.accessibility.AccessibilityEvent;

public class WaqtAccessibilityService extends AccessibilityService {
    private static volatile String lastForegroundPackage = "";

    public static String getLastForegroundPackage() {
        return lastForegroundPackage;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return;
        }
        CharSequence pkgSeq = event.getPackageName();
        if (pkgSeq == null) return;
        String pkg = pkgSeq.toString();
        lastForegroundPackage = pkg;

        // Never block ourselves or transient system UI / keyboards
        if (getPackageName().equals(pkg)
                || "com.android.systemui".equals(pkg)
                || pkg.contains("inputmethod")
                || pkg.contains("keyboard")) {
            return;
        }

        WaqtPrefs prefs = new WaqtPrefs(this);
        if (prefs.shouldBlockNow(pkg)) {
            boolean inKhushu = System.currentTimeMillis() < prefs.getKhushuUntilMs();
            String label = prefs.getActivePrayerLabel();
            WaqtOverlayManager.getInstance(this).showIfNotShowing(label, inKhushu);
        }
    }

    @Override
    public void onInterrupt() {
        WaqtOverlayManager.getInstance(this).dismiss();
    }
}
