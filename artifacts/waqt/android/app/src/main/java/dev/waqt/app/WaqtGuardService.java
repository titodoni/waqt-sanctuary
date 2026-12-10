package dev.waqt.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;

public class WaqtGuardService extends Service {
    public static final String ACTION_SCHEDULE_TEST_ADHAN = "dev.waqt.app.ACTION_SCHEDULE_TEST_ADHAN";
    public static final String EXTRA_DELAY_SECONDS = "delay_seconds";
    public static final String EXTRA_PRAYER_LABEL = "prayer_label";

    private static final String CHANNEL_ID = "waqt_guard_channel";
    private static final int NOTIFICATION_ID = 4103;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable pendingTestAdhan;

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
                WaqtPrefs p = new WaqtPrefs(WaqtGuardService.this);
                p.clearSnooze();
                // Auto-expires after 60 seconds so apps never stay stuck blocked after a test.
                p.setDebugForceSeconds(60);
                if (Settings.canDrawOverlays(WaqtGuardService.this)) {
                    WaqtOverlayManager.getInstance(WaqtGuardService.this)
                            .showIfNotShowing(prayerLabel, false);
                }
            };
            mainHandler.postDelayed(pendingTestAdhan, delaySeconds * 1000L);
        }

        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (pendingTestAdhan != null) {
            mainHandler.removeCallbacks(pendingTestAdhan);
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
            channel.setDescription("Keeps prayer-window scroll protection ready.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}
