<p align="center">
  <img src="docs/assets/feature-graphic-1024x500.png" alt="waqt. — Stop the scroll. Make the prayer." width="100%" />
</p>

<h1 align="center">waqt.</h1>

<p align="center">
  <strong>Stop the scroll. Make the prayer.</strong><br />
  A calm, private, anti-riyaa prayer-time & distraction-blocking companion for Android.
</p>

<p align="center">
  <a href="https://github.com/titodoni/waqt-sanctuary/releases/download/latest-apk/waqt.apk"><strong>Download Android APK (v1.5.0)</strong></a>
  ·
  <a href="https://waqt.asmorodonitito.my.id/">Website</a>
  ·
  <a href="https://waqt-sanctuary.replit.app/">Web Preview</a>
  ·
  <a href="https://waqt.asmorodonitito.my.id/privacy">Privacy Policy</a>
</p>

---

## Screenshots

| Now & Sun Arc | Adhan Pause | Khushu Timer |
| :---: | :---: | :---: |
| <img src="docs/assets/now.png" alt="Now screen" width="230" /> | <img src="docs/assets/takeover.png" alt="Adhan Pause screen" width="230" /> | <img src="docs/assets/focus-khushu.png" alt="Khushu Timer screen" width="230" /> |

| Your Lamps (Private) | Qibla Compass | Apps & Rest Mode |
| :---: | :---: | :---: |
| <img src="docs/assets/stats.png" alt="Your Lamps stats screen" width="230" /> | <img src="docs/assets/qibla.png" alt="Qibla Compass screen" width="230" /> | <img src="docs/assets/you.png" alt="Prayer Pause and Rest Mode screen" width="230" /> |

---

## Why `waqt.`?

Most habit and prayer apps turn worship into social clout—streaks, public leaderboards, ads, and noisy alarms. `waqt.` is built around **ikhlas (sincerity)** and **calm boundaries**:

- **Calm Adhan Pause (`waqt. Prayer Guard`):** When a prayer window opens and you open a distracting app you chose (Instagram, TikTok, YouTube, X, etc.), `waqt.` launches its own full-screen sanctuary with an authentic verse—tap **Enter Prayer** for Khushu mode, or **hold 5 seconds to snooze**.
- **Anti-Riyaa & 100% Private:** No accounts, no ads, no analytics, no cloud sync, and no public leaderboards. Your prayer lamps, rest days, and chosen apps stay strictly on your device.
- **Built with Islamic Nuance:** Brother & Sister nuance, dignified **Rest / Excused Mode** (never breaks consistency), Friday **Jumu'ah** focus, **Qibla compass**, and nearby **masjid & musholla/surau** lookup via OpenStreetMap Overpass.
- **4 Languages + Full Arabic RTL:** English, Bahasa Indonesia, Bahasa Melayu, and العربية (`RTL`), with Obsidian Dark and Alabaster Light themes.
- **Regional Prayer Authorities:** Supports KEMENAG (Indonesia), JAKIM (Malaysia), Umm al-Qura, and Muslim World League via [Aladhan API](https://aladhan.com/prayer-times-api).

---

## Android Trust & Banking-App Compatibility

`waqt.` **never uses `AccessibilityService`** and **never draws persistent floating overlays** over other apps:

| Architecture | `waqt.` Approach |
| :--- | :--- |
| **App Detection** | Android **Usage Access (`PACKAGE_USAGE_STATS`)** — checks only the foreground package name in memory. Cannot read screens, messages, or passwords. |
| **Pause UI** | Launches its own full-screen `WaqtTakeoverActivity` during active prayer windows only. |
| **Background Lifecycle** | `WaqtGuardService` starts at Adhan via `AlarmManager` and **stops itself automatically** outside prayer windows. |
| **Banking Apps** | Designed to avoid anti-fraud triggers in Mandiri Livin', BCA Mobile, BRImo, and Maybank MAE. |

---

## Content sources

Indonesian Qur'an meaning translations in this app come from [QuranEnc.com](https://quranenc.com). Hadith texts come from [HadeethEnc.com](https://hadeethenc.com). Their texts are shown as published, free for every user, and follow IslamHouse terms, not this project's code licence. No QuranEnc or HadeethEnc text is stored in this repository; the app fetches it from their API and caches it on the user's device.

### Release checklist (IslamHouse attribution)
- Before each release, check [QuranEnc.com](https://quranenc.com) for a newer translation version and update the fallback version shown in attribution (`artifacts/waqt/lib/islamicContent.ts`).
- Report any text errors found to IslamHouse by replying on the written permission email thread.

---

## Repository Structure

```text
artifacts/waqt/          # Expo / React Native app + native Android Prayer Guard (id.waqt.app)
  app/                   # Screens: (tabs)/index, stats, you, takeover, focus
  components/            # UI primitives, Lamp, FocusRing, QiblaCompass
  lib/                   # Prayer schedule, Aladhan, Overpass, QuranEnc/HadeethEnc runtime client
  android/               # Native Android UsageStatsManager & WaqtTakeoverActivity
  tests/                 # Node unit test suite (96 tests)
.github/workflows/       # Automated signed Android APK & AAB build (JDK 21)
```

## Development

This workspace uses `pnpm` only. Android Gradle builds require **JDK 21**.

```bash
pnpm install
pnpm --filter @workspace/waqt run typecheck
node --test artifacts/waqt/tests/*.test.mjs
pnpm --filter @workspace/waqt run dev
```

Releases (`waqt.apk` and `waqt.aab`) are built automatically on pushes to `main` by `.github/workflows/build-android-apk.yml` and published to the [`latest-apk`](https://github.com/titodoni/waqt-sanctuary/releases/tag/latest-apk) release.
