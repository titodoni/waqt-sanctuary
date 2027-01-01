# waqt. Privacy Policy

Effective date: December 10, 2026
Developer: AOS Studio (titodoni). Contact: tito@asmorodonitito.my.id
App: waqt. Prayer Times & Focus (`id.waqt.app`)

## Short version
waqt. has no accounts, no ads and no analytics. What you log stays on your phone. The app sends your coordinates to two public services only to give you prayer times and nearby masjid.

## What stays on your device
Your settings, chosen apps, prayer log, rest days, streaks, snoozes and focus sessions are stored locally on your phone. We do not receive them. Uninstalling the app deletes them.

## What leaves your device
- **Prayer times:** your latitude and longitude (or the city you enter) and the calculation method are sent to the Aladhan API (`api.aladhan.com`).
- **Nearby masjid and musholla:** your coordinates are sent to OpenStreetMap Overpass servers to find places nearby.
- **Quran verses and Hadith:** fetched at runtime from **QuranEnc.com** and **HadeethEnc.com** (no personal data is sent) and cached locally on your device.
- **Qibla:** calculated on the phone. Nothing is sent.
These services receive your IP address and coordinates under their own policies. We do not run a server that stores them and we do not link them to you. You can decline location permission and enter a city instead.

## Usage Access and prayer pause
To show the prayer pause when you open a distracting app during a prayer window, waqt. uses Android's **Usage Access** (`PACKAGE_USAGE_STATS`) — **not** an Accessibility Service. It checks **only the package name of the app in front** during active prayer windows and stops automatically outside prayer times. It cannot read text, messages, passwords or anything on screen, and it launches its own full-screen pause screen instead of drawing a floating overlay over other apps ("display over other apps" is used only so Android permits launching the pause screen from the background). The foreground app name is checked on the device in memory and is never stored or sent. You can switch both off in Android Settings at any time.

## Permissions
Location (prayer times, Qibla, nearby masjid), Usage Access and Display over other apps (detects chosen apps during prayer windows and opens the prayer pause), notifications and exact alarms (reminders at the adhan time and waking Prayer Guard at prayer time), foreground service (runs only during active prayer windows), battery optimization exemption (optional, so the system does not delay prayer windows), boot completed (restores reminders), vibration.

## Sharing, sale, children
We do not sell or share personal data, and we do not show ads. The app is not directed to children under 13.

## Your choices
Deny or revoke location, notification, usage access, and display-over-other-apps permissions in Android Settings. Delete everything by uninstalling or clearing app storage.

## Changes
If this policy changes, the new version will be published here with a new effective date.
