package dev.waqt.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.TextUtils;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableMap;

import java.util.HashSet;
import java.util.Set;

public class WaqtGuardModule extends ReactContextBaseJavaModule {

    public WaqtGuardModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @NonNull
    @Override
    public String getName() {
        return "WaqtGuard";
    }

    @ReactMethod
    public void syncState(
            boolean restMode,
            ReadableArray blockedApps,
            String scheduleJson,
            String theme,
            String lang,
            Promise promise
    ) {
        try {
            Context ctx = getReactApplicationContext();
            Set<String> apps = new HashSet<>();
            if (blockedApps != null) {
                for (int i = 0; i < blockedApps.size(); i++) {
                    String item = blockedApps.getString(i);
                    if (item != null && !item.isEmpty()) {
                        apps.add(item);
                    }
                }
            }

            WaqtPrefs prefs = new WaqtPrefs(ctx);
            prefs.syncFromWeb(
                    restMode,
                    apps,
                    scheduleJson != null ? scheduleJson : "",
                    theme != null ? theme : "dark",
                    lang != null ? lang : "en"
            );

            if (!restMode && isAccessibilityEnabled(ctx) && Settings.canDrawOverlays(ctx)) {
                Intent svc = new Intent(ctx, WaqtGuardService.class);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ctx.startForegroundService(svc);
                } else {
                    ctx.startService(svc);
                }
            }
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("SYNC_ERROR", e);
        }
    }

    @ReactMethod
    public void getPermissions(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            WaqtPrefs prefs = new WaqtPrefs(ctx);
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            boolean batteryIgnored = pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());

            WritableMap res = Arguments.createMap();
            res.putBoolean("overlay", Settings.canDrawOverlays(ctx));
            res.putBoolean("accessibility", isAccessibilityEnabled(ctx));
            res.putBoolean("batteryIgnored", batteryIgnored);
            res.putBoolean("demoForceWindow", prefs.isDemoForceWindow());
            promise.resolve(res);
        } catch (Exception e) {
            promise.reject("PERMISSIONS_ERROR", e);
        }
    }

    @ReactMethod
    public void setDemoForceWindow(boolean enabled, Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            WaqtPrefs prefs = new WaqtPrefs(ctx);
            prefs.setDemoForceWindow(enabled);
            WritableMap res = Arguments.createMap();
            res.putBoolean("enabled", enabled);
            promise.resolve(res);
        } catch (Exception e) {
            promise.reject("DEMO_WINDOW_ERROR", e);
        }
    }

    @ReactMethod
    public void scheduleTestAdhan(int delaySeconds, String prayerLabel, Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            if (!Settings.canDrawOverlays(ctx)) {
                promise.reject("OVERLAY_REQUIRED", "Overlay permission is required first.");
                return;
            }
            Intent svc = new Intent(ctx, WaqtGuardService.class);
            svc.setAction(WaqtGuardService.ACTION_SCHEDULE_TEST_ADHAN);
            svc.putExtra(WaqtGuardService.EXTRA_DELAY_SECONDS, delaySeconds);
            svc.putExtra(WaqtGuardService.EXTRA_PRAYER_LABEL, prayerLabel != null ? prayerLabel : "Dhuhr · Adhan");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(svc);
            } else {
                ctx.startService(svc);
            }
            WritableMap res = Arguments.createMap();
            res.putBoolean("scheduled", true);
            res.putInt("delaySeconds", delaySeconds);
            promise.resolve(res);
        } catch (Exception e) {
            promise.reject("SCHEDULE_ERROR", e);
        }
    }

    @ReactMethod
    public void openAppInfo(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("OPEN_SETTINGS_ERROR", e);
        }
    }

    @ReactMethod
    public void openOverlaySettings(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("OPEN_OVERLAY_ERROR", e);
        }
    }

    @ReactMethod
    public void openAccessibilitySettings(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("OPEN_ACCESSIBILITY_ERROR", e);
        }
    }

    @ReactMethod
    public void openBatterySettings(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("OPEN_BATTERY_ERROR", e);
        }
    }

    private boolean isAccessibilityEnabled(Context ctx) {
        String enabled = Settings.Secure.getString(
                ctx.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        );
        if (TextUtils.isEmpty(enabled)) return false;
        String target = ctx.getPackageName() + "/" + WaqtAccessibilityService.class.getName();
        return enabled.contains(target);
    }
}
