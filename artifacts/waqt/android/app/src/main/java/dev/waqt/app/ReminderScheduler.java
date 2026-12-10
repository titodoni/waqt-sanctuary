package dev.waqt.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Gentle adhan-time reminder. Arms ONE alarm for the next future window start whose prayer is enabled.
 * The receiver posts the notification and re-arms the next one. No foreground service.
 */
public final class ReminderScheduler {
    public static final String CHANNEL_ID = "waqt_gentle_reminder_v1";
    public static final String ACTION_FIRE = "dev.waqt.app.REMINDER_FIRE";
    public static final String EXTRA_KEY = "prayer_key";
    public static final String EXTRA_START = "window_start";
    private static final int REQ_ALARM = 7301;
    private static final int REQ_OPEN = 7302;

    private ReminderScheduler() {}

    /** Pure selection. Returns {key,start} for the next window with start > now and prayer enabled, or null. */
    static JSONObject pickNext(String scheduleJson, long now, boolean restMode, WaqtPrefs prefs) {
        if (restMode || scheduleJson == null || scheduleJson.isEmpty()) return null;
        JSONObject best = null;
        long bestStart = Long.MAX_VALUE;
        try {
            JSONArray arr = new JSONArray(scheduleJson);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject w = arr.getJSONObject(i);
                long start = w.optLong("start", 0L);
                if (start <= now || start >= bestStart) continue;
                if (!prefs.isReminderEnabled(w.optString("key", ""))) continue;
                best = w;
                bestStart = start;
            }
        } catch (Exception ignored) {
            return null;
        }
        return best;
    }

    private static PendingIntent alarmIntent(Context ctx, String key, long start, int flags) {
        Intent i = new Intent(ctx, ReminderReceiver.class).setAction(ACTION_FIRE);
        i.putExtra(EXTRA_KEY, key);
        i.putExtra(EXTRA_START, start);
        return PendingIntent.getBroadcast(ctx, REQ_ALARM, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    public static boolean canScheduleExact(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    /** Cancels the single pending alarm and arms the next one. Safe to call repeatedly. */
    public static void reschedule(Context ctx) {
        try {
            Context app = ctx.getApplicationContext();
            AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            WaqtPrefs prefs = new WaqtPrefs(app);
            // Cancel any previous alarm (same request code and action).
            PendingIntent old = alarmIntent(app, "", 0L, PendingIntent.FLAG_UPDATE_CURRENT);
            am.cancel(old);

            JSONObject next = pickNext(prefs.getScheduleJson(), System.currentTimeMillis(), prefs.isRestMode(), prefs);
            if (next == null) return;
            String key = next.optString("key", "");
            long start = next.optLong("start", 0L);
            PendingIntent pi = alarmIntent(app, key, start, PendingIntent.FLAG_UPDATE_CURRENT);
            if (canScheduleExact(app)) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, start, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, start, pi);
            }
        } catch (Exception ignored) {
            // SecurityException if exact permission was revoked mid-call: next trigger will retry.
        }
    }

    private static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID, WaqtStrings.reminderChannelName(new WaqtPrefs(ctx).getLang()),
                NotificationManager.IMPORTANCE_DEFAULT);
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        ch.setSound(Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.waqt_chime), attrs);
        ch.enableVibration(false);
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    /** Posts the reminder if still valid (re-checks prefs: rest, toggle, notification permission). */
    static void post(Context ctx, String key) {
        WaqtPrefs prefs = new WaqtPrefs(ctx);
        if (prefs.isRestMode() || !prefs.isReminderEnabled(key)) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        ensureChannel(ctx);
        String lang = prefs.getLang();
        Intent open = new Intent(ctx, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(ctx, REQ_OPEN, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_waqt)
                .setContentTitle(WaqtStrings.reminderTitle(lang, key))
                .setContentText(WaqtStrings.reminderBody(lang))
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setSound(Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.waqt_chime))
                .setVibrate(null)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(content)
                .build();
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(7300, n);
    }
}
