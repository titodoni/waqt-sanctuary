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
- **Qibla:** calculated on the phone. Nothing is sent.
These services receive your IP address and coordinates under their own policies. We do not run a server that stores them and we do not link them to you. You can decline location permission and enter a city instead.

## Accessibility Service and overlay
To show the prayer pause, waqt. uses an Android Accessibility Service. It reads **only the package name of the app in front** and is declared with `canRetrieveWindowContent="false"`, so it cannot read text, messages, passwords or anything on screen. It does not click, type or change anything. The package name is compared on the device with your chosen list and is never stored or sent. The "display over other apps" permission is used only to draw the pause. You can switch both off in Android Settings at any time.

## Permissions
Location (prayer times, Qibla, nearby masjid), notifications and exact alarms (reminders at the adhan time), foreground service (keeps the guard running), battery optimization exemption (optional, so the system does not stop the guard), boot completed (restores reminders), vibration.

## Sharing, sale, children
We do not sell or share personal data, and we do not show ads. The app is not directed to children under 13.

## Your choices
Deny or revoke location, notification and accessibility access in Android Settings. Delete everything by uninstalling or clearing app storage.

## Changes
If this policy changes, the new version will be published here with a new effective date.
