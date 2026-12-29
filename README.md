# RozPay

A smart UPI expense tracker for Android (named Smart UPI Expense Tracker until 2026-12-28).

An offline-first Android app for tracking money paid and received.

- Add transactions by hand in a few taps, with remembered names and purposes.
- Or let the app detect payments from bank SMS and UPI app notifications, then review and add them with one tap.
- See monthly totals, spending by category and week, and a comparison with last month.
- All data stays on the phone (SQLite). The app has no server; its only internet use is the check for app
  updates.

Built with React Native, Expo (SDK 58) and Expo Router, in JavaScript.

**Full documentation** (every feature, the money rules, the database, known issues and a change log) is in
[docs/DOCUMENTATION.md](docs/DOCUMENTATION.md). It is updated together with every change to the app.

## Requirements

| Tool          | Version                                                                   |
| ------------- | ------------------------------------------------------------------------- |
| Node.js       | 24 (see `.nvmrc`; with nvm: `nvm use`)                                    |
| npm           | Comes with Node.js                                                        |
| Expo account  | Free, needed only for building the app (`npx eas-cli@latest login`)       |
| Android phone | Any recent Android phone. Builds install with adb over Wi-Fi (see Builds) |

Android Studio is **not** needed. Builds run in the cloud with EAS Build.

## Getting started

```bash
npm install
npm start
```

Then open **Expo Go** on your phone and type the `exp://...` address the command prints (the QR code does not
work with this project). Expo Go has its own empty database, so your real data is never touched.

> Expo Go can show most screens, but payment detection and the nightly backup only work in this app's
> own build, because they use native Android code. Use `npm run build` for that.

## Builds

`npm run build` makes the app you install and use (an APK, built in the cloud). Everything is inside it, so it
works like a normal app without the PC.

A new build is only needed when **native** code changes: files in `modules/`, packages with native code, or
`app.json` plugins and permissions. To see JavaScript changes without a build, use `npm start` (Expo Go).

Installing a new build: Play Protect blocks an APK opened from the browser ("App not installed"), because the app
uses notification access. Install it over adb with Wireless debugging on: `adb install -r <file>.apk`. It installs
as an update and keeps the data. **Do not uninstall the app first**: that deletes all saved transactions.

**Google Play:** `npx eas-cli@latest build --profile production --platform android` makes the app bundle for Play.
JavaScript-only fixes reach installed apps without a build: `npm run update -- --message "What changed"` for the
APK, or `npx eas-cli@latest update --channel production --environment production --platform android --message "What changed"` for Play
(run `node scripts/nativeFingerprint.mjs check` first). The update script stops when native code changed since the
last build of the same version.
A build with native changes needs a higher `version` in `app.json` first. Full steps, the privacy policy draft and
the Data safety answers: `docs/PLAY_STORE.md` and `docs/PRIVACY_POLICY.md`.

The app ID is `com.personal.rozpay` since 2026-12-28 (the phone moved to it on 2026-12-29). The Play version has
the same ID but Google's signing key, so it cannot install over the APK: `docs/PLAY_STORE.md` has the one-time move.

## Commands

```bash
npm start              # try the app in Expo Go (type the exp:// address it prints)
npm test               # run all tests (no phone needed)
npm run format         # tidy the code formatting
npm run check          # lint + format check + tests (run before committing)
npm run build          # build the app you install (install it with adb, see Builds)
```

## Folder structure

```
src/
  app/            Screens. Expo Router turns each file into a route (history.js -> /history).
    (tabs)/       The bottom tabs: Expenses (index.js), Given & Taken (given-taken.js), Reports, More.
    history.js           All expenses and income, with search and filters (opened from Expenses and More).
    transaction/  Add (new.js) and Edit ([id].js) a transaction.
    review-payments.js   Payments detected from bank SMS, waiting for Add or Ignore.
    payment-detection.js Notification access, battery and alert settings.
    bank-accounts.js     The bank accounts found in SMS (rename, merge, delete, add by hand).
    categories.js        Rename, hide, merge and delete categories.
    shops/        Shop accounts (take now, pay later): the list (index.js) and a statement ([id].js).
    backup.js            Save everything to a file, restore it, and the nightly backup.
    person/[name].js     One person's money given and taken, with the money back button.
    _layout.js    Opens the database, runs migrations, sets up navigation.
  components/     Reusable UI pieces, by kind: basics/, form/, icons/, rows/, sections/, wrappers/.
  constants/      Theme (colours, spacing, font sizes) and fixed lists (default categories).
  db/             All SQL. One file per area (transactions, reports, detected payments...).
                  migrations.js upgrades the database schema without losing data.
  domain/         Business rules with no UI or SQL: validation, bank SMS parsing,
                  category suggestions, form helpers.
  hooks/          Small React hooks (loading data, the current day, undo).
  services/       Payment detection glue, backup files and the nightly backup.
  utils/          Plain helpers: money, dates, text, app names, toasts and dialogs (notify.js).
modules/
  upi-notification-listener/   Local native Android module (Kotlin): reads payment notifications,
                               shows the "Payment detected" alert, checks battery settings.
tests/            Node tests for money, dates, parsing and all database logic.
docs/             DOCUMENTATION.md, the complete reference for the app.
```

## Conventions

- **Money** is stored and calculated as whole paise (integers): ₹12.50 is `1250`. Never use decimals for money.
- **Colours for amounts**: money paid is always red, money received is always green. Use the `Amount` component
  (or `amountColor()` from the theme) for every amount shown on screen.
- **Direction**: `'debit'` = money paid (an expense), `'credit'` = money received (income).
  Income is never counted as spending.
- **Money given and taken** (`loan_type`: lent, borrowed, lent_repaid, borrowed_repaid) is not spending or income.
  It is left out of those totals and summed per person (matched by name, ignoring case). Money received back or
  returned cannot be more than the person's remaining amount (`checkReturnAmount` in `src/db/people.js`).
- **On-screen words** for these come from `src/domain/entryTypes.js`. The app never shows the words loan, lend, borrow,
  owe or repay; it says "I gave money", "I took money", "Money to receive", "Money to return" and so on.
- **Dates** are stored as UTC milliseconds and shown in the phone's local time.
- **SQL** always uses `?` placeholders, never string concatenation.
- **Database changes** go in a new migration at the end of `src/db/migrations.js`. Never edit a shipped one.
- **Formatting** is done by Prettier (`npm run format`); settings are in `.prettierrc.json`.

## How payment detection works

1. With your permission (Settings > Notification access), the app's Android service sees new notifications.
2. It looks only at SMS apps and UPI apps (Google Pay, PhonePe, Paytm, BHIM, Amazon), never chats or email, and
   keeps only ones that look like payments: an amount (₹, Rs, INR) plus words like debited, credited or paid.
   OTPs are never kept.
3. Kept messages wait in private app storage until the app opens, then move into the database.
4. Each one is read for amount, paid/received, bank, last 4 account digits, name and UPI reference.
   Messages it cannot read are kept for 90 days. When the reader learns new formats, the last 30 days of them
   are read again.
5. You review them: **Add**, **Edit** or **Ignore**. Same UPI reference = duplicate. Similar payments
   without a reference are flagged as possible duplicates, never merged silently.

Limits: Google Pay does not notify for money you send (the bank SMS covers it). If a bank sends no SMS and
no app notification, the payment cannot be detected; add it by hand.

## Privacy and security

- Data is stored only on the phone, in the app's private storage. Uninstalling the app deletes it.
- Android's cloud backup is off. If you set up a new phone by copying straight from the old one, Android may
  copy the app's data too; otherwise move it with a backup file.
- The only internet use is the check for app updates (Expo's update service). It sends a random install ID and
  details of the app version, never entries or messages.
- Payment detection remembers which messages it has seen as short one-way codes, not their text.
- No bank passwords, UPI PINs, OTPs or full account numbers are ever stored (only the last 4 digits).
- The database is not encrypted. Anyone who can unlock the phone and open the app can see the data.
- Test files use made-up sample messages only.
