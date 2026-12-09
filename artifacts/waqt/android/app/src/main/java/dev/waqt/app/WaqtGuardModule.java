package dev.waqt.app;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.TextUtils;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.PermissionAwareActivity;
import com.facebook.react.modules.core.PermissionListener;

import java.util.HashSet;
import java.util.Set;

public class WaqtGuardModule extends ReactContextBaseJavaModule {
    private static final int REQ_POST_NOTIFICATIONS = 4109;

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
            res.putBoolean("notifications", hasNotificationPermission(ctx));
            res.putBoolean("overlay", Settings.canDrawOverlays(ctx));
            res.putBoolean("accessibility", isAccessibilityEnabled(ctx));
            res.putBoolean("batteryIgnored", batteryIgnored);
            res.putDouble("debugForceUntil", (double) prefs.getDebugForceUntilMs());
            res.putDouble("lastSyncedAt", (double) prefs.getLastSyncedAtMs());
            promise.resolve(res);
        } catch (Exception e) {
            promise.reject("PERMISSIONS_ERROR", e);
        }
    }

    @ReactMethod
    public void requestNotificationPermission(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || hasNotificationPermission(ctx)) {
                WritableMap res = Arguments.createMap();
                res.putBoolean("granted", true);
                promise.resolve(res);
                return;
            }
            Activity activity = getCurrentActivity();
            if (activity instanceof PermissionAwareActivity) {
                PermissionAwareActivity paa = (PermissionAwareActivity) activity;
                paa.requestPermissions(
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_POST_NOTIFICATIONS,
                        new PermissionListener() {
                            @Override
                            public boolean onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
                                if (requestCode != REQ_POST_NOTIFICATIONS) return false;
                                boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
                                WritableMap res = Arguments.createMap();
                                res.putBoolean("granted", granted);
                                promise.resolve(res);
                                return true;
                            }
                        }
                );
            } else if (activity != null) {
                ActivityCompat.requestPermissions(
                        activity,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_POST_NOTIFICATIONS
                );
                WritableMap res = Arguments.createMap();
                res.putBoolean("granted", hasNotificationPermission(ctx));
                promise.resolve(res);
            } else {
                WritableMap res = Arguments.createMap();
                res.putBoolean("granted", false);
                promise.resolve(res);
            }
        } catch (Exception e) {
            promise.reject("NOTIF_PERMISSION_ERROR", e);
        }
    }

    @ReactMethod
    public void setDebugForce(int minutes, Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            WaqtPrefs prefs = new WaqtPrefs(ctx);
            long until = prefs.setDebugForceMinutes(minutes);
            WritableMap res = Arguments.createMap();
            res.putDouble("until", (double) until);
            promise.resolve(res);
        } catch (Exception e) {
            promise.reject("DEBUG_FORCE_ERROR", e);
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
            WaqtPrefs prefs = new WaqtPrefs(ctx);
            String fallback = WaqtStrings.prayerTimeTitle(prefs.getLang());
            Intent svc = new Intent(ctx, WaqtGuardService.class);
            svc.setAction(WaqtGuardService.ACTION_SCHEDULE_TEST_ADHAN);
            svc.putExtra(WaqtGuardService.EXTRA_DELAY_SECONDS, delaySeconds);
            svc.putExtra(WaqtGuardService.EXTRA_PRAYER_LABEL, prayerLabel != null && !prayerLabel.isEmpty() ? prayerLabel : fallback);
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

    private boolean hasNotificationPermission(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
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
