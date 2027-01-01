# waqt. — Native Android APK Test Report

## 1. Build \& Device Info

| Field | Value |
| --- | --- |
| **App Name** | `waqt.` |
| **Package ID** | `id.waqt.app` |
| **Version** | `1.3.0` (versionCode 4). Standalone release APK, Hermes + native Android guard, **arm64-v8a + armeabi-v7a** (56 MB measured; x86 and x86_64 emulator libraries removed, the earlier 4-ABI universal APK was 113 MB). |
| **Git Commit** | `5ab0c22` (`titodoni/waqt-sanctuary` `main`), tags `v1.0.1`, `v1.1.0`, `v1.3.0` |
| **CI Build Run** | GitHub Actions `#48458863060` (2026-12-10): typecheck + APK build succeeded. The release-publish step failed on a GitHub tag-rules error, so the APK was uploaded to `latest-apk` manually. |
| **APK Download** | https://github.com/titodoni/waqt-sanctuary/releases/download/latest-apk/waqt.apk |
| **Tester(s)** | Tito / Erwin |
| **Device Model \& OS** | *fill in (previous run: Samsung S8 exynos)* |
| **Test Date** | *fill in* |

### 1a. Automated checks for this version (run by engineering, Dec 10)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | clean |
| Unit tests (`node --test tests/*.test.mjs`) | 90 pass, 0 fail (state/timing/score, Aladhan parsing, reminder, scripture, overpass, timing stats, i18n parity) |
| Expo web export | builds, no console errors |
| Visual QA, web demo, 390px, EN/ID/MS/AR x dark/light | 144 screens captured. Reviewed: EN dark+light, AR dark, ID dark, MS light. Defects D1-D10 fixed and re-captured for EN/AR (`qa/QA_REPORT.md`, `qa/screens-after/`). **Not yet reviewed:** ID/MS Stats and long-string overflow |
| Java compile (new/changed native files) | `javac` OK against android-35 `android.jar` with stubs. Gradle cannot build locally (broken NDK), CI is the real build |
| Scripture | verbatim from named editions, independently audited (`design/copy/SCRIPTURE_AUDIT_INDEPENDENT.md`). Bukhari 527 EN gloss replaced by Sahih Muslim 85c |
| **Not tested by engineering** | everything needing a real phone: blocker with app closed, reminder alarm, spotlight and permission flow, native overlay layout, haptics, real GPS/Overpass |

> Sections A-F below are the **Dec 8 results for v1.0.0** (previous tester run). They must be re-run on v1.3.0 before submission. Section G covers what is new.

---

## 2. QA Test Checklist

Mark each item `[x]` (Pass) or `[!]` (Fail — log details in Section 3).

### A. Installation \& Launch

- \[ ✓\] **A1. Clean install:** Uninstalled any previous `id.waqt.app` build; installed `waqt.apk` cleanly without signature errors.
- \[ ✓\] **A2. Launcher icon \& name:** Home screen / app drawer shows `waqt.` with the dark crescent-clock icon.
- \[✓ \] **A3. Direct native launch:** Opening the app goes **straight into the native app** (`Now · Stats · You` tabs) — zero landing page, zero WebView chrome.
- \[ ✓\] **A4. Offline boot:** Force-close app, toggle airplane mode or open offline; app boots immediately from the embedded bundle without needing Metro or internet to render.

### B. Android App Blocker Setup (**You → Shield \& Care → Android App Blocker**)

- \[ ✓\] **B1. Visibility:** The **Android App Blocker** card renders inside the **You** tab (replacing the web-only APK download button).
- \[ \] **B2. Restricted Settings (Android 14+):** Tapping **`1. App Info (⋮)`** opens Android App Info and allows enabling **Allow restricted settings**.
- \[✓ \] **B3. Overlay Permission:** Tapping **`2. Overlay`** opens *Display over other apps*; enabling it updates the chip to **`2. Overlay ✓`** upon returning to `waqt.`.
- \[ \] **B4. Usage Access Permission:** Tapping **`Open Usage access settings`** opens Usage Access settings; permitting usage access for **`waqt.`** updates the step to done and status badge to **`Ready`** (no AccessibilityService required).
- ✓\[ \] **B5. Battery Unrestricted:** Tapping **`4. Battery`** prompts/allows unrestricted background battery usage and updates **`4. Battery ✓`**.
- \[ \] **B6. Prayer-Window Foreground Notification:** Low-priority `"waqt. Prayer Guard is on"` notification runs only during active prayer windows and stops itself automatically outside prayer windows.
- \[ \] **B7. Banking App Compatibility (Play Internal Testing):** Open strict banking apps (e.g. Mandiri Livin', BCA Mobile, BRImo) with `waqt.` installed and Usage Access enabled; banking apps open cleanly without "Harmful app / Disable Accessibility" blocks.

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

## G. v1.3.0 additions (Dec 10), test on the real phone

- \[ \] **G1. Blocker with app closed:** force-stop waqt., let `AlarmManager` wake `WaqtGuardService` when the prayer window opens, open Instagram (do NOT open waqt. first). Full-screen `WaqtTakeoverActivity` must appear within ~1–2s. Repeat the next morning without opening waqt.
- \[ \] **G2. At the call:** start Enter Prayer within 5 min of adhan, then at about 20 min, then after 30 min. Result lamp: gold rays, warm, then sage outline. "Started N min after the adhan" is correct. No points on the result screen.
- \[ \] **G3. Masjid jamaah / Jumu'ah:** check in at masjid + jamaah 25 min after adhan: still "at the call" (no decay).
- \[ \] **G4. Isha 19:00 logged 21:00:** shows "Prayed" (added later), streak keeps going.
- \[ \] **G5. Reminder:** with waqt. force-stopped and screen off, the gentle chime notification arrives at adhan. Survives reboot. Timezone change reschedules. Toggle a prayer off in You: no reminder. Without exact-alarm permission the You tab says it may arrive a few minutes late.
- \[ \] **G6. Stats:** new user (5 empty lamps), after 3+ prayers (week grid, closest to the call), legacy-only data, rest day. Tap a lamp: one plain line. No numbers like "index". Arabic week grid: Fajr rightmost.
- \[ \] **G7. Verses:** AR shows Arabic only. EN/ID/MS show Arabic + that language only. Whole verse readable on the blocker pause and on the native overlay (scrolls, buttons stay visible on a small screen).
- \[ \] **G8. Mosques:** All / Masjid / Musholla chips. Real results near you include a musholla or surau. BUG-01 should be gone.
- \[ \] **G9. Logo:** crescent-clock mark on welcome, Now header, You, blocker pause, and the monochrome status-bar icon on the notification.
- \[ \] **G10. Spotlight onboarding:** each permission step rings the right button, opens the right Settings page, returns and auto-advances. Restricted settings (Android 13-15) step works on a sideloaded APK.
- \[ \] **G11. Save to device** (data export) still works (storage permissions were removed).
- \[ \] **G12. Snooze** is 5 minutes in both the app pause and the native overlay.
- \[ \] **G13. Native-language read:** one real speaker each for ID, MS, AR reads Now, pause, result, onboarding.

---

## 3. Bug / Issue Log

| ID | Screen / Component | Severity (Blocker / Major / Minor) | Steps to Reproduce | Expected vs. Actual | Status |
| --- | --- | --- | --- | --- | --- |
| BUG-01 | Mosques |  |  | Mosque is not listed | **re-test on v1.3.0** (search now includes musholla/surau, filter chips; see G8) |
| BUG-02 |  |  |  |  |  |
| BUG-03 |  |  |  |  |  |

---

## 4. Demo Video \& Submission Sign-Off

- \[ \] **Zero Blocker bugs** in Sections A–F.
- \[ \] **Uncut 30s Real-IG Lock Clip Recorded** (shows tapping **`Test on Real IG (Adhan in 10s)`** → scrolling real Instagram → `waqt.` full-screen overlay locking real Instagram).
- \[ \] **BuildGood Portal** **`/submit`** **Updated** (Code link → `https://github.com/titodoni/waqt-sanctuary`, APK download URL updated in *How judges sign in*, YouTube demo video uploaded).

**Tester Sign-Off:** `______tito________________`\
**Date:** `____________`
