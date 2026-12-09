# waqt. — Native Android APK Test Report

## 1. Build \& Device Info

| Field | Value |
| --- | --- |
| **App Name** | `waqt.` |
| **Package ID** | `dev.waqt.app` |
| **Version** | `1.0.0` (Standalone Release APK, Hermes + native Android blocker) |
| **Git Commit** | `d649ced` (`titodoni/waqt-sanctuary` `main`) |
| **CI Build Run** | GitHub Actions `#47968871630` (2026-12-08) |
| **APK Download** | https://github.com/titodoni/waqt-sanctuary/releases/download/latest-apk/waqt.apk |
| **Tester(s)** | Tito / Erwin |
| **Device Model \& OS** | *Samsung S8 exynos* |
| **Test Date** | 2026-12-08 |

---

## 2. QA Test Checklist

Mark each item `[x]` (Pass) or `[!]` (Fail — log details in Section 3).

### A. Installation \& Launch

- \[ ✓\] **A1. Clean install:** Uninstalled any previous `dev.waqt.app` build; installed `waqt.apk` cleanly without signature errors.
- \[ ✓\] **A2. Launcher icon \& name:** Home screen / app drawer shows `waqt.` with the dark crescent-clock icon.
- \[✓ \] **A3. Direct native launch:** Opening the app goes **straight into the native app** (`Now · Stats · You` tabs) — zero landing page, zero WebView chrome.
- \[ ✓\] **A4. Offline boot:** Force-close app, toggle airplane mode or open offline; app boots immediately from the embedded bundle without needing Metro or internet to render.

### B. Android App Blocker Setup (**You → Shield \& Care → Android App Blocker**)

- \[ ✓\] **B1. Visibility:** The **Android App Blocker** card renders inside the **You** tab (replacing the web-only APK download button).
- \[ \] **B2. Restricted Settings (Android 14+):** Tapping **`1. App Info (⋮)`** opens Android App Info and allows enabling **Allow restricted settings**.
- \[✓ \] **B3. Overlay Permission:** Tapping **`2. Overlay`** opens *Display over other apps*; enabling it updates the chip to **`2. Overlay ✓`** upon returning to `waqt.`.
- \[✓ \] **B4. Accessibility Permission:** Tapping **`3. Waqt Guard`** opens Accessibility settings; enabling **`waqt. Prayer Guard`** updates the chip to **`3. Waqt Guard ✓`** and status badge to **`Ready`**.
- ✓\[ \] **B5. Battery Unrestricted:** Tapping **`4. Battery`** prompts/allows unrestricted background battery usage and updates **`4. Battery ✓`**.
- \[✓ \] **B6. Foreground Notification:** Persistent low-priority `"waqt. Guard Active"` notification stays active without draining battery or crashing.

### C. Core Blocking Engine (Real Instagram / TikTok Interruption)

- \[ ✓\] **C1. 10s Real-IG Trigger (Dev menu):** Long-pressing the version line in **You** (`waqt. 1.0.0`) opens Developer Tools; tapping **`Test pause (10s)`** shows the localized countdown toast (`Prayer pause starts in 10s. Open Instagram or TikTok.`).
- \[✓\] **C2. Full-Screen Lock Over Real Instagram:** Switching to the **real Instagram app** and scrolling triggers the full-screen `waqt.` overlay right on top of the Instagram feed at \~10 seconds. Note: Default to 10 minutes (no option to add time. Or When finished)
- \[✓ \] **C3. No Early Dismiss:** Swiping/tapping Home/Back or switching back to Instagram does **not** bypass the active overlay prematurely.
- \[✓ \] **C4. 5-Second Hold-to-Snooze:** Holding **`Hold 5s to Snooze (5 min)`** counts down cleanly (`Keep holding (4.9s)...` → `0.0s`); releasing early resets the hold; completing 5s dismisses the overlay for 5 minutes.
- \[ ✓\] **C5. Enter Prayer → Khushu Mode:** Tapping **`Enter Prayer (10 min)`** starts the 10-minute Khushu timer on the overlay; tapping **`I Have Prayed · Open Waqt`** returns cleanly into `waqt.`.
- \[ ✓\] **C6. Force Prayer Window Toggle (Dev menu):** Turning **`Force prayer window (30 min)`** ON in Developer Tools blocks any selected app immediately on open and auto-expires after 30 minutes; turning it OFF restores normal access.
- \[✓ \] **C7. Rest Mode Protection:** When **Identity = Sister** and **Rest Mode = On**, app blocking pauses cleanly without locking Instagram.

Notes: all this setup and setting should at onboarding screens! User must know detailed before using this app. With good onboarding screen setup. Guide, informative , interactive non tech user.

### D. Prayer Times, Sun-Arc, Qibla \& Nearby Mosques (**Now** Tab)

- \[ ✓\] **D1. Live Prayer Times \& Shuruq:** Location pill / **`Sync with GPS`** fetches real local coordinates from Aladhan; during Fajr, the Sun-Arc counts down to **Sunrise (*Shuruq*)** rather than Dhuhr.
- \[ ✓\] **D2. Sun-Arc Visuals:** Horizon line, elapsed golden arc, pulsing sun orb, active prayer highlight, and `X/5 prayed today` render cleanly with zero overlaps or clipped text. note: when turn to night. It should have interactive animation and themes changes.
- \[ ✓\] **D3. Qibla Compass:** Tapping the **Qibla** chip shows live compass direction using phone magnetometer (`Simulate (No Sensor)` tucked away as optional toggle) and accurate `km` to Makkah.
- \[X \] **D4. Nearby Mosques:** **Nearby Mosques** loads real mosques via OpenStreetMap (`500m` / `1km` / `2km`) and opens navigation cleanly.

Note: Fixed in T1 (User-Agent, error handling, mirror fallback, 2km, Google Maps fallback); re-verify on device.

### E. Check-in, Stats \& On-Device Privacy (**Stats** \& **You** Tabs)

- \[✓ \] **E1. Siraj Check-in Flow:** Completing prayer opens Check-in (`Solo`/`Jama'ah`, `Home`/`Masjid`), ignites the Siraj lantern with qualitative summary + optional post-prayer dhikr (not XP/leaderboard noise), and updates **Now** + **Stats**.
- \[ ✓\] **E2. Persistence Across Restarts:** Force-quitting and reopening `waqt.` preserves logged prayers, blocked app chips, theme, language, and Muhasabah journal notes.
- \[ ✓\] **E3. 30-Day Lightscape & Empty State:** Fresh installs show a calm empty state (no fake sample data); after check-in, tapping days in the 6×5 grid displays details directly below the grid and **`Stats`** accurately shows real records without double-counting Rest Mode.
- \[ ✓\] **E4. Export JSON \& Reset Data:** **`Export JSON`** opens the Android share sheet with a valid `.json` file; **`Clear local data`** shows confirmation warning before wiping state. note: it should save to device

### F. Languages, Themes \& Modes

- \[ ✓\] **F1. Four Languages:** **English**, **Indonesia**, **Melayu**, and **العربية (Arabic RTL)** all switch cleanly with no English leaks or layout overlap.
- \[ ✓\] **F2. Themes:** Both **Obsidian (Dark)** and **Alabaster (Light)** maintain readable contrast across all tabs and native system overlays.
- \[✓ \] **F3. Friday Mode:** On Fridays (or via Developer Tools **Friday override**), Dhuhr displays Jumu'ah context for Brothers and Surah Al-Kahf / Salawat note for Sisters/Skip.

---

## 3. Bug / Issue Log

| ID | Screen / Component | Severity (Blocker / Major / Minor) | Steps to Reproduce | Expected vs. Actual | Status |
| --- | --- | --- | --- | --- | --- |
| BUG-01 | Mosques |  |  | Mosque is not listed | open |
| BUG-02 |  |  |  |  |  |
| BUG-03 |  |  |  |  |  |

---

## 4. Demo Video \& Submission Sign-Off

- \[ \] **Zero Blocker bugs** in Sections A–F.
- \[ \] **Uncut 30s Real-IG Lock Clip Recorded** (shows tapping **`Test on Real IG (Adhan in 10s)`** → scrolling real Instagram → `waqt.` full-screen overlay locking real Instagram).
- \[ \] **BuildGood Portal** **`/submit`** **Updated** (Code link → `https://github.com/titodoni/waqt-sanctuary`, APK download URL updated in *How judges sign in*, YouTube demo video uploaded).

**Tester Sign-Off:** `______tito________________`\
**Date:** `2026-12-08`
