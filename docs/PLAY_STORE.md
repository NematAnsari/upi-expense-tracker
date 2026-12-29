# Google Play release checklist

> Steps and draft answers for publishing RozPay on Google Play. Items
> marked **Review** are legal or policy answers: check them yourself in the Play
> Console. Nothing here is a guarantee that Google will approve the app.

## The app

| Item | Value |
| --- | --- |
| App name | RozPay. A quick web search on 2026-12-29 found no app with this name, but close names exist (for example Razorpay, a large Indian payments company). That was not a trademark search: before the first upload, have someone search the IP India trademark records (ipindia.gov.in) and decide. **Review** |
| Application ID | `com.personal.rozpay` (permanent after the first upload) |
| Version | `version` in app.json (1.0.2); the version code is raised by EAS on each production build (`autoIncrement`) |
| Build | `npx eas-cli@latest build --profile production --platform android` makes an app bundle (AAB) for Play |
| Signing | EAS keeps the upload key. Turn on Play App Signing when you upload the first bundle |

The first build with the new Application ID makes a new signing key. If the build asks for it, run the build command in a terminal (not with `--non-interactive`) and let EAS generate the key.

## Moving your own data to the Play version

The RozPay on the owner's phone is the preview APK (installed 2026-12-29). The Play version has the same app ID (`com.personal.rozpay`) but is signed with Google's key (Play App Signing), so Android refuses to install it over the preview ("App not installed"). Move once, the same way as from the old app (the owner's pick, 2026-12-29):

1. In RozPay: More > Backup > Save backup, and keep the file off the phone (Drive, or WhatsApp to yourself). Note the number of entries on the Backup screen.
2. Uninstall RozPay. **Warning:** this deletes the data on the phone, so make sure step 1 worked first.
3. Install RozPay from Play.
4. More > Backup > Restore, pick the file, and check that the number of entries matches.
5. Set up payment detection again: notification access, payment alerts, and battery set to Unrestricted. Choose the automatic backup folder again if you use it.

After that, test new builds through Play's **Internal testing** track instead of preview APKs: they are signed with the same key, install over the Play version without losing data, and Play Protect does not block them.

## Installing a preview APK (Play Protect)

Google Play Protect in India blocks an app opened from a browser, chat app or file manager when it asks for notification access, which RozPay needs. The phone then shows only "App not installed" (seen with build 1.0.1 on 2026-12-29; the same file installed fine over adb). What works:

- Install from the laptop over adb, with Wireless debugging on: `adb install <file>.apk`. This check does not apply to adb.
- After the Play release, use the Internal testing track (above).

Over-the-air updates (`npm run update`) install nothing, so they are not affected.

## Over-the-air updates (no new build)

- JavaScript-only fixes: first `node scripts/nativeFingerprint.mjs check` (it stops when native code changed since the last build of this version), then `npx eas-cli@latest update --channel production --environment production --platform android --message "What changed"`. Phones get the update the next time the app is opened and closed.
- A change to native code (a new native package, the Kotlin module, app.json plugins or permissions) needs a new build. Raise `version` in app.json first (for example 1.0.2 to 1.0.3), because updates only reach builds with the same version.
- The preview APK uses the `preview` channel: `npm run update -- --message "What changed"` (checks the native code first; the script passes `--platform android`, because a web bundle fails). Changing the npm scripts counts as a native change (see DOCUMENTATION section 12).

## Store listing

- [ ] Short description (80 characters) and full description
- [ ] App icon 512 x 512 (from `assets/icon.png`), feature graphic 1024 x 500, at least 2 phone screenshots
- [ ] Category: Finance
- [ ] Contact email
- [ ] Privacy policy URL: publish `docs/PRIVACY_POLICY.md` (after review, with its placeholders filled in) on a public page, for example GitHub Pages or Google Sites. Expo's privacy pages start at https://expo.dev/privacy-explained (check the current link to its privacy policy)

## App content (Play Console > Policy > App content)

| Section | Draft answer | |
| --- | --- | --- |
| Privacy policy | The public URL above | **Review** |
| Ads | No ads | |
| App access | No login; all features open without an account | |
| Content rating | Fill the questionnaire: no violence, no user content, no sharing | **Review** |
| Target audience | 18 and over (money and bank messages) | **Review** |
| Financial features | Personal finance tracking only; no loans, payments or banking services | **Review** |
| Data safety | See below | **Review** |
| Government apps, news, health | Not applicable | |

## Data safety (draft answers)

Google counts data as "collected" when it leaves the phone. Entries and bank messages never do. The only data that leaves is the update check (expo-updates), and the answers below for it follow Expo's guide, https://docs.expo.dev/eas-update/store-privacy-declarations/ (read on 2026-12-29). The owner's pick on 2026-12-29: keep the update check and declare it.

| Question | Draft answer | |
| --- | --- | --- |
| Does the app collect or share any required user data types? | Yes: only the update check, below | **Review** |
| Is all user data encrypted in transit? | Yes: the update check uses HTTPS | **Review** |
| Can users request that data be deleted? | On the phone, uninstall or clear storage deletes everything. Expo keeps the update check records (install ID and IP address); Expo's guide says to answer yes only if the app offers a way to delete | **Review** |
| Device or other IDs | Collected, not shared (Expo is a service provider). Required, not processed ephemerally. Purposes: App functionality, Analytics. This is the random install ID made by the app | **Review** |
| App info and performance > Crash logs | Collected, not shared. Required, not processed ephemerally. Purpose: Analytics. Sent only when an update fails to start (the failed update IDs, and the error text once) | **Review** |
| Everything else (messages, financial info, contacts, location and so on) | Not collected: processed and stored only on the phone | **Review** |

## Permissions and sensitive access

| Access | Why | Shown to the user |
| --- | --- | --- |
| Notification access (`NotificationListenerService`) | Finds payments in SMS and UPI app notifications | The "Read payment notifications?" popup before Android settings open, then Android's own screen |
| Post notifications (Android 13+) | The "Payment detected" alert | Android's permission question |
| Internet, network state (`INTERNET`, `ACCESS_NETWORK_STATE`) | Update check only | Not a runtime permission |
| Background work (`RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `FOREGROUND_SERVICE`) | The automatic backup. Android's WorkManager adds these: it keeps the nightly job after a restart and lets it finish. The app shows no foreground notification of its own | Not a runtime permission. **Review** |
| `com.personal.rozpay.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Added by Android's AndroidX library (it protects the app's own receivers); only this app can use it | Not shown |
| Not used | SMS read or receive, contacts, location, exact alarms; storage, overlay and vibrate permissions are blocked in app.json (`blockedPermissions`) | Never asked |

Play may ask why the app uses notification access during review. A short answer: "The app reads payment notifications from the user's SMS and UPI apps, only after the user turns on notification access, to add their expenses automatically. Data stays on the device." **Review**

## Before each release

- [ ] `npm run check` passes (lint, formatting, tests)
- [ ] `npx expo-doctor` passes
- [ ] Test the build on a phone: add, edit, delete, Review payments, backup and restore. Before the Play release, the preview APK (installed over adb); after it, the Internal testing track
- [ ] Raise `version` if native code changed since the last build
- [ ] Production build, upload to the Internal testing track first, then Production
