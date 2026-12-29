# RozPay: Privacy Policy

> **DRAFT for the owner's review.** This text describes how the app works as of
> 2026-12-29. It is not legal advice, and nobody has checked it against any law or
> Google Play policy. Read it, fill in the placeholders (`<EFFECTIVE_DATE>`,
> `<CONTACT_EMAIL>` and `<EXPO_PRIVACY_POLICY_LINK>`), and have it reviewed before
> you publish it at a public web address for the Play Console.

**Effective date:** `<EFFECTIVE_DATE>`
**Contact:** `<CONTACT_EMAIL>`

## Summary

- RozPay keeps your expenses **on your phone**. It has no account and no ads, and it adds no analytics or crash reporting tools.
- If you turn on notification access, it reads notifications from your SMS and UPI apps to find payments. It keeps only payment messages, never one-time passwords (OTPs).
- Nothing you enter and no message it reads is sent to us or to anyone else. The only internet use is a check for app updates (see "Internet use").

## What the app reads

**Notifications, only if you allow it.** Payment detection works only after you turn on Notification access for the app in Android settings. You can turn it off there at any time.

- The app looks only at notifications from these apps: Google Messages, Samsung Messages, the phone's own messages app, Google Pay, PhonePe, Paytm, BHIM and Amazon (Amazon Pay). Notifications from every other app (chats, email, social media and so on) are ignored and never stored.
- From those apps it keeps a notification only when it looks like a payment message (an amount and a word like "debited", "credited", "paid" or "received", in English or Hindi). One-time passwords (OTPs) and SMS sent from an ordinary phone number (a person, not a bank) are never kept.
- At most the first 1,000 characters of a message are kept.
- So that the same payment is not listed twice, the app remembers the last 1,000 notifications it has seen as short one-way codes, not as text.
- The app does not ask for permission to read your SMS inbox.

## What the app stores, on your phone only

- The entries you add: amount, date, category, payment mode, names you type, notes.
- Payments it found, with the text of the bank or UPI message:
  - **waiting for your review:** kept until you add or ignore them;
  - **added as an entry:** the message stays with the entry while the entry exists. If you delete the entry, the payment goes back to Review;
  - **ignored, or not a payment after all:** deleted after 90 days. The newest message is kept even when it is older, so the app can tell you when no bank message has come for a while.
- Bank accounts it finds, shown as the bank's name and the last 4 digits of the account or card. For an account you merge or delete, the app keeps that bank name and those 4 digits, so a later message does not add it again. Full account numbers, card numbers, PINs and passwords are never stored.
- Names of people and shops you record, and your settings.
- **A copy for Undo:** before a restore replaces your data, the app saves a copy of what was on the phone, waiting bank messages included, so you can undo the restore. Only the latest copy is kept. Undo uses it up, and the next restore replaces it.

This data is in the app's private storage. Other apps cannot read it. Android's own cloud backup is turned off for this app, so:

- uninstalling the app deletes this data;
- Google keeps no copy of it. If you set up a new phone by copying straight from the old one (cable or phone-to-phone), Android may copy the app's data too; otherwise move it with a backup file (see below).

## Backups you make

- **Backup file:** when you tap to back up, the app makes a file with your entries, categories and accounts (not the waiting bank messages) and opens Android's share menu. You choose where it goes (for example Google Drive, WhatsApp or email). The file has no password; keep it somewhere private. The app keeps its own copy for about an hour, so the app you picked has time to read it, and then deletes it.
- **Restore:** when you pick a backup file, the app deletes its copy of that file once it has read it.
- **Automatic backup:** if you turn it on, the app saves a backup file every day to a folder you pick on your phone, and keeps its newest 7 files there (other files in that folder are never touched). The files stay on your phone unless that folder is synced by another app you use.

## Internet use

The app does not send your data anywhere. It connects to the internet only to check Expo's update service (expo.dev) for app updates, each time the app starts. The check is sent over HTTPS and includes:

- a random install ID created by the app (not made from your phone's hardware IDs or any account);
- the platform (Android), the app's version, the update channel, and the IDs of the current and built-in updates;
- only if an app update failed to start: the IDs of up to 5 failed updates and, once, the error text of the last failure (up to 1,024 characters).

Like any internet request, it also shows your IP address to that service. Expo stores the install ID and IP address with each request, and uses them to count installs and failed updates and to roll out updates. Expo keeps the error text in its raw logs for 3 days. The check never includes your entries, messages or any personal details. Expo handles these requests as a service provider; its privacy policy: `<EXPO_PRIVACY_POLICY_LINK>`.

## Sharing

We do not sell your data, and we do not receive it at all. Apart from the update check above, the app sends nothing to anyone.

## Deleting your data

- Uninstall the app, or clear its storage in Android settings (Apps > RozPay > Storage > Clear storage). This deletes everything the app stored on the phone, the copy for Undo included.
- Backup files you made stay where you saved them; delete them there.
- Records of update checks (install ID and IP address) are kept by Expo, as described in "Internet use". They hold no entries or messages.

## Age

RozPay is meant for adults (18 and over). It is not directed at children.

## Changes

If this policy changes, the new version will be posted at this address with a new effective date.

## Contact

Questions about this policy: `<CONTACT_EMAIL>`.
