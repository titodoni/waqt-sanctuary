package dev.waqt.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;

public final class WaqtPrefs {
    private static final String PREF_NAME = "waqt_guard_prefs";

    private static final String KEY_REST_MODE = "rest_mode";
    private static final String KEY_BLOCKED_PACKAGES = "blocked_packages";
    private static final String KEY_SCHEDULE_JSON = "schedule_json";
    private static final String KEY_THEME = "theme";
    private static final String KEY_LANG = "lang";
    private static final String KEY_DEMO_FORCE = "demo_force_window";
    private static final String KEY_SNOOZE_UNTIL = "snooze_until_ms";
    private static final String KEY_KHUSHU_UNTIL = "khushu_until_ms";
    private static final String KEY_SNOOZE_DELTA = "snooze_count_delta";
    private static final String KEY_RECLAIMED_DELTA = "reclaimed_minutes_delta";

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
        prefs.edit()
                .putBoolean(KEY_REST_MODE, restMode)
                .putStringSet(KEY_BLOCKED_PACKAGES, packages)
                .putString(KEY_SCHEDULE_JSON, scheduleJson)
                .putString(KEY_THEME, theme)
                .putString(KEY_LANG, lang)
                .apply();
    }

    public boolean isRestMode() {
        return prefs.getBoolean(KEY_REST_MODE, false);
    }

    public boolean isDemoForceWindow() {
        return prefs.getBoolean(KEY_DEMO_FORCE, false);
    }

    public void setDemoForceWindow(boolean enabled) {
        prefs.edit().putBoolean(KEY_DEMO_FORCE, enabled).apply();
    }

    public boolean isDarkTheme() {
        return !"light".equals(prefs.getString(KEY_THEME, "dark"));
    }

    public Set<String> getBlockedPackages() {
        Set<String> stored = prefs.getStringSet(KEY_BLOCKED_PACKAGES, null);
        if (stored != null && !stored.isEmpty()) {
            return stored;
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

    public long getKhushuUntilMs() {
        return prefs.getLong(KEY_KHUSHU_UNTIL, 0L);
    }

    public void startKhushuMinutes(int mins) {
        long until = System.currentTimeMillis() + mins * 60 * 1000L;
        prefs.edit().putLong(KEY_KHUSHU_UNTIL, until).apply();
    }

    public void completeKhushu(int minsCompleted) {
        int reclaimed = prefs.getInt(KEY_RECLAIMED_DELTA, 0) + minsCompleted;
        prefs.edit()
                .putLong(KEY_KHUSHU_UNTIL, 0L)
                .putInt(KEY_RECLAIMED_DELTA, reclaimed)
                .apply();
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
        if (isDemoForceWindow()) {
            return "Prayer Window (Demo)";
        }
        String raw = prefs.getString(KEY_SCHEDULE_JSON, "");
        if (raw == null || raw.isEmpty()) {
            return "Prayer Time";
        }
        try {
            Calendar cal = Calendar.getInstance();
            int nowMins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
            JSONArray arr = new JSONArray(raw);
            String active = null;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                String key = item.optString("key", "prayer");
                String hhmm = item.optString("time", "00:00");
                String[] parts = hhmm.split(":");
                if (parts.length == 2) {
                    int pMins = Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
                    // Active blocking window: first 35 minutes of each prayer window
                    if (nowMins >= pMins && nowMins <= pMins + 35) {
                        active = capitalize(key);
                        break;
                    }
                }
            }
            return active;
        } catch (Exception e) {
            return null;
        }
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
        return isDemoForceWindow() || getActivePrayerLabel() != null;
    }

    private static String capitalize(String s) {
        if (s == null || s.isEmpty()) return "Prayer";
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
