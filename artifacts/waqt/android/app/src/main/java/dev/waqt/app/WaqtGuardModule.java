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

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.facebook.react.bridge.ActivityEventListener;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BaseActivityEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.PermissionAwareActivity;
import com.facebook.react.modules.core.PermissionListener;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

public class WaqtGuardModule extends ReactContextBaseJavaModule {
    private static final int REQ_POST_NOTIFICATIONS = 4109;
    private static final int REQ_SAVE_JSON = 4110;

    private Promise pendingSavePromise;
    private String pendingSaveContent;

    private final ActivityEventListener activityEventListener = new BaseActivityEventListener() {
        @Override
        public void onActivityResult(Activity activity, int requestCode, int resultCode, Intent data) {
            if (requestCode != REQ_SAVE_JSON || pendingSavePromise == null) return;
            Promise promise = pendingSavePromise;
            String content = pendingSaveContent;
            pendingSavePromise = null;
            pendingSaveContent = null;

            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
                WritableMap res = Arguments.createMap();
                res.putBoolean("saved", false);
                res.putNull("uri");
                promise.resolve(res);
                return;
            }
            Uri uri = data.getData();
            try (OutputStream os = getReactApplicationContext().getContentResolver().openOutputStream(uri)) {
                if (os == null) throw new IllegalStateException("Could not open output stream");
                os.write((content != null ? content : "").getBytes(StandardCharsets.UTF_8));
                os.flush();
                WritableMap res = Arguments.createMap();
                res.putBoolean("saved", true);
                res.putString("uri", uri.toString());
                promise.resolve(res);
            } catch (Exception e) {
                promise.reject("SAVE_JSON_ERROR", e);
            }
        }
    };

    public WaqtGuardModule(ReactApplicationContext reactContext) {
        super(reactContext);
        reactContext.addActivityEventListener(activityEventListener);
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

            if (!restMode && prefs.isGuardWindowActive() && WaqtGuardService.hasUsageAccess(ctx) && Settings.canDrawOverlays(ctx)) {
                WaqtGuardService.startIfReady(ctx);
            } else if (restMode || !prefs.isGuardWindowActive()) {
                WaqtGuardService.stop(ctx);
            }
            ReminderScheduler.reschedule(ctx);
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
            res.putBoolean("usageAccess", WaqtGuardService.hasUsageAccess(ctx));
            res.putBoolean("batteryIgnored", batteryIgnored);
            res.putDouble("debugForceUntil", (double) prefs.getDebugForceUntilMs());
            res.putDouble("lastSyncedAt", (double) prefs.getLastSyncedAtMs());
            promise.resolve(res);
        } catch (Exception e) {
            promise.reject("PERMISSIONS_ERROR", e);
        }
    }

    @ReactMethod
    public void consumePendingCheckin(Promise promise) {
        try {
            WaqtPrefs prefs = new WaqtPrefs(getReactApplicationContext());
            boolean pending = prefs.consumePendingCheckin();
            int reclaimedMin = prefs.consumeReclaimedDelta();
            WritableMap res = Arguments.createMap();
            res.putBoolean("pending", pending);
            res.putInt("reclaimedMin", reclaimedMin);
            promise.resolve(res);
        } catch (Exception e) {
            promise.reject("CHECKIN_SYNC_ERROR", e);
        }
    }

    @ReactMethod
    public void saveJsonToDevice(String fileName, String content, Promise promise) {
        try {
            Activity activity = getCurrentActivity();
            if (activity == null) {
                promise.reject("NO_ACTIVITY", "No active Activity available to open file picker.");
                return;
            }
            pendingSavePromise = promise;
            pendingSaveContent = content;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_TITLE, fileName != null && !fileName.isEmpty() ? fileName : "waqt-export.json");
            activity.startActivityForResult(intent, REQ_SAVE_JSON);
        } catch (Exception e) {
            pendingSavePromise = null;
            pendingSaveContent = null;
            promise.reject("SAVE_JSON_ERROR", e);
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
            if (minutes > 0) {
                WaqtGuardService.startIfReady(ctx);
            } else if (!prefs.isGuardWindowActive()) {
                WaqtGuardService.stop(ctx);
            }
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
    public void openUsageAccessSettings(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                ctx.startActivity(intent);
            } catch (Exception fallback) {
                Intent bare = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                bare.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(bare);
            }
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("OPEN_USAGE_ACCESS_ERROR", e);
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

    @ReactMethod
    public void setReminderEnabled(String prayerKey, boolean enabled, Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            new WaqtPrefs(ctx).setReminderEnabled(prayerKey, enabled);
            ReminderScheduler.reschedule(ctx);
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("REMINDER_ERROR", e);
        }
    }

    @ReactMethod
    public void getReminderState(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            WaqtPrefs prefs = new WaqtPrefs(ctx);
            WritableMap enabled = Arguments.createMap();
            for (String k : new String[]{"fajr", "dhuhr", "asr", "maghrib", "isha"}) {
                enabled.putBoolean(k, prefs.isReminderEnabled(k));
            }
            WritableMap res = Arguments.createMap();
            res.putMap("enabled", enabled);
            res.putBoolean("exactAlarm", ReminderScheduler.canScheduleExact(ctx));
            promise.resolve(res);
        } catch (Exception e) {
            promise.reject("REMINDER_STATE_ERROR", e);
        }
    }

    @ReactMethod
    public void showSettingsHint(String text, int seconds, String theme, Promise promise) {
        try {
            WaqtSettingsHint.show(getReactApplicationContext(), text, seconds, !"light".equals(theme));
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("SETTINGS_HINT_ERROR", e);
        }
    }

    @ReactMethod
    public void dismissSettingsHint(Promise promise) {
        WaqtSettingsHint.dismiss();
        promise.resolve(null);
    }

    @ReactMethod
    public void openExactAlarmSettings(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("OPEN_EXACT_ALARM_ERROR", e);
        }
    }

    private boolean hasNotificationPermission(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }
}
