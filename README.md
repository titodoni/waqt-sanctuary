# waqt. (`waqt-sanctuary`)

Calm, private, anti-riyaa prayer-on-time companion for Muslims: Expo / React Native app (`artifacts/waqt/`), native Android Prayer Guard (`id.waqt.app`), and browser demo.

## Features
- **Prayer times & gentle reminders** for your location and chosen calculation method (via [Aladhan API](https://aladhan.com/prayer-times-api)).
- **Android Prayer Guard (Usage Access):** During active prayer windows, detects when a user-selected distracting app opens via Android's `UsageStatsManager` (`PACKAGE_USAGE_STATS`) and launches a full-screen pause screen (`WaqtTakeoverActivity`) — **no `AccessibilityService` and no floating overlays over other apps**.
- **Khushu focus & Qibla compass**, nearby masjid & musholla/surau (via OpenStreetMap Overpass), Rest Mode for excused days, and private on-device Stats.
- **4 languages:** English, Bahasa Indonesia, Bahasa Melayu, and Arabic (RTL), with Obsidian Dark and Alabaster Light themes.
- **Private by design:** No accounts, no ads, no analytics, no public leaderboards.

## Islamic Content Sources & Licensing
- **Quran translations** are fetched at runtime from **[QuranEnc.com](https://quranenc.com)** (IslamHouse.com / Islamic Content Service Association in Languages) and cached locally on the user's device.
- **Hadith** are fetched at runtime from **[HadeethEnc.com](https://hadeethenc.com)** (IslamHouse.com / Islamic Content Service Association in Languages) and cached locally on the user's device.
- **No QuranEnc.com or HadeethEnc.com text is stored in this repository as data files.** All texts from QuranEnc.com and HadeethEnc.com remain subject to their own terms of use and are **not** covered by this repository's code license.

## Development
This workspace uses `pnpm` only.

```bash
pnpm install
pnpm --filter @workspace/waqt run typecheck
node --test artifacts/waqt/tests/*.test.mjs
pnpm --filter @workspace/waqt run dev
```

Android Gradle builds require **JDK 21**. Releases are built automatically by `.github/workflows/build-android-apk.yml`.
