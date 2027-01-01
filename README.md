# waqt. (`waqt-sanctuary`)

Calm, private, anti-riyaa prayer-on-time companion for Muslims: Expo / React Native app (`artifacts/waqt/`), native Android Prayer Guard (`id.waqt.app`), and browser demo.

## Features
- **Prayer times & gentle reminders** for your location and chosen calculation method (via [Aladhan API](https://aladhan.com/prayer-times-api)).
- **Android Prayer Guard (Usage Access):** During active prayer windows, detects when a user-selected distracting app opens via Android's `UsageStatsManager` (`PACKAGE_USAGE_STATS`) and launches a full-screen pause screen (`WaqtTakeoverActivity`) — **no `AccessibilityService` and no floating overlays over other apps**.
- **Khushu focus & Qibla compass**, nearby masjid & musholla/surau (via OpenStreetMap Overpass), Rest Mode for excused days, and private on-device Stats.
- **4 languages:** English, Bahasa Indonesia, Bahasa Melayu, and Arabic (RTL), with Obsidian Dark and Alabaster Light themes.
- **Private by design:** No accounts, no ads, no analytics, no public leaderboards.

## Content sources

Indonesian Qur'an meaning translations in this app come from [QuranEnc.com](https://quranenc.com). Hadith texts come from [HadeethEnc.com](https://hadeethenc.com). Their texts are shown as published, free for every user, and follow IslamHouse terms, not this project's code licence. No QuranEnc or HadeethEnc text is stored in this repository; the app fetches it from their API and caches it on the user's device.

### Release checklist (IslamHouse attribution)
- Before each release, check [QuranEnc.com](https://quranenc.com) for a newer translation version and update the fallback version shown in attribution (`artifacts/waqt/lib/islamicContent.ts`).
- Report any text errors found to IslamHouse by replying on the written permission email thread.

## Development
This workspace uses `pnpm` only.

```bash
pnpm install
pnpm --filter @workspace/waqt run typecheck
node --test artifacts/waqt/tests/*.test.mjs
pnpm --filter @workspace/waqt run dev
```

Android Gradle builds require **JDK 21**. Releases are built automatically by `.github/workflows/build-android-apk.yml`.
