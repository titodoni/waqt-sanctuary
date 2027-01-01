package dev.waqt.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Handles the reminder alarm and every event that invalidates AlarmManager state. */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ReminderScheduler.ACTION_FIRE.equals(action)) {
            String key = intent.getStringExtra(ReminderScheduler.EXTRA_KEY);
            long start = intent.getLongExtra(ReminderScheduler.EXTRA_START, 0L);
            // Ignore alarms that fire long after their window opened (e.g. stale after a time jump).
            if (start == 0L || System.currentTimeMillis() - start < 15 * 60_000L) {
                ReminderScheduler.post(context, key);
            }
            WaqtGuardService.startIfReady(context);
        } else if (ReminderScheduler.ACTION_GUARD_START.equals(action)) {
            WaqtGuardService.startIfReady(context);
        }
        ReminderScheduler.reschedule(context);
    }
}
