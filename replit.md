# waqt. (`waqt-sanctuary`)

Calm, private, anti-riyaa prayer-on-time companion: Expo / React Native app (`artifacts/waqt/`), native Android app blocker (`id.waqt.app`), and browser simulation web demo.

## Run & Operate

- `pnpm --filter @workspace/waqt run dev` — start Expo Metro dev server
- `pnpm --filter @workspace/waqt run build` — build static Expo Go bundles (`scripts/build.js`) and export web demo (`build:web` → `web-build/`)
- `pnpm --filter @workspace/waqt run build:web` — export Expo web demo (`expo export -p web --output-dir web-build`)
- `pnpm --filter @workspace/waqt run serve` — serve `static-build/` + `web-build/` via `server/serve.js` (web demo at `/`, SPA fallback for routes, Expo Go page at `/expo` and `/expo-go`, native manifests via `expo-platform` header)
- `pnpm --filter @workspace/waqt run typecheck` — TypeScript check for the app
- `node artifacts/waqt/tests/state.test.mjs` — state/record/rest-mode unit tests
- `pnpm run typecheck` — workspace-wide typecheck

## Where Things Live

- `artifacts/waqt/app/` — Expo Router screens (`(tabs)/{index,stats,you}.tsx`, `onboarding.tsx`, `takeover.tsx`, `focus.tsx`, `+not-found.tsx`)
- `artifacts/waqt/lib/` — prayer window calculations (`prayer.ts`), pure state helpers (`state.ts`), stats (`stats.ts`), 4-language i18n (`i18n.ts`), native guard bridge (`nativeGuard.ts`), release APK URL (`links.ts`)
- `artifacts/waqt/android/app/src/main/java/dev/waqt/app/` — native Android blocker (`WaqtGuardService` with `UsageStatsManager`, `WaqtTakeoverActivity`, `WaqtOverlayManager`, `WaqtGuardModule`, `WaqtGuardPackage`, `WaqtPrefs`, `ReminderScheduler`)
- `artifacts/waqt/server/serve.js` — zero-dependency Node static server for Expo Go + web demo
- `.github/workflows/build-android-apk.yml` — builds the signed release APK (JDK 21, Node 22) and publishes to release tag `latest-apk`
- `TEST_REPORT.md` — manual real-device APK QA checklist

## Product Rules & Gotchas

- **Three tabs only**: Now, Stats, You. No accounts, leaderboards, or score sharing (invite link only).
- **Copy & tone**: Calm, zero-guilt; CTA is **Enter Prayer** (never "Lock In & Pray"). Malay uses *Solat*.
- **Languages & themes**: EN / ID / MS / AR (with automatic RTL mirroring) and Obsidian Dark / Alabaster Light themes.
- **Honest scope**: Web build is a browser simulation; real system-level app blocking is Android-only via the APK (`WaqtGuard` inspects only foreground app package names, never screen content).
- **Islamic content sources**: Quran translations are fetched at runtime from **QuranEnc.com** and Hadith from **HadeethEnc.com** (cached locally on the user's device; no QuranEnc/HadeethEnc text is committed to this repository). Their text remains subject to IslamHouse / QuranEnc / HadeethEnc terms, not the code license.
- **Toolchain**: Workspace uses `pnpm` only (`npm` is blocked by preinstall). Android Gradle builds require JDK 21 (`/usr/lib/jvm/java-21-openjdk-amd64`), not JDK 25.
