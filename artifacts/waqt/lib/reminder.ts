export interface ReminderWindow { key: string; start: number; end?: number }

/** Mirror of ReminderScheduler.pickNext (native). Jumuah follows dhuhr. */
export function pickNextReminder(
  windows: ReminderWindow[],
  now: number,
  enabled: Record<string, boolean>,
  restMode: boolean,
): ReminderWindow | null {
  if (restMode) return null;
  let best: ReminderWindow | null = null;
  for (const w of windows) {
    if (!(w.start > now)) continue;
    const k = w.key === 'jumuah' ? 'dhuhr' : w.key;
    if (enabled[k] === false || !(k in enabled)) continue;
    if (!best || w.start < best.start) best = w;
  }
  return best;
}
