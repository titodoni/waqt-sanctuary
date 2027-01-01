package dev.waqt.app;

import android.Manifest;
import android.app.AppOpsManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;

/**
 * Prayer-window guard service using UsageStatsManager (Usage Access).
 *
 * Polls foreground app events only while a prayer window, Khushu session, or test is active,
 * and stops itself automatically outside prayer windows to save battery and stay quiet.
 * Launches WaqtTakeoverActivity (a normal full-screen Activity) instead of drawing a floating
 * WindowManager overlay over other apps.
 */
public class WaqtGuardService extends Service {
    public static final String ACTION_SCHEDULE_TEST_ADHAN = "dev.waqt.app.ACTION_SCHEDULE_TEST_ADHAN";
    public static final String EXTRA_DELAY_SECONDS = "delay_seconds";
    public static final String EXTRA_PRAYER_LABEL = "prayer_label";

    private static final String CHANNEL_ID = "waqt_guard_channel";
    private static final int NOTIFICATION_ID = 4103;
    private static final long POLL_INTERVAL_MS = 1200L;
    private static final long QUERY_LOOKBACK_MS = 60_000L;

    private static volatile String lastForegroundPackage = "";

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable pendingTestAdhan;
    private boolean polling = false;

    private final Runnable pollTask = new Runnable() {
        @Override
        public void run() {
            if (!polling) return;
            WaqtPrefs prefs = new WaqtPrefs(WaqtGuardService.this);

            if (prefs.isRestMode() || !hasUsageAccess(WaqtGuardService.this) || !Settings.canDrawOverlays(WaqtGuardService.this)) {
                if (pendingTestAdhan == null) {
                    stopSelf();
                    return;
                }
                mainHandler.postDelayed(this, POLL_INTERVAL_MS);
                return;
            }

            if (!prefs.isGuardWindowActive()) {
                if (pendingTestAdhan == null) {
                    stopSelf();
                    return;
                }
                mainHandler.postDelayed(this, POLL_INTERVAL_MS);
                return;
            }

            if (isScreenInteractive()) {
                String pkg = queryForegroundPackage();
                if (pkg != null && !pkg.isEmpty() && !isIgnoredPackage(pkg)) {
                    if (prefs.shouldBlockNow(pkg) && !WaqtTakeoverActivity.isShowing()) {
                        boolean inKhushu = System.currentTimeMillis() < prefs.getKhushuUntilMs();
                        String label = prefs.getActivePrayerLabel();
                        WaqtTakeoverActivity.launch(WaqtGuardService.this, label, inKhushu);
                    }
                }
            }

            mainHandler.postDelayed(this, POLL_INTERVAL_MS);
        }
    };

    public static String getLastForegroundPackage() {
        return lastForegroundPackage;
    }

    public static boolean hasUsageAccess(Context ctx) {
        AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            mode = appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(),
                    ctx.getPackageName()
            );
        } else {
            mode = appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(),
                    ctx.getPackageName()
            );
        }
        if (mode == AppOpsManager.MODE_DEFAULT) {
            return ctx.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    public static void startIfReady(Context ctx) {
        Context app = ctx.getApplicationContext();
        WaqtPrefs prefs = new WaqtPrefs(app);
        if (prefs.isRestMode() || !prefs.isGuardWindowActive()) return;
        if (!hasUsageAccess(app) || !Settings.canDrawOverlays(app)) return;
        Intent svc = new Intent(app, WaqtGuardService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                app.startForegroundService(svc);
            } else {
                app.startService(svc);
            }
        } catch (Exception e) {
            postFallbackNotification(app, prefs);
        }
    }

    private static void postFallbackNotification(Context app, WaqtPrefs prefs) {
        try {
            NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID, "waqt. Prayer Guard", NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
            Intent openApp = app.getPackageManager().getLaunchIntentForPackage(app.getPackageName());
            if (openApp == null) return;
            openApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(
                    app, 4104, openApp, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            String lang = prefs.getLang();
            Notification n = new NotificationCompat.Builder(app, CHANNEL_ID)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(WaqtStrings.notifTitle(lang))
                    .setContentText(WaqtStrings.notifBody(lang))
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                    .build();
            nm.notify(NOTIFICATION_ID + 1, n);
        } catch (Exception ignored) {
        }
    }

    public static void stop(Context ctx) {
        try {
            ctx.getApplicationContext().stopService(new Intent(ctx.getApplicationContext(), WaqtGuardService.class));
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        WaqtPrefs prefs = new WaqtPrefs(this);
        String lang = prefs.getLang();

        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(WaqtStrings.notifTitle(lang))
                .setContentText(WaqtStrings.notifBody(lang))
                .setSmallIcon(R.drawable.ic_stat_waqt)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setOngoing(true)
                .setContentIntent(pending)
                .build();

        startForeground(NOTIFICATION_ID, notification);

        if (intent != null && ACTION_SCHEDULE_TEST_ADHAN.equals(intent.getAction())) {
            int delaySeconds = Math.max(1, intent.getIntExtra(EXTRA_DELAY_SECONDS, 10));
            String label = intent.getStringExtra(EXTRA_PRAYER_LABEL);
            final String prayerLabel = (label != null && !label.isEmpty()) ? label : WaqtStrings.prayerTimeTitle(lang);

            if (pendingTestAdhan != null) {
                mainHandler.removeCallbacks(pendingTestAdhan);
            }
            prefs.clearSnooze();

            Toast.makeText(
                    this,
                    WaqtStrings.testToast(lang, delaySeconds),
                    Toast.LENGTH_LONG
            ).show();

            pendingTestAdhan = () -> {
                pendingTestAdhan = null;
                WaqtPrefs p = new WaqtPrefs(WaqtGuardService.this);
                p.clearSnooze();
                // Auto-expires after 60 seconds so apps never stay stuck blocked after a test.
                p.setDebugForceSeconds(60);
                if (Settings.canDrawOverlays(WaqtGuardService.this)) {
                    WaqtTakeoverActivity.launch(WaqtGuardService.this, prayerLabel, false);
                }
                startPolling();
            };
            mainHandler.postDelayed(pendingTestAdhan, delaySeconds * 1000L);
        }

        startPolling();
        return START_STICKY;
    }

    private void startPolling() {
        if (polling) return;
        polling = true;
        mainHandler.post(pollTask);
    }

    private void stopPolling() {
        polling = false;
        mainHandler.removeCallbacks(pollTask);
    }

    private boolean isScreenInteractive() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isInteractive();
    }

    private boolean isIgnoredPackage(String pkg) {
        return getPackageName().equals(pkg)
                || "com.android.systemui".equals(pkg)
                || pkg.contains("inputmethod")
                || pkg.contains("keyboard");
    }

    private String queryForegroundPackage() {
        UsageStatsManager usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return lastForegroundPackage;
        long now = System.currentTimeMillis();
        UsageEvents events = usm.queryEvents(now - QUERY_LOOKBACK_MS, now);
        if (events == null) return lastForegroundPackage;

        UsageEvents.Event event = new UsageEvents.Event();
        String latest = null;
        long latestTime = 0L;
        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            int type = event.getEventType();
            boolean isResumed = type == UsageEvents.Event.MOVE_TO_FOREGROUND
                    || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type == UsageEvents.Event.ACTIVITY_RESUMED);
            if (isResumed && event.getTimeStamp() >= latestTime) {
                String pkg = event.getPackageName();
                if (pkg != null && !pkg.isEmpty()) {
                    latest = pkg;
                    latestTime = event.getTimeStamp();
                }
            }
        }
        if (latest != null) {
            lastForegroundPackage = latest;
        }
        return lastForegroundPackage;
    }

    @Override
    public void onDestroy() {
        stopPolling();
        if (pendingTestAdhan != null) {
            mainHandler.removeCallbacks(pendingTestAdhan);
            pendingTestAdhan = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Waqt Prayer Guard",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Runs only during prayer windows to pause chosen apps.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}
