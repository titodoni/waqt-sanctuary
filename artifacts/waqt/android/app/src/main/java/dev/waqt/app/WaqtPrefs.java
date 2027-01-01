package dev.waqt.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

public final class WaqtPrefs {
    private static final String PREF_NAME = "waqt_guard_prefs";

    private static final String KEY_REST_MODE = "rest_mode";
    private static final String KEY_BLOCKED_PACKAGES = "blocked_packages";
    private static final String KEY_SCHEDULE_JSON = "schedule_json";
    private static final String KEY_LAST_SYNCED_AT = "last_synced_at_ms";
    private static final String KEY_THEME = "theme";
    private static final String KEY_LANG = "lang";
    private static final String KEY_DEBUG_FORCE_UNTIL = "debug_force_until_ms";
    private static final String KEY_SNOOZE_UNTIL = "snooze_until_ms";
    private static final String KEY_KHUSHU_STARTED = "khushu_started_ms";
    private static final String KEY_KHUSHU_UNTIL = "khushu_until_ms";
    private static final String KEY_KHUSHU_DURATION = "khushu_duration_min";
    private static final String KEY_PENDING_CHECKIN = "pending_checkin";
    private static final String KEY_COMPLETED_UNTIL = "completed_until_ms";
    private static final String KEY_SNOOZE_DELTA = "snooze_count_delta";
    private static final String KEY_RECLAIMED_DELTA = "reclaimed_minutes_delta";

    private static final String KEY_REMINDER_PREFIX = "reminder_enabled_";

    private final SharedPreferences prefs;

    public WaqtPrefs(Context context) {
        this.prefs = context.getApplicationContext().getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public void syncFromWeb(boolean restMode, Set<String> appLabels, String scheduleJson, String theme, String lang) {
        Set<String> packages = new HashSet<>();
        for (String label : appLabels) {
            if ("Instagram".equalsIgnoreCase(label)) {
                packages.add("com.instagram.android");
            } else if ("TikTok".equalsIgnoreCase(label)) {
                packages.add("com.zhiliaoapp.musically");
                packages.add("com.ss.android.ugc.trill");
            } else if ("YouTube".equalsIgnoreCase(label)) {
                packages.add("com.google.android.youtube");
            } else if ("X".equalsIgnoreCase(label)) {
                packages.add("com.twitter.android");
            } else if ("Reddit".equalsIgnoreCase(label)) {
                packages.add("com.reddit.frontpage");
            } else if ("Snapchat".equalsIgnoreCase(label)) {
                packages.add("com.snapchat.android");
            } else if ("Threads".equalsIgnoreCase(label)) {
                packages.add("com.instagram.barcelona");
            } else if ("Discord".equalsIgnoreCase(label)) {
                packages.add("com.discord");
            } else if ("Netflix".equalsIgnoreCase(label)) {
                packages.add("com.netflix.mediaclient");
            }
        }
        SharedPreferences.Editor ed = prefs.edit()
                .putBoolean(KEY_REST_MODE, restMode)
                .putStringSet(KEY_BLOCKED_PACKAGES, packages)
                .putString(KEY_THEME, theme)
                .putString(KEY_LANG, WaqtStrings.normLang(lang));
        if (scheduleJson != null && !scheduleJson.isEmpty()) {
            ed.putString(KEY_SCHEDULE_JSON, scheduleJson);
            ed.putLong(KEY_LAST_SYNCED_AT, System.currentTimeMillis());
            ed.putLong(KEY_COMPLETED_UNTIL, 0L);
        }
        ed.apply();
    }

    public String getScheduleJson() {
        return prefs.getString(KEY_SCHEDULE_JSON, "");
    }

    private static String reminderKey(String prayerKey) {
        String k = prayerKey == null ? "" : prayerKey.toLowerCase(java.util.Locale.US);
        return "jumuah".equals(k) ? "dhuhr" : k;
    }

    /** Default ON for all five prayers. Jumuah follows dhuhr. */
    public boolean isReminderEnabled(String prayerKey) {
        String k = reminderKey(prayerKey);
        if (!(k.equals("fajr") || k.equals("dhuhr") || k.equals("asr") || k.equals("maghrib") || k.equals("isha"))) {
            return false;
        }
        return prefs.getBoolean(KEY_REMINDER_PREFIX + k, true);
    }

    public void setReminderEnabled(String prayerKey, boolean enabled) {
        prefs.edit().putBoolean(KEY_REMINDER_PREFIX + reminderKey(prayerKey), enabled).apply();
    }

    public boolean isRestMode() {
        return prefs.getBoolean(KEY_REST_MODE, false);
    }

    public String getLang() {
        return WaqtStrings.normLang(prefs.getString(KEY_LANG, "en"));
    }

    public long getLastSyncedAtMs() {
        return prefs.getLong(KEY_LAST_SYNCED_AT, 0L);
    }

    public long getDebugForceUntilMs() {
        return prefs.getLong(KEY_DEBUG_FORCE_UNTIL, 0L);
    }

    public boolean isDebugForceActive() {
        return System.currentTimeMillis() < getDebugForceUntilMs();
    }

    public long setDebugForceMinutes(int minutes) {
        long until = minutes <= 0 ? 0L : System.currentTimeMillis() + minutes * 60_000L;
        prefs.edit().putLong(KEY_DEBUG_FORCE_UNTIL, until).apply();
        return until;
    }

    public long setDebugForceSeconds(int seconds) {
        long until = seconds <= 0 ? 0L : System.currentTimeMillis() + seconds * 1000L;
        prefs.edit().putLong(KEY_DEBUG_FORCE_UNTIL, until).apply();
        return until;
    }

    public boolean isDarkTheme() {
        return !"light".equals(prefs.getString(KEY_THEME, "dark"));
    }

    public Set<String> getBlockedPackages() {
        if (prefs.contains(KEY_BLOCKED_PACKAGES)) {
            Set<String> stored = prefs.getStringSet(KEY_BLOCKED_PACKAGES, null);
            return stored != null ? new HashSet<>(stored) : new HashSet<>();
        }
        Set<String> defaults = new HashSet<>();
        defaults.add("com.instagram.android");
        defaults.add("com.zhiliaoapp.musically");
        defaults.add("com.ss.android.ugc.trill");
        return defaults;
    }

    public long getSnoozeUntilMs() {
        return prefs.getLong(KEY_SNOOZE_UNTIL, 0L);
    }

    public void clearSnooze() {
        prefs.edit().putLong(KEY_SNOOZE_UNTIL, 0L).apply();
    }

    public void addSnooze5Min() {
        long until = System.currentTimeMillis() + 5 * 60 * 1000L;
        int delta = prefs.getInt(KEY_SNOOZE_DELTA, 0) + 1;
        prefs.edit()
                .putLong(KEY_SNOOZE_UNTIL, until)
                .putInt(KEY_SNOOZE_DELTA, delta)
                .apply();
    }

    public int getKhushuDurationMin() {
        int val = prefs.getInt(KEY_KHUSHU_DURATION, 10);
        return Math.max(5, Math.min(30, val));
    }

    public void setKhushuDurationMin(int mins) {
        int clamped = Math.max(5, Math.min(30, mins));
        prefs.edit().putInt(KEY_KHUSHU_DURATION, clamped).apply();
    }

    public long getKhushuUntilMs() {
        return prefs.getLong(KEY_KHUSHU_UNTIL, 0L);
    }

    public long getKhushuStartedMs() {
        return prefs.getLong(KEY_KHUSHU_STARTED, 0L);
    }

    public void startKhushuMinutes(int mins) {
        int clamped = Math.max(5, Math.min(30, mins));
        long now = System.currentTimeMillis();
        long until = now + clamped * 60 * 1000L;
        prefs.edit()
                .putInt(KEY_KHUSHU_DURATION, clamped)
                .putLong(KEY_KHUSHU_STARTED, now)
                .putLong(KEY_KHUSHU_UNTIL, until)
                .apply();
    }

    public void extendKhushuMinutes(int addMins) {
        long now = System.currentTimeMillis();
        long base = Math.max(now, getKhushuUntilMs());
        long until = base + Math.max(1, addMins) * 60 * 1000L;
        prefs.edit().putLong(KEY_KHUSHU_UNTIL, until).apply();
    }

    public void completeKhushu() {
        long now = System.currentTimeMillis();
        long started = getKhushuStartedMs();
        int elapsedMin = started > 0L
                ? Math.max(1, (int) Math.round((now - started) / 60000.0))
                : getKhushuDurationMin();
        int reclaimed = prefs.getInt(KEY_RECLAIMED_DELTA, 0) + elapsedMin;
        long activeEnd = getActiveWindowEndMs(now);
        prefs.edit()
                .putLong(KEY_KHUSHU_STARTED, 0L)
                .putLong(KEY_KHUSHU_UNTIL, 0L)
                .putLong(KEY_DEBUG_FORCE_UNTIL, 0L)
                .putLong(KEY_COMPLETED_UNTIL, activeEnd)
                .putBoolean(KEY_PENDING_CHECKIN, true)
                .putInt(KEY_RECLAIMED_DELTA, reclaimed)
                .apply();
    }

    private long getActiveWindowEndMs(long now) {
        String raw = prefs.getString(KEY_SCHEDULE_JSON, "");
        if (raw == null || raw.isEmpty()) return 0L;
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                long start = item.optLong("start", 0L);
                long end = item.optLong("end", 0L);
                if (start > 0L && end > start && now >= start && now < end) {
                    return end;
                }
            }
        } catch (Exception ignored) {
        }
        return 0L;
    }

    public boolean consumePendingCheckin() {
        boolean val = prefs.getBoolean(KEY_PENDING_CHECKIN, false);
        if (val) {
            prefs.edit().putBoolean(KEY_PENDING_CHECKIN, false).apply();
        }
        return val;
    }

    public int consumeSnoozeDelta() {
        int val = prefs.getInt(KEY_SNOOZE_DELTA, 0);
        prefs.edit().putInt(KEY_SNOOZE_DELTA, 0).apply();
        return val;
    }

    public int consumeReclaimedDelta() {
        int val = prefs.getInt(KEY_RECLAIMED_DELTA, 0);
        prefs.edit().putInt(KEY_RECLAIMED_DELTA, 0).apply();
        return val;
    }

    public String getActivePrayerLabel() {
        String lang = getLang();
        if (isDebugForceActive()) {
            return WaqtStrings.prayerTimeTitle(lang);
        }
        String raw = prefs.getString(KEY_SCHEDULE_JSON, "");
        long syncedAt = getLastSyncedAtMs();
        long now = System.currentTimeMillis();
        if (now < prefs.getLong(KEY_COMPLETED_UNTIL, 0L)) {
            return null;
        }
        if (raw == null || raw.isEmpty() || syncedAt <= 0L) {
            return null;
        }
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                String key = item.optString("key", "");
                long start = item.optLong("start", 0L);
                long end = item.optLong("end", 0L);
                if (start > 0L && end > start && now >= start && now < end) {
                    return WaqtStrings.prayerName(lang, key);
                }
            }
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    public boolean isGuardWindowActive() {
        if (isRestMode()) return false;
        long now = System.currentTimeMillis();
        if (now < getKhushuUntilMs()) return true;
        if (isDebugForceActive()) return true;
        return getActivePrayerLabel() != null;
    }

    public boolean shouldBlockNow(String packageName) {
        if (packageName == null || isRestMode()) return false;
        if (!getBlockedPackages().contains(packageName)) return false;

        long now = System.currentTimeMillis();
        if (now < getKhushuUntilMs()) {
            return true;
        }
        if (now < getSnoozeUntilMs()) {
            return false;
        }
        return isDebugForceActive() || getActivePrayerLabel() != null;
    }
}
