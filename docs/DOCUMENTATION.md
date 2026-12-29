# RozPay: Documentation

The complete reference for what the app does, how it is built and the rules it follows.
Everything about the app is defined here. When the app changes, this file changes too (see section 1).

| | |
| --- | --- |
| Last updated | 2026-12-29 |
| Database schema version | 12 |
| Automated tests | 316, all passing |
| Platform | Android only |
| Personal data | Not included here on purpose: no names, account numbers, project IDs or real messages |

## 1. Keeping this document up to date

This file is the single source of truth. Update it **in the same change** as the code, not later.

| If you change... | Update these sections |
| --- | --- |
| A screen, button, label or flow | 4 (Features) and, if it affects counting, 5 (Money rules) |
| On-screen wording | 3 (Wording rules) and the section that shows it |
| The database (any new migration) | 6 (Data model), the version in the table above, and 10 if backup is affected |
| A package, command or build step | 7 (Technology) and 12 (Build and run) |
| Payment detection, parsing or the native module | 8 and 9 |
| Tests (count or new files) | 11 and the count in the table above |
| A bug is found or fixed | 13 (Known issues) |
| A feature is added, removed or changed on purpose | 14 (Decisions) and 15 (Change log) |

Every update also adds one line to the change log (section 15) and refreshes "Last updated" above.
Do not leave a removed feature described anywhere in this file.

## 2. What the app is

An offline-first Android app for one person to track money in India.

- Add expenses and income by hand in a few taps, with remembered names and purposes.
- Let the app **detect payments from bank SMS and UPI app notifications**, then review and add them with one tap.
- Track **money given to and taken from people**, kept apart from spending and income.
- Keep a running account with a **shop where you take now and pay later** (for example tea paid monthly).
- See monthly totals, spending by category and a comparison with last month.
- **Back up** everything to a file and restore it, by hand or automatically every day.
- All data stays on the phone in SQLite. There is no server, no account and no upload, and Android's own backup to Google is off. Backup files you make yourself are the only copies.

## 3. Wording rules

The app never shows the words loan, lend, borrow, owe or repay. The internal names (`loan_type`, `lent`...) are unchanged; only what the screen says follows these rules. The source of the wording is `src/domain/entryTypes.js` (type names) and `src/domain/people.js` (balance text).

| Use | Instead of |
| --- | --- |
| I gave money, I took money | lend, borrow |
| Money to receive, Money to return | owed to you, you owe |
| Money received back, Money returned | repaid |
| Remaining amount, Fully settled | outstanding, cleared |

Amounts are always colored: money paid is **red**, money received is **green**. This comes from one `Amount` component and `amountColor()` in the theme. Colors for other meaning (forest green for actions, amber for warnings) are never used on amounts.

## 4. Features

### 4.1 Screens at a glance

| Where | Screen | What it is for |
| --- | --- | --- |
| Tab | **Expenses** | The month's totals card, to-do pills, the list by day |
| Tab | **Given & Taken** | People you gave money to or took money from |
| Tab | **Reports** | Month: what was spent, split by category, and where it went. Days: quick facts, a heat calendar, by weekday and week by week. Year: 12 months at a glance |
| Tab | **More** | Review payments and the less frequent screens |
| Opened from tabs | Add / Edit transaction | The form (`transaction/new.js`, `transaction/[id].js`) |
| Opened from tabs | History | Every expense and income entry, any month, with filters |
| Opened from tabs | Person page | One person's balance, buttons and history (`person/[name].js`) |
| Opened from More | Review payments | Detected payments as cards: pick what each was, then Add or Ignore |
| Opened from More | Payment detection | One health card (access, battery, alerts) and a button to Review payments while payments wait |
| Opened from More | Bank accounts | Rename accounts found in bank SMS, add your own |
| Opened from More | Shop accounts, Statement | Take now, pay later accounts (`shops/index.js`, `shops/[id].js`) |
| Opened from More | Backup & restore | Save everything to a file, bring it back, automatic daily backup (`backup.js`) |
| Opened from More | Categories | Add, rename, hide, merge or delete categories (`categories.js`) |

The More tab (`more.js`, parts in `sections/MoreTiles.js`):

- **The mint Review card** on top: "3 payments to review", "Detected automatically" and a **Review now** button while payments wait; "All caught up" and "No payments waiting" with › otherwise. Tapping it opens Review payments either way. The screen waits a moment for the count, and leaves the card out if the count cannot be read, so it never says "All caught up" by mistake. Each tile line loads on its own: one that cannot be read keeps its fallback text.
- **Six white tiles**, two a row, each with an icon, a short name, a › and a live line (`src/domain/moreLines.js`):

| Tile | Opens | Live line |
| --- | --- | --- |
| History | History | Search past entries |
| Shop accounts | Shop accounts | "₹1,200 due" (all shops together), "Nothing due" or "No shops yet" |
| Bank accounts | Bank accounts | "3 accounts" or "None yet" |
| Detection | Payment detection | "✓ Working" in green, "Quiet 5 days" in amber (all set up, but no bank message for 3 days or more, the same rule as "No SMS for N days" on Expenses), or "⚠ Needs 2 fixes" in amber (the same checks as its health card); "Not available" outside the app build |
| Backup | Backup & restore | "Saved today", "Saved yesterday", "Saved 3 days ago", or "⚠ Backup due" in amber (same rule as the Expenses pill: something to save and nothing saved in 7 days); "Not saved yet" with no entries |
| Categories | Categories | "14 in use" (hidden ones left out) |

- The lines reload each time the tab opens. Until they load, or if one cannot load, each tile shows a plain description ("Pay-later shops", "Save or restore"...), so the menu always works.

The four tabs use thin outline icons with a small label below. The Given & Taken title bar has an info button that explains why those totals are kept apart.

### 4.2 Expenses tab

From top to bottom:

1. **Month selector** (see 4.11).
2. **The mint card** (`HeroCard`): the month and how many entries the list shows ("December 2026 · 24 entries", forest green; items taken at a shop are on its statement, so they are not counted here), then **Spent** (red arrow, red amount) and **Received** (green arrow, green amount) side by side with the month's totals. In the current month each has a last line "Today ₹x" or "Nothing today"; past months leave it out. Under them, **+ Expense** (forest green) and **+ Income** (white) open the form. The card is soft mint (`primarySoft`) with a thin green edge and a soft shadow, the same brightness as the rest of the screen; its small words are dark or forest green (never grey, too faint on mint) and the arrows sit on white circles.
3. **To-do pills** (`TodoPills`, only when something needs you), one row that scrolls sideways, in this order:
   - "N to review" (green), first because those payments are not counted until added. Opens Review payments.
   - "No SMS for N days" (after 3 quiet days, only when payment detection is set up and has read something before): Android may have stopped the reader. Opens Payment detection.
   - "N need a purpose", which opens History filtered to expenses with no purpose.
   - "Backup due" (no backup yet, or the last one 7 or more days ago; only when there are entries). Opens Backup & restore.
   The others are amber.
4. **All / Paid / Received chips** with a count on each, then two round buttons:
   - **Search** (shown from 6 entries, or while it has text so it can always be cleared): opens a box that matches name or purpose; tapping it again closes the box and clears it.
   - **Filters**, green with a count when any filter or the Largest sort is on.
5. **Filters** (`SideFilterSheet`, on the white-header sheet `StyledSheet`; its body shrinks when the keyboard opens for Min ₹ / Max ₹, so **Show N entries** stays in view): a side menu like shopping apps. On the left, an icon over each group (Sort, Category, Mode, Bank only when banks are saved, Amount), a green dot on each that is on, the open one on a mint pill. On the right, only that group's choices as white cards with an icon, the name and **how many entries each would show** (keeping the other filters, the tab and the search; 0 is faded); a picked card turns mint with a ✓, tap it again to clear. Amount: Any amount, Under ₹100, ₹100–500, ₹500–2,000, Over ₹2,000, then Min ₹ / Max ₹ boxes (both ends included; swapped if typed the wrong way round). The header shows how many are on and **Reset**; the bottom button says **Show N entries**, or "No entries match" at 0. Counts: `filterCounts` in `src/domain/filterCounts.js`. History and Given & Taken use the same sheet without counts (4.5, 4.6). When filters are on, a line under the chips shows the entry count with Spent and Received.
6. **The list, grouped by day**: a heading per day (Today, Yesterday, then dates) with that day's spending in red and income in green (counted like Spent and Received: money given or taken and shop payments never count), and that day's rows in one white card (`groupByDay`, `dayTotals` in `src/domain/dayGroups.js`). Sorting by Largest shows one card without day headings. Tap a row to edit, long-press to delete (the receipt question, see 4.11). Repeat purchases share a row (see 4.4). The list only draws the rows on screen, so a busy month stays smooth. Shop account entries are not listed (each shop has its own Statement, see 4.7; `withoutShops: true` on `listTransactions`).
7. **Empty and error states with a drawing** (`EmptyState` / `ErrorState`, see 4.11): a wallet for "Nothing here yet" (with **Add expense** when the month is empty), a magnifier for "No matches" (with **Clear filters** or **Clear search**), a cloud for "Could not load" (with **Try again**).
8. **"Includes ₹1,500 from shops"**, a grey line under the list when something was taken at a shop this month. Spent still counts those items, so this line explains why Spent is more than the list adds up to (`shopSpentPaise` from `getDashboardData`).
9. **View all in History**.

### 4.3 Add / Edit transaction

Two white cards on the mint screen, with Save fixed at the bottom:

```
┌──────────────────────────────────┐
│              ₹ 250               │  card 1
│  [Spent ▾] [⚡ UPI ▾] [📅 Today ▾] │
└──────────────────────────────────┘
┌──────────────────────────────────┐
│  🍔  🛒  ⛽  💡  ➕              │  card 2: category icons, or the person
│ ──────────────────────────────── │
│  What for? e.g. groceries        │
│ ──────────────────────────────── │
│  More details (2 added)       ›  │  opens its rows here
└──────────────────────────────────┘
[               Save               ]
```

1. **Amount**, large, red for money out and green for money in. A long amount uses smaller digits so it always fits.
2. **Three pills** under the amount, on one line:
   - **Type ▾** opens the **Type** sheet: rows with a colored icon and a short hint, grouped **Money out**: Spent (Bills, food, shopping), Gave (To someone), Paid back (You returned it) / **Money in**: Received (Salary, refund, gift), Took (From someone), Got back (They returned it). The form says "Received" (as on Home) where lists say "Income". Any of the six types can be saved from anywhere.
   - **Payment mode ▾** (UPI, Cash, Card, Other) and **Date ▾** (Today, Yesterday or a date; future days cannot be picked). The time is in More details.
   - **Moving an entry:** Edit any entry and change its type to move it between Expenses and Given & Taken, either way (an expense becomes Gave, money taken becomes income...). Money given or taken is saved under the hidden "Loans" category, so moving it to an expense clears the category (you choose one) and to income picks Income; an expense category is kept while you switch back and forth. Moving is refused when it would leave money back larger than what was open (`checkPeopleChange`), for example money given that was already paid back. Rule: `categoryAfterTypeChange` in `src/domain/transactionForm.js`. Shop entries keep their type.
   - Where the form was opened only sets the starting type: Expenses starts on Spent (Home's "Received +" on Received), Given & Taken on Gave or Took. Editing starts on the entry's own type.
   - **A bank payment** (Review details): the Type sheet offers only its own side, because the bank message already says paid or received.
   - **Fixed type, plain text pill:** money back opened from a person's page ("Got back" or "Paid back"; the person is fixed too), a shop payment ("Payment to Raju Tea") and something taken at a shop ("Pay later at Raju Tea"; a long shop name uses two lines). A shop entry has no **Paid to** row (it always carries the shop's name, so it stays on the shop's Statement), and an item taken has no payment mode pill (it is not paid yet, so it stays "Other"). The database keeps both even if asked to change them (`updateTransaction`).
   - For money given, taken or back a short note shows under the card, for example "Not spending. Adds to Money to receive."
   The screen title follows the type ("Add Expense", "Add Income", "Gave Money", "Took Money", "Got Money Back", "Paid Money Back", "Shop Payment"). Words, titles and notes: `src/components/form/formChoices.js` (`typePickerFor`, `typeGroupsFor`, `typeLabel`, `titleFor`, `typeNote`); the six kinds in `ACTIVITIES` (`src/domain/transactionForm.js`). Pills: `TopPills.js`, sheet rows: `TypeRow.js`.
3. **Card 2, top:** the **category icons** to scroll and tap, with **+ New** (for Spent and Received), or the **person** for money given, taken or back:
   - **Gave / Took:** "Person's name" with a red \*, past names as chips, and "Same person as Rahul Kumar?" when a similar name exists.
   - **Got back / Paid back:** a person field (label "From" or "To"): the chosen person with round initials and ▾; tapping it opens a sheet ("Who paid you back?" / "Who did you pay back?") listing only the people with money open on that side, with what is left ("₹1,500.00 left to receive"). No typing, so the name always matches. Under the field: "₹1,500.00 left to receive", or "No one has money to return to you right now." (the field is then disabled), or a hint when the name is not one of them (for example from a bank message). When editing, the entry's own amount counts as open again. Saving more than is left is still refused by `checkReturnAmount`. Code: `src/components/form/PersonPicker.js`; rule `openPeopleFor` in `src/domain/people.js`. From a person's page the person stays fixed; a long name wraps.
4. **What for?** ("e.g. groceries", "e.g. salary", or optional for people), with past purposes as chips; picking one can fill an empty category.
5. **More details (N added) ›**, the last row of card 2 (a small green badge counts what is filled). Tap to open its rows inside the same card; each has a green icon in a soft mint circle: **Paid to / Received from** (Spent and Received only; "Shop or person", past names as chips), **Bank** (Not set, your accounts, + New), **Time**, **UPI ref no.**, **Note**. It opens by itself when the name has an error. **Source** (where a detected payment came from, for example "SMS · Kotak Mahindra Bank") is not shown on the form: it is still filled in and saved as before. Code: `src/components/form/MoreDetails.js`.
6. **Delete entry** (Edit only).
7. A **Save bar** fixed at the bottom. It rides on top of the keyboard.

Validation (`src/domain/validation.js`):

| Rule | Detail |
| --- | --- |
| Amount | More than ₹0, at most 2 decimals, at most ₹1,00,00,000 |
| Category | Required (set automatically for given or taken) |
| Date and time | Not in the future (one minute of tolerance) |
| Type | Must match the direction (paid or received) |
| Name | Required for money given or taken. Saved with one space between words, so "Rahul  Kumar" and "Rahul Kumar" are one person |
| Money received back or returned | Cannot be more than the remaining amount, and also not more than was open on its day, in time order (`checkReturnAmount`, `mostReturnableOn`). Example: ₹1,000 given on 20 Dec, so nothing can come back on 10 Dec: "Amit had no money to return to you on that day. Pick a later day." When a later money back still needs part of it: "Only ₹400.00 was remaining on that day. Enter ₹400.00 or less, or pick a later day." The all-time message ("Remaining amount is ...") comes first |
| Editing or deleting money given or taken | Cannot leave money received back or returned larger than what there was to receive or return at that time (`checkPeopleChange`). Example: ₹1,000 given and all paid back cannot be lowered to ₹500, deleted or turned into money taken. A person who was already inconsistent before (for example from an entry dated in the past) can still be edited, as long as the change does not make it worse (`returnExcessPaise`: how much money back was more than was open at its time, added up) |
| Editing or deleting something taken at a shop | Cannot leave more paid than taken at that shop on any day, in time order, so a tea cannot move to a day after the payment that covered it (`checkShopChange`). An account that was already wrong can still be changed, as long as the change does not make it worse (`paidAheadPaise`) |

A fast double tap on Save cannot save twice (a ref guards it). If saving fails, the error shows and everything typed stays.

**Leaving with changes.** Back (the button, the gesture or the header arrow) on a form that differs from how it opened asks **"Discard changes?"** ("What you entered will not be saved.", **Keep editing** / red **Discard**, the popup with the bin). Nothing changed, or changed and put back, leaves without asking; Save and Delete entry never ask. Code: `usePreventRemove` from expo-router in `TransactionForm.js`, `hasFormChanges` in `src/domain/transactionForm.js`; `useDeleteTransaction` resolves to true once deleted.

**Double-entry check on Save.** When you add something by hand (not from a bank payment), the app looks for a waiting bank payment with the same amount and direction within 24 hours. If one is found (the closest in time), the phone asks "Is this the same payment?": "A bank payment of ₹500.00 to RAJU TEA was detected today at 3:05 PM. Yes: it is saved once (the bank payment leaves Review). No: both are kept." **Yes, same** saves your entry and marks the bank payment added with it (empty UPI reference and bank account are filled from it, the name is remembered). **No, keep both** saves it and that bank payment never asks again. Closing the question saves nothing. The payment method is not compared, so a cash entry can also be asked about. Code: `src/domain/doubleEntry.js`, `src/db/detected.js`.

### 4.4 Repeat purchases

Display only. Every purchase stays its own transaction, so totals, UPI matching, edit and delete are unchanged.

- Entries with the **same name** (shop or purpose, ignoring capitals and extra spaces), **category**, **direction** and **day** share one row: "Chocolate (3), −₹90.00, 9:10 AM to 6:40 PM".
- Tap the row to open it and see each purchase (time, how paid, amount). Tap one to edit, long-press to delete.
- Entries with no name never group. A single entry is a normal row. A payment to a shop account never joins the purchases it pays for, and a group of payments says so ("Payment to XYZ Tea (2)"), with the same title rule as a single row (`entryTitle`).
- Used on the Expenses tab and in History. Sorting by Largest orders groups by their day total.

### 4.5 History

Opened from Expenses ("View all") and More. Lists expenses and income. **Shop account entries are not here** (items taken and payments): each shop keeps its own history on its Statement page (More > Shop accounts, see 4.7), where a wrong one is edited or deleted. Money given or taken is not here either. Both show only in the day view below. Items taken at shops are loaded for the card but not listed (the list leaves out rows with a `shopEntry`; the day view uses `withShopPayments: true` and lists every kind), so Spent here matches the Expenses tile and Reports.

Looks like this (new design 2026-12-28, tried on a practice screen as "Mix 2" and approved): a search box with a round Filters button on one line, the month arrows, the mint card, the **All / Paid / Received** tabs, then one white card per day. The day's title and totals ("TODAY −₹450.00 +₹1,000.00", `DayHeader`) stay on top while scrolling.

- Search by name or purpose (plain substring match, so `%` and `_` are not wildcards). The list is read again once typing pauses (0.3 seconds, `useSettledValue`), not on every letter; the same goes for the Min / Max ₹ boxes in Filters.
- Month selector, or **All months** from the Filters sheet (an **All months ✕** chip then takes the place of the month arrows; tap it to go back to the month). The screen reader says "All months. Tap to go back to the month" for it, not "multiplication sign". Today's date is read again when the app comes back after midnight (`useToday`), so "Today" and "Yesterday" never stay a day behind (also on Expenses and Review).
- The mint card (`HeroCard`, no buttons): "December 2026 · 24 entries", then **Spent** and **Received** for the whole view (month, search and Filters). Money given and taken and shop payments are not counted in it, as on the Reports calendar. Items taken at shops are counted (as on Expenses and Reports) even though they are not listed, so a grey line under the card says how much: "Includes ₹1,500 from shops" (not shown on a day view, which lists them). The entry count in the title counts the listed rows only.
- **All / Paid / Received** tabs (`SegmentedControl`). They only narrow the list under the card, so they filter on the phone; the card stays the same. Paid and Received never list money given or taken, nor shop payments. When a tab is empty but the view has entries, it says **Nothing under Received** with a **Show all** button (back to All; filters and the day view stay).
- **Filters** (the round button next to search, with a green badge counting what is on in the sheet): the side menu sheet, as on Expenses (4.2): Sort (Newest first, Oldest first), Show (Missing purpose, All months; both can be on), Category, Mode, Bank (only with banks saved), Amount (the same ranges and Min / Max boxes; done in the database query, `minPaise` / `maxPaise` on `listTransactions`). The choices have no counts, because History filters in the database. The button says **Show N entries**, or "No entries match" at 0.
- Links from other screens open it already filtered: "need a purpose" (from Expenses) and a category (from Reports).
- **Day view** (from **See all in History ›** under a tapped day on the Reports calendar): a selected chip **Showing Mon, 3 Nov** in place of the month arrows lists every entry of that day by the phone's calendar, including money given, taken, received back and returned and shop payments (here **All** means every kind; Paid and Received still narrow it). Those rows read like "Gave money to Amit" with the type ("Gave money") under the name, and are never grouped as repeats. The mint card is titled with the day ("Mon, 3 Nov · 5 entries"), and its Spent and Received still count expenses and income only; so do the day's header totals (money given or taken and shop payments are listed but not counted). Tap the chip (or pick another month, All months, or Clear filters) to go back to the normal month view.
- The list only draws what is on screen, which matters with All months.

### 4.6 Given & Taken

Money you gave to people and money you took from people. None of it is spending or income.

**The tab**
- **The mint card** (`HeroCard`, as on Expenses): "8 people · 5 open" (or "all settled", or "Nobody yet"), **To receive** (green arrow) and **To return** (red arrow) side by side, each with "Given today ₹x" / "Taken today ₹x" or "Nothing today", then **+ Gave money** (filled) and **+ Took money** (outline), which open the form.
- **Given N / Taken N chips**, then two round buttons: **Search** (shown from 6 people, or while it has text; matches any part of the name) and **Filters**, green with a count while any is on.
- **People with money open**, one white card. Each row shows only what you need at a glance (the person page has every detail): the initials (green for money to receive, red for money to return), the name, "Open 4 days" ("Open since today" on the first day), the amount left with its label (**To receive** in green or **To return** in red) and a small round **↩** button that records money back (received back or returned) with the name and the amount left filled in. Tap the row to open the person page. Code: `OpenPersonRow` in `components/rows/PersonRows.js`.
- **Settled** people in their own short card at the end: initials in grey, the name and "✓ Settled in 12 days" ("Settled the same day", or "Fully settled" with no dates). Code: `SettledPersonRow`.
- No swipe and no tip line.
- **Filters**: the side menu sheet, as on Expenses (4.2), without counts: Show (All, Pending, Settled), Sort (Latest, Largest, Oldest pending) and Amount (same ranges and boxes; matches the amount left on each person's row, so settled people drop out while it is on). The button says **Show N people**, or "No one matches" at 0.

**The person page** (opened by tapping a person). Code: `src/app/person/[name].js`, `PersonHero`, `PersonActions` and `PersonTimeline` in `components/sections/`.
- **Mint card** (`PersonHero`, the same look as the tabs' card: white circles behind the initials, the arrow and ✎, a red or green amount, a white bar with a forest green fill): initials, the name, "⏱ Pending · since 31st Oct 2026" (or "✓ Settled on 2nd Nov 2026") and a round ✎ to **rename or combine** (typing the name of someone already in the list merges the two; it changes money given and taken entries only). Combining is refused when, together, a money received back or returned would be more than was open at its time (and was not already so apart), with the same message as a refused edit (`renamePerson`). Then **To receive** or **To return** with its arrow and the amount still open, big ("All settled" for a settled person). A bar with how much came back ("3% back", or "25% paid back" for money taken; never 100% before all of it is back). Three labeled numbers: **Gave | Got back** (or **Took | Paid back**) and **Open for** (or **Settled in**). When money went both ways, one short line: "Also took ₹3,000 · paid back ₹1,000". The card shows the open amount's side, or for a settled person the bigger one (`personFigures` and `backShare` in `domain/people.js`).
- **Buttons** (`PersonActions`): one big green **↩ Got back ₹57,000** (or **Paid back**) that opens the form with the name and the amount still open filled in, then small white pills: **Remind** (shares a friendly message, only for money to receive), **Gave more**, **Took more** (**Gave money** / **Took money** once settled, with no big button).
- **Rename or combine** opens a small card under the buttons: the name box, "Renames all N entries. Use an existing name to combine.", Cancel and Save.
- **History** (`PersonTimeline`): "History · 3 entries", every entry oldest first, like a passbook. A round badge on one unbroken line (an arrow out on soft red for money out, an arrow in on soft green for money in). Next to it: the type in bold ("Gave") with the signed amount on the right; under them the date and time on the left and what was left on the right, under the amount ("₹59,000.00 left", or a green "✓ Settled"). Then short labeled rows for the details that were filled in: **Purpose**, **Payment** ("UPI · HDFC Savings", from `paymentText`), **Ref no.**, **Note**, each in full. Tap to edit, long-press to delete. The words come from `short` in `LOAN_TYPES` (Gave, Got back, Took, Paid back).

**People matching:** by name, ignoring capitals and spaces at the ends (`lower(trim(merchant))`).

### 4.7 Shop accounts

For a shop where you take now and pay later, like the diary kept with a tea shop. Created for one shop at first (a tea shop), but any number can be added.

**The rule (the diary rule)**

```
Oct: carried over ₹0     + taken ₹3,000 - paid ₹2,000 = ₹1,000 due
Nov: carried over ₹1,000 + taken ₹1,500 - paid ₹0     = ₹2,500 due
```

- Each item taken **counts as spending on the day you take it**, in the shop's category.
- **Paying the shop only lowers what is due.** It is never counted as spending again, so nothing is counted twice.
- What is left at the end of a month carries to the next. A month with nothing still carries it.
- **Already due** (what your diary says when you start) is carried into the first month and is not spending.
- You cannot pay more than what is due, on the payment's day or any day after (you pay after taking, never in advance): a payment dated before the tea it pays for says "Nothing can be paid at XYZ Tea on that day. Pick a later day." (`mostPayableOn`). You cannot delete, lower or move to a later day something taken if that would leave more paid than taken on any day (checked in time order). Change or delete the payment first. An account that was already wrong (old data) is never locked: a change that does not make it worse is allowed (`paidAheadPaise`).
- A payment made from the Pay sheet for an earlier day is saved at the end of that day (11:59 PM), so every item taken that day counts before it (`shopPaymentTime`). Paying at 9 AM "for yesterday" still covers yesterday's 5 PM tea. Today keeps the moment you pay; items taken keep the clock time.

**Shop accounts list** (the "Quick add" design, 2026-12-28, tried on a practice screen and approved): a mint card on top with how many shops ("3 shop accounts"), the total still due in red ("due in total. Take now, pay later.") or "Nothing due", and **+ New shop account** (`ShopTotalCard`). Then one white card per shop (`ShopQuickCard`): its icon, name and what is due, with **+ ₹40** and **Pay** right on the list (the same sheets as on its Statement page; Pay is off while nothing is due). Tap the name line to open its Statement. With no shops yet the card says "No shop accounts yet".

**Set up:** More > Shop accounts > **+ New shop account** (the button hides while the form is open under the card): name, category, usual amount, already due.

**Kept apart from everyday entries:** shops are opened from More > Shop accounts only. Their entries are not on the Expenses tab or in History; each shop's Statement page is its own history. Items taken still count in Spent and Reports, and a grey line "Includes ₹1,500 from shops" says so on the Expenses tab (under its list) and in History (under its card).

**Statement page:** a mint card on top (`ShopAccountHeader`): the shop's icon and name with a round **✎**, the amount due (big) with a breakdown ("₹1,000 from Oct + ₹1,500 in Nov", or "₹1,000 already due + ₹40 in Dec" in the first month), **+ ₹40** (opens a sheet with the last amount filled in and a **Date** pill: Today, or pick an earlier day) and **Pay** (UPI or Cash, with the same Date pill). **✎** opens a card under it to change the shop name (also written on its entries and remembered names), the usual amount and the amount already due (not below what was paid ahead of the items taken on any day; raising it is always fine); an account with no entries can be removed there. Below, every month open, newest first, like a passbook (`ShopMonthSection`): the month's name and what was due at its end, then a white card with three small figures (From Oct, or **Already due** in the shop's first month, which is what your diary said when you started; Taken · N times; Paid) and the entries by day. Tap to edit, long-press to delete. Months that did not change are not drawn again, so a shop with years of entries stays quick. The screen reader reads each month as shown ("November 2026, ₹2,500.00 due").

**Paid ahead:** only old data can have more paid than taken. It then shows as "₹500.00 paid ahead" in green (the list, the Statement card and the month), never "Nothing due" (`dueText`).

**Paying from a bank SMS:** on the Review card, money paid shows a **Shop** choice (when at least one shop account exists). The bank name is remembered for next time (see 4.9). A payment edited later is titled "Edit Shop Payment" and cannot be turned into something else.

**Where shop entries show up**

| Entry | Spending | Expenses list and History | Statement |
| --- | --- | --- | --- |
| Item taken (purchase) | Yes, on its day | No (only a Reports day view, as "Pay later") | Yes |
| Payment to the shop | No | No (only a Reports day view, "Payment to ...") | Yes |
| Already due | No | No | Carried over |

Items taken need no purpose, so they never appear under "Need a purpose". Both sheets (**+ ₹40** / Add and **Pay**) have an optional **Purpose** box ("For example: tea, biscuits", "For example: October bill"); it is saved on the entry, and the category stays the shop's.

### 4.8 Reports

**Month**, **Days** and **Year** are forest green chips at the top (like All / Paid / Received on Expenses), then the month arrows (or the year arrows in Year). Code: `src/app/(tabs)/reports.js` and the cards in `src/components/sections/`.

**Month**
- **The mint card** (`MonthStoryCard`), read in one go: "December 2026 · 24 expenses", **You spent** and the amount (big, red), the change from last month ("▲ ₹2,000.00 more than November" in red, "▼ ... less" in forest green, "Same as November", or "Nothing spent in November to compare"), one bar split by category (the five biggest in the chart palette, the rest grey, white gaps between) with the top three named ("● Food & Dining 34%"), then **Received** and **Saved** side by side (**Overspent** in red when more was spent than received; small green amounts use forest green, which stays readable on mint).
- **Where it went** (`CategoryBars`): each category's icon in a circle tinted with its color, the name and amount, a bar of its share with "34% · 6 expenses", and ›; tap one to see its entries in History for that month. The five biggest show first, and **Show all 9 categories** opens the rest right there (**Show fewer** closes them). With no expenses in the month, an empty state explains how to add one.
- **Given & Taken:** one card with Money to receive and Money to return, each with a soft round arrow (green in, red out), and a "View all ›" link (shown only when there are people). All time, never part of spending or income.
- The chart colors were checked for color-blind safety, and the top three are also named with their percentage.
- The percentages are whole numbers that add up to exactly 100% (`wholePercents`, largest remainder, in `src/utils/money.js`); a category under 1% shows "<1%" (`shareTexts`).

**Days**
- Pick **Spent**, **Received**, **Given** or **Taken**. Spent and Received follow the money rules (section 5); Given and Taken count new money given or taken only, not money received back or returned. Day totals: `getDailyTotals` in `src/db/reports.js`.
- **The mint card** (`DayTotalCard`): "Spent in December · 24 expenses", the amount, then three quick facts side by side: **Per day** ("₹520", "over 24 days"), **Biggest day** ("₹3,200", "Sat, 12 Dec") and **No-spend** ("8 days", "of 24"; "No money in", "None given" or "None taken" for the other chips). Only days up to today count, so this month's average is not pulled down by days still ahead; averages are to the rupee. The facts hide when the month has none of that kind.
- **The heat calendar** (`HeatCalendar`, weeks start on Sunday): each day with money shows a short amount (₹950, ₹1.2k, ₹1.5L), bigger days a deeper shade of the chip's color (red spent, green received, blue-grey given and taken). Numbers and amounts are dark on every shade (4.65:1 or more, even on the biggest day); only today's number is white, in a forest green circle. Days still ahead are faded and cannot be tapped, the tapped day is outlined in forest green (tap it again to close). Under it, "Tap a day to see its entries" and a **Less ▢▢▣■ More** scale. Changing the month clears the tapped day.
- **The tapped day** (`DayEntriesCard`): the date and how many entries, that day's totals ("Spent ₹3,200 · Received ₹500"), up to five of its entries as on History (tap one to edit it), and **See all 8 in History ›** when there are more, which opens History for that day with every kind of entry (section 4.5).
- **By weekday** (`WeekdayPattern`): "You spend most on Saturdays" (receive, give or take for the other chips) and "About ₹1,200 on an average Saturday", then seven bars, Sun to Sat, for each weekday's average so far; the top day solid, the rest lighter.
- **Week by week** (`WeekByWeek`): one line per week (1 to 7, 8 to 14, 15 to 21, 22 to the end of the month) with a bar and the total; the biggest week solid, weeks still ahead say "Not yet".
- By weekday and Week by week hide when the month has none of that kind. The numbers come from `quickFacts`, `weekdayAverages` and `weekTotals` in `src/domain/dayStats.js`.

**Year**
- A year switcher ("2026" with the same round arrows as the month selector; not past the current year, back without limit; it opens on the year of the month you were viewing).
- **The mint card** (`YearReport`): "Spent in 2026", the year's spending (red), 12 red bars (one per month, sized against the biggest month; a month with nothing is a thin green line) and the month initials in forest green.
- Then a white card with one line per month, newest first (the current year stops at the current month): spent (red), "Received ₹x · Given ₹y · Taken ₹z" (grey) and "Most on <category>" (left out with no spending). A month with nothing says "Nothing". Tap a bar or a month line to open it in **Month**. Totals follow the Days rules. Code: `getYearTotals` in `src/db/reports.js`, `src/components/sections/YearReport.js`.

### 4.9 Review payments, remembered names, bank accounts

**Review payments** (More tab, the mint Review card with the waiting count)
- Payments found in bank SMS and UPI app notifications, as **cards you add right there** (`src/components/sections/WaitingPaymentCard.js`), newest first, grouped by day ("TODAY", "YESTERDAY", "25 OCT", each with that day's money out in red and in in green, `DayHeader`). See section 8 for how they are found. It replaced the tick list (design 8) on 2026-12-01; the new style came on 2026-12-26.
- **The mint card on top** (`HeroCard`): "5 payments to review · 2 need a look", **Paid** and **Received** with their totals and how many payments each ("None" when 0), and **+ Add 3 ready** (**Add all 5** when every one is ready; no button when none is; greyed out while an add runs). A second tap on any Add while one is being checked or saved does nothing.
- **Each card:** the icon on the left is the category (a small ▾; tap it for a grid of category icons), the name, "Food & Dining · 3:05 PM", the signed amount and **ⓘ**. A row of small equal pills says what it was (`EqualPills`, the picked one forest green): **Spent · Gave · Paid back**, plus **Shop** when shop accounts exist (money paid), or **Income · Took · Got back** (money received). Gave / Took / Paid back / Got back show a person icon and a ✎ to type the name (the box shows by itself while the name is empty and stays open while you type; for Paid back / Got back the same person field as the form, with its sheet and what is left); Shop shows the shop with a ✎ to pick another. A note in an amber box with ⚠ when needed: "You may have added this already: ... Tap ⓘ to link it.", "May be a repeat of a payment already in your list." or, for a move between your own accounts, "Looks like money moved to your SBI ••5678. If so, tap Ignore." (or "from your ..."; the full card shows the same note, and Add asks "Add this anyway?" first). Then **Ignore** and **✓ Add** on one row; problems (no category, no name, more than is left or due) show on the card.
- What a card starts with: your pick, then the money-back suggestion, then the remembered shop, then the remembered given or taken, then Spent / Income (`typeOf`). Every change you make on a card is kept in the screen's picks, so the full card and Add all use the same choices. The card sends only your changes (not what it starts with), so a reload, such as after "+ New category" on the full card, never brings back an older pick. **Edit details** opens the form with the category picked on the card or the full card.
- **Add all N** (on the mint card, "Add N ready" when some need a look): adds every card that needs no check (no possible repeat, not maybe added already, not a move between your own accounts, not money back, not a shop payment, has a category, a name for money given or taken) with what its card shows, without a question; Undo covers it. Rule: `canAddInBatch`. The others are added one by one.
- **ⓘ** opens the full card in a bottom sheet "Review payment" (it scrolls when tall and stays above the keyboard for "+ New category"). Closing it updates the card. Code: `src/components/sections/DetectedPaymentCard.js`.
- The full card: the payment as the torn mint receipt of "Delete this entry?" (`EntryTicket`: the category icon, the signed amount, "Paid to Amazon", then the date and "UPI · bank" as chips; it follows what is picked), "Found in Notification" (and "Ref ..." when there is a UPI reference) under it, and "Bank shows "RAHUL KUMAR S" · filled from last time" when the name came from last time. **What was it?** as the same equal pills. **Category** as a dropdown (`CategoryDropdown`, hidden for given, taken and shop): a field "(icon) Shopping ▾" that opens every category under it with its full name, the picked one mint with ✓ and **+ New category** last; picking one closes it, and it starts open when no category is picked. The list order is `orderCategories` (`src/domain/categoryOrder.js`): the category picked when the card opened, then the recently used, then A to Z, with Income last for money paid and right after the picked one for money received. Then the main button (**Add expense**, **Add income**, the money given or taken label, or **Add as shop payment**), **Ignore** and **Edit details** side by side (no Edit details for a shop payment), and **Bank message** to unfold the original text.
- **"You may have added this already"**: a waiting payment with the same amount and direction as an entry you typed by hand (not linked to any bank payment; parts of an old split payment and items taken at a shop are skipped, since no bank payment is made for those) within 24 hours, and different UPI references never match. The card shows "You may have added this already: ₹500.00, Raju Tea, 2:58 PM" (the date too when another day) with **Not the same** and **Same**. Same links the bank payment to your entry without a new one (it fills an empty UPI reference or bank account; Undo puts the payment back and clears only what it filled). Not the same hides the note for good (`match_dismissed`). Add on such a card asks "Add this anyway?" first; Add all leaves it out. A card never shows two warnings.
- **Possible duplicates** show a warning in an amber box with the payment they look like; **Ignore duplicate** is the main action and **Add anyway** asks first.
- Add, Ignore and Add all show an **Undo** bar for a few seconds; Undo after Add all brings back all of them. Undo keeps an entry you changed after adding it, and says so. If Add all stops partway because of an error, Undo is still offered for the payments already added.
- A payment you added and later **delete** (from a list or its edit screen) comes back here to be reviewed again, instead of staying marked as added.
- **Edit details** for a payment that was added or ignored meanwhile shows "Already handled" with **Go back** (trying again would fail the same way).
- Category suggestions never use the hidden **Loans** category, whether they come from a past entry, remembered names or the form's name and purpose chips.
- Typing on one card redraws only that card and the mint card on top: the cards are memoized (`sameCard` in `WaitingPaymentCard.js`) and get the same functions on every render (`useStableCallback`).
- **TalkBack** names the payment on each card's buttons: "Add, ₹250.00 paid to Raju Tea", "Ignore, ...", "Details, ..." (with no name: "₹500.00 received at 3:05 PM"; `spokenPayment` in `reviewChoices.js`). Nothing on screen changes.
- If the name matches a person with money still open, the card suggests Money received back or Money returned (only when the amount fits the remaining amount) and says why.

**Remembered names** (table `name_memory`)
- When you add a detected payment, the app remembers, for the bank's spelling of the name ("RAHUL KUMAR S"): your spelling ("Rahul"), the category (expenses and income), and the type (I gave, I took, or the shop account).
- The next payment with that name arrives filled in, with a line "Bank shows "RAHUL KUMAR S" · filled from last time".
- Order of choice on a card: your pick, then the money-back suggestion, then the remembered shop, then the remembered given or taken, then expense or income. Possible duplicates ignore the remembered type.
- Editing the saved entry later updates what is remembered, and renaming a person updates it too (in the same step as their entries; an expense or shop remembered with the same spelling keeps its name).
- **Undo** of Add or Same puts the remembered name back as it was, or forgets it when it was new (kept in `detected_payments.memory_before`). A name remembered again since is left alone, and Undo after Add all goes newest first.

**Bank accounts:** created automatically from the bank name and last 4 digits in messages (named like "Kotak ••1234" at first, or "Kotak ••1234 (2)" when an account you added already has that name). The screen (More > Bank accounts) uses the "Tiles" design (2026-12-28, tried on a practice screen and approved): a mint card with how many accounts ("3 bank accounts", or "No bank accounts yet"), "Found in bank SMS (last 4 digits only), or add one." and **+ Add account** (`BankTotalCard`); then the accounts as white tiles, two a row (bank icon, name, "••1234" or "Added by you"), with a dashed **Add account** tile last (`BankTiles`). Both add buttons open a box under the card to type the name, and hide while it is open. Tap a tile to rename it in a sheet that slides up (`RenameAccountSheet`: the bank and digits, the name box and Save, which is off until the name changes); the name cannot be one another account has, ignoring capitals, and on a problem the sheet stays open.

### 4.10 Backup and restore

More > Backup & restore. The "Tiles" design (2026-12-28, tried on a practice screen and approved), from top to bottom:

1. **Mint card** (`BackupStatusCard`): "Your data is backed up" (green tick), "Backup due" or "No backup yet" (amber, the same 7 day rule as the Expenses reminder, `backupStatus`), then "Last backup: 28th Dec, 10:42 AM" (or "No backup saved yet.") and "1,234 entries on this phone". With nothing to back up yet it says "No backup yet" without the amber warning.
2. Two tiles (the white tiles from More): **Save backup** ("Share one file", "Saving..." while it runs) and **Restore** ("From a file"). Each waits (greyed out) while the other one, or an automatic backup change, is running. Under them: "Save makes one file with everything: keep it off the phone (Google Drive, WhatsApp or email). Restore replaces everything on this phone with what is in the file."
3. **Restored the wrong file?** (a soft amber card, only after a restore): how many entries the kept copy has, and **Undo last restore**.
4. The **Automatic backup** card (below).
5. "The file has no password. Keep it somewhere private."

- **Save backup** writes one JSON file and opens the share sheet (Google Drive, WhatsApp to yourself, email). Android does not tell the app whether the file was saved or the sheet was just closed, so when it closes the app asks **"Did you save the backup?"** with **Not yet** / **Yes, saved** (the owner's pick, 2026-12-28). Only Yes counts as a backup ("Backup ready: N entries"), which the card, the More tile and the Expenses reminder go by. A fast double tap opens one share sheet only. Keep the file off the phone. The file holds all your data, so the app deletes its own copy an hour later (when the app opens or the next file is saved), which gives the app you shared it to time to read it.
- **Restore** reads a file, checks it, then asks before replacing everything on the phone. It shows how many entries the file has and how many the phone has now. Restoring is all or nothing, and it also clears payments waiting for review. The copy the file picker makes in the app's cache is deleted once read.
- **Undo last restore:** before a restore changes anything, a copy of what is on the phone, with the payments waiting for review, is **written** to the app's own storage (`before-restore-next.json`, `prepareSafetyCopy`). If it cannot be written (a full phone), the restore does not start: "Could not restore / A copy for Undo could not be saved first. Free up some space on the phone and try again. Nothing was changed." Once the restore worked, that copy becomes the one Undo uses (`before-restore.json`, only the latest is kept, `keepSafetyCopy`); a restore that fails drops it and keeps the older one. The screen then shows the "Restored the wrong file?" card with **Undo last restore**, which brings everything back, waiting payments too, and uses the copy up. If the copy cannot be moved into place, both go, so Undo never brings back the wrong data. Restore and Undo ask once even after a fast double tap.
- Included: categories, bank accounts, shop accounts, all transactions, remembered names and settings. The tables of removed features (templates, budgets, repeating entries and their months) are still in the database and still written and read, so older backup files restore as before. Not included: the captured bank messages (they hold raw SMS text; what you added from them is in your transactions). Only the safety copy for Undo, which never leaves the phone, has them.
- A row in the file that points at something the file does not have (older versions could leave such rows) is fixed the way the app would have: the link is emptied, the row is removed, or an entry moves to Uncategorized. A shop payment or item whose shop is missing becomes a normal entry again, so it shows on Expenses and in History.
- Amounts and times in the file must be whole numbers (every `_paise` and `_at` column), or the file is refused as damaged ("abc" or 12.345 is never restored). Save backup reads every table in one transaction, so the file is one moment in time.
- The Undo card reads only how many entries the copy has, once per app session; the full copy is read only when you tap Undo.
- A backup from an older database version restores with defaults for new columns, and the built-in categories it lacks (Income, Uncategorized, Loans) are added, so money given or taken can still be saved. Names in a backup from before version 7 with two spaces inside ("Rahul  Kumar") are tidied as that upgrade did, so one person does not show as two. A backup from a newer version is refused, and so is a file with no categories (it is treated as damaged).
- The file is **not encrypted or password protected**. The screen says so.
- Format: `{ app: 'upi-expense-tracker', format: 1, schemaVersion, createdAt, tables: {...} }`. Code: `src/db/backup.js`, `src/services/backupFile.js`.
- Settings that belong to this phone only (the automatic backup switch and folder, keys starting with exactly `device_`, see `src/db/phoneSettings.js`) are never written into a backup file, and a restore leaves them as they are.

**Automatic backup** (a card on the same screen; off until you switch it on)
- **Back up every day:** the first time you switch it on, Android's folder picker opens. Pick a folder once, ideally one that a sync app keeps in sync, so a copy also lives off the phone (the card says "Pick a folder that a sync app keeps in sync"; it named Google Drive until 2026-12-29, which was not checked). Android remembers the permission. Today's file is saved straight away, so you can see the folder works.
- **When it runs:** around midnight, through Android's background work (`expo-background-task`, asked for about once a day). **Android decides the exact time**: usually at night while the phone is idle or charging, and a phone maker's battery saver can skip it. If a day was missed, the backup runs the next time you open the app or come back to it (it can stay open in the background for days; one check runs at a time). So at most one day can be missed, never more.
- **Files:** one per day, `expense-auto-backup-YYYY-MM-DD.json` (a second run the same day replaces it). Everything is read before the folder is touched, and a file that could not be written fully is removed, so a failed run never leaves an empty file in place of a good one. The newest **7** are kept; older automatic files are removed. Other files in the folder, including backups you saved by hand, are never touched.
- The card shows the folder, the last automatic backup time, and the reason if the last try failed (for example the folder was deleted). **Change folder** picks another one.
- A successful automatic backup also counts as "last backup", so the Expenses reminder stays quiet.
- Code: `src/services/autoBackup.js` (writing and cleaning up), `src/services/autoBackupTask.js` (the nightly task, defined from the entry file `index.js` so Android can run it without opening a screen), `src/domain/autoBackupSchedule.js` (the rules), `src/db/phoneSettings.js`.

### 4.11 Small interface behavior

- **Month selector:** a calendar-style tile with the month and year, round arrows, and a month name you can tap to open a **month grid** (year arrows, 12 months, "Go to this month"). It always opens on the year being shown. You cannot go past the current month.
- **Keyboard:** Android draws apps edge to edge, so the screen no longer shrinks when the keyboard opens. `react-native-keyboard-controller` keeps the box you type in above the keyboard on the form, the person page, Bank accounts, Review payments and Shop accounts. The form's Save bar rides on top of the keyboard.
- **Rows:** tap edits, long-press deletes (always with confirmation). Swiping was removed from every list on 2026-12-23 (Given & Taken records money back with a round ↩ button instead). `react-native-gesture-handler` is still installed and the root layout still wraps the app with it, though no screen uses it now. Deleting works the same from every list and from the edit screen (`useDeleteTransaction`):
  - a payment that came from a bank SMS goes back to Review payments;
  - an entry left from an old split payment is deleted alone, like any other entry;
  - money given or taken is refused, with the reason, when deleting it would leave money received back or returned larger than what there was at that time;
  - something taken at a shop is refused when deleting it would leave more paid than taken.
- **Look shared by every screen (soft mint look, 2026-12-22):** a pale mint background (`colors.background` `#EEF3EE`) with white cards, radius 20 (`radius.card`), no border and a very soft shadow (`shadow.card`, a `boxShadow` style: Android 9 and newer, older phones show the card flat). The shadow is on `Card.js` and every hand-built card; the Expenses and History lists, built row by row, stay flat. Headers are flat on the mint background with no line under them. The tab bar is a floating white pill (`tabBarBackground` with `shadow.raised`) that keeps its place below the screen, so no list hides behind it; the selected tab shows a white icon on a forest green pill, and the labels stay. Section labels small, bold, grey, sentence case; buttons are pills 46px tall (`Button.js`: forest green `#1E6B3A` main button, a white pill with a soft shadow for secondary); chips are white pills, forest green when selected (near-black until 2026-12-24); the top cards on Expenses, Given & Taken and the person page are soft mint (`primarySoft`) with a thin green edge; in-screen tabs (`SegmentedControl`) are a white pill on a pale green track; small icon circles are mint; pop-up backdrops a dim green (`colors.backdrop`). Text boxes and boxes that look like one (the person picker) share `radius.field` (14). The Undo bar is a dark green rounded bar (`colors.dark`); the Save bar on Add / Edit blends into the mint screen with no line on top; the month picker pop-up uses the card radius. Forest green only for the main action and selections; amounts red for paid, green for received (spending bars and the day calendar follow the kind's color, not the main color); chevrons › at `fontSize.lg` on rows you can tap; tap targets at least about 36 to 40px. Short wording: "entries" instead of "transactions" on screen; "Undo" in the Undo bar.
- **Design system (2026-12-22):** every screen takes its look from tokens in `src/constants/theme.js`; screens add layout only (alignment, margins, widths).
  - **Grey for small text** (`colors.textMuted` `#5E6D63`, darkened from `#6B7A70` on 2026-12-26): 4.86:1 on the mint background, 4.65:1 on the pale green chips, 5.46:1 on white (4.5:1 is the minimum for small text; a test keeps it there).
  - **Text roles** (`type`): `title` (17, bold), `sectionLabel` (13, bold, grey), `rowTitle` (15, semi-bold), `body` (15), `muted` (13, grey), `hint` (13, grey, centered), `caption` (11, grey), `error` (13, red), `button` / `buttonSmall` (15 / 13, semi-bold). Bold for titles and section labels, semi-bold for row titles and every button. The phone's own font (no custom font).
  - **Tap feedback** (`opacity`): 0.6 while pressing rows, links, chips and icons; 0.85 for filled buttons; 0.5 for anything that can't be used right now.
  - **Sizes** (`size`): buttons 46 tall, small buttons and in-screen tabs 40, text boxes 48, chips 36, the Add / Edit label column 130; icons 14 (small), 16, 20 (large).
  - **Screen layout** (`layout.screen`): 16 page margin, 16 between sections, 24 at the end. Lists built row by row (Expenses, History, Review) set their own.
  - **Icons:** SVG line icons only (`src/components/icons/icons.js`), no text symbols. `Chevron` draws the › on rows you can open and the ▾ / ▴ of groups that open and close; `ICONS.info` is the ⓘ (Given & Taken title bar, Review cards); `ICONS.pencil` marks a name you can change on a Review card. Symbols inside a sentence or label ("View all ›", "All months ✕", "▲ ₹500 more") are wording and stay text.
  - **Switches:** green when on, the border grey when off.
  - **Motion** (`src/constants/motion.js`, Reanimated): calm and short (250ms), and it follows the phone's "Remove animations" setting (with it on, things just appear). Cards (`Card` and the hand-built cards) fade in while rising 8px when they first appear; rows inside lists do not, so nothing replays while scrolling (a Review card may fade in again when scrolled back into view). Buttons, chips and the Review / Payment detection buttons shrink to 97% while held and spring back (`usePressAnimation` in `src/hooks/`; it also does the press fade, keeps disabled and busy buttons dimmed, and never delays the tap). Bottom sheets slide up while the screen behind fades dim; closing fades both out. The tab bar keeps React Navigation's soft fade between tabs (the green pill does not slide: that would need a custom tab bar).
  - **Popups:** every question, error and note ("Delete this entry?", "Could not save", "Replace all data?") is the app's own card (`AppDialog`): a white card in the middle, an icon in a colored ring (a red bin when a button deletes or removes, an amber ⚠ for problems, a green ⓘ otherwise), the title and message centered, two buttons side by side (Cancel outlined, Delete red, others green). "Delete this entry?" shows the entry as a small torn receipt (`EntryTicket`) in place of the icon ring: on mint, the category icon in a white circle, the amount big with its sign (red −₹ for money out, green +₹ for money in), the name or purpose in 2 lines at most (with a name, the purpose as one more small line), a dashed tear line with round notches, the date and payment mode as white chips, and a zigzag bottom edge; then "This cannot be undone." and a red **🗑 Delete** button (`askChoice(title, message, buttons, { entry })`; a button can carry an `icon`). Back or a tap outside counts as Cancel. Screens call `askChoice`, `showError`, `showProblem` or `showNotice` in `utils/notify.js`; they go into a queue (`utils/dialogQueue.js`) and `DialogHost`, mounted once in the root layout outside the database loader, shows them one at a time. Before it is on screen, the plain Android dialog is used with the same answers. Never call `Alert.alert` directly.
  - **Not styled by the app:** the short messages at the bottom (Android toasts).
- **One set of type words** everywhere you choose a type: money paid **Spent · Gave · Paid back** (plus **Shop**), money received **Income · Took · Got back** (`ACTIVITIES` labels in `src/domain/transactionForm.js`, used by the form, the Review full card and the Review cards). The money-back button on Given & Taken and on a person's page says **Got back** or **Paid back**.
- **Counts and today lines** use a shared grey pill (`CountPill`).
- **Empty, loading and error states** use shared components (`components/basics/ScreenStates.js`). Empty and error states show a small drawing in the app's greens above their title, line and button (`components/basics/Illustration.js`): a wallet when nothing is added yet (`EmptyState`), a magnifier when nothing matches or something is not found (`EmptyState art="search"`), a cloud with an amber mark when loading failed or something is not available (`ErrorState`).
- **Sheets that slide up** share one white header: a handle, the title, a round ✕ and a thin line under it (`SheetHeader` in `components/basics/StyledSheet.js`); the ✕, a tap on the dimmed part and Back all close it. `BottomSheet` (Type, Payment mode, Amount, Who paid you back, Review payment, the Category menu) keeps a white body laid out by its own rows; `StyledSheet` (the Filters) has a mint body and a button at the bottom. A sheet is at most 90% of the screen tall.
- **Back button from a notification:** a screen opened straight from a notification or link (Review payments from "Payment detected") opens with the tabs underneath, so it has a back arrow and Android's back gesture returns to the app instead of closing it (`unstable_settings.anchor = '(tabs)'` in `src/app/_layout.js`).
- **App icon and splash screen:** the icon is a white wallet with a ₹ on forest green (`#1E6B3A`, the app's primary color; teal `#0F766E` until 2026-12-28, the owner picked the change), also used as the round and themed Android icons. On opening, the splash shows the same wallet on forest green; it stays until the database is open (`HideSplash` in `_layout.js`) and then fades out (about 0.4 seconds), so there is no blank white flash. If the database cannot open, the splash hides so the error message shows. Expo Go shows neither: check them in a real build.
- **If a screen crashes** (a bug, not the database): "Something went wrong / The app hit a problem. Your saved entries are safe." with **Try again**, which draws the screens again from Expenses (`AppErrorBoundary`, picked by the owner). A database that cannot open keeps its own message (`DatabaseErrorBoundary`): "Your expenses could not be opened. Your saved data has not been deleted. Try again, or restart the app." **Try again** really opens it again, because `SQLiteProvider` runs without Suspense (with Suspense, expo-sqlite kept the failed attempt and Try again showed the same error). A database saved by a newer version of the app (an update rolled back, or an older build installed over a newer one) is not opened: "Your data was saved by a newer version of RozPay. Install the latest version to open it. Nothing was deleted." (`NEWER_DATABASE` in `migrations.js`).

### 4.12 Categories

More > Categories (`categories.js`, title "Categories").

- The "Mint rows" design (2026-12-28, tried on a practice screen and approved; `CategoryManageList`): a mint card on top with how many categories ("14 categories · 2 hidden"), the tip "Tap one to rename, hide, merge or delete it. Hidden ones stay on their entries." and **+ Add category** (a box to type the name opens under the card; the button hides while it is open). Then every category A to Z in one white card, each with its icon and how many entries use it ("48 entries") or "Not used yet". Hidden ones are always listed in their own card under it, titled "Hidden · not in the pickers".
- Tap one for a sheet: **Rename**, **Hide from the pickers** (or show again), **Merge into another category**, **Delete**. The sheet says what uses it ("48 entries", "2 shop accounts", "48 entries and 1 shop account").
- **Hide:** the category is left out of every picker (form, Review card, Filters, shops) and is never suggested, but entries keep it and lists and reports still show it. A form editing an entry that uses it still shows it as selected.
- **Merge, or Delete when something uses it:** pick where its entries go, then confirm ("Move 21 entries from Groceries to Food & Dining and delete Groceries?"). Everything moves in one step: entries, shop accounts and remembered names. Leftover rows of removed features in older data (templates, budgets, repeating entries) move too; a leftover budget moves unless the target has one.
- **Delete:** refused only when entries or shop accounts use it (then it asks where to move them, as above). An unused category is just deleted, and any leftover rows of removed features that still point at it are deleted with it.
- **Built-in:** Income and Uncategorized say "Built-in category" and cannot be changed; the internal category for money given and taken is not listed.
- **Renamed defaults** keep their keyword suggestions (the 13 starting categories are known by their order). Their icon becomes the general one after a rename.
- Code: `src/app/categories.js`, `src/db/categories.js`, `src/domain/manageCategories.js` (`usesText` covers entries and shop accounts).

### 4.13 Payment detection

Opened from More. The "Tiles" design (2026-12-28, tried on a practice screen and approved; it replaced the single "Health card"). A simple status screen; the waiting payments themselves are added on Review payments (4.9). Code: `src/app/payment-detection.js`, `src/components/sections/DetectionHealth.js`, rules in `src/domain/detectionHealth.js`.

From top to bottom:

1. **Mint card:** "Payment detection is working" (green tick), "No bank message for 5 days" (amber bell: all set up, but nothing read for 3 days or more, so Android may have stopped the reader; the same rule as "No SMS for N days" on Expenses) or "Detection needs 1 fix" (amber bell), and "Last bank message: 30 Nov, 3:05 PM". While payments wait, a green **Review N waiting payments** button inside it opens Review payments.
2. **Two tiles** (the same white tiles as on More), with a short live line each:
   - **Access** (notification access): "On" in green, or "Off, tap to fix" in amber.
   - **Battery:** "Unrestricted" in green, or "Restricted, tap to fix" in amber.
   - A tile does what its Fix does (below). Access that is already on opens Android's notification access list straight away, with no popup, to check it or turn it off.
3. **Payment alerts** row: a switch. Off is your choice, not a problem ("payments still wait in Review"). Turning it on asks Android for permission; if you refuse, the switch goes back off and "Notifications are blocked" offers app info, so nothing is left needing a fix. Turned on but blocked by Android later: the switch stays (so alerts can always be turned off) with "Android is blocking them" in amber, and the Fix is in How to fix below (the owner's pick, 2026-12-28). An old app build says "Needs the latest app build".
4. **How to fix** (only when something is off): each problem with its own **Fix** button and its steps (the owner picked a Fix button in this card, so the steps keep saying "Tap Fix").
   - **Notification access:** Fix first shows a popup "Read payment notifications? / To add payments for you, the app reads notifications from your SMS and UPI apps. It keeps only payment messages, never OTPs, and nothing leaves your phone." with Not now / Continue (Google Play asks apps to explain this first; the owner picked the wording), then opens Android's notification access list. A phone without that screen (some Android Go phones) says so instead of doing nothing: "Notification access not available / This phone does not let apps read notifications, so payments cannot be detected. You can still add them by hand." Steps: "Tap Fix, find RozPay and switch it on." and the "Restricted setting" steps, with an Open app info link.
   - **Battery:** Fix opens app info; step "open Battery and choose Unrestricted".
   - **Payment alerts** (blocked): Fix asks Android for permission when it still can (a new phone), otherwise opens app info; step "open Notifications and allow them".
5. A privacy line with an (i): only payment notifications are kept, never OTPs; nothing leaves the phone.
6. "Pull down to refresh." Before any bank message has arrived, this line says "No bank messages yet. Make a small UPI payment or wait for a bank SMS, then come back here." (or "No bank messages yet. Turn on notification access first.").

The screen refreshes when opened, when the app comes back from Android Settings, and on pull down. In Expo Go it says "Not available in Expo Go".

## 5. Money rules

What counts where. This is the most important table in this document.

| Entry | Spending | Income | Expenses list, History | Given & Taken | Shop statement |
| --- | --- | --- | --- | --- | --- |
| Expense (paid) | Yes | No | Yes | No | No |
| Income (received) | No | Yes | Yes | No | No |
| I gave | No | No | No | Yes | No |
| I took | No | No | No | Yes | No |
| Money received back | No | No | No | Yes | No |
| Money returned | No | No | No | Yes | No |
| Shop item taken | Yes | No | No (Reports day view only) | No | Yes |
| Shop payment | No | No | No (Reports day view only) | No | Yes |

Other rules:

- **Money is integer paise** everywhere (₹12.50 is `1250`). Never floats. Indian grouping (₹1,23,456.78) comes from a hand-written `formatINR`.
- **Typed amounts** (`parseAmountToPaise` in `src/utils/money.js`): commas only as digit grouping (1,250, 12,34,567 or 1,234,567; "1,2,3", ",5" and "12,50" are refused), zeros in front are ignored, up to 2 decimal places, more than ₹0. Only a shop's **Already due** may be 0 (`zeroOk`); the database refuses part paise for a shop's amounts (`checkShopAmounts`).
- **Names** (categories, shops, people, accounts): invisible marks (zero-width spaces and the like) are taken out first, so a name made only of them is refused with the usual "Enter a ... name" message; length limits cut by whole letters, so an emoji is never cut in half (`cleanName`, `firstLetters` in `src/utils/text.js`).
- **Direction:** `'debit'` is money paid, `'credit'` is money received.
- **Remaining amount:** I gave and money returned add to what a person owes you; I took and money received back subtract (see `NET_SIGN` in `src/domain/people.js`).
- **Dates** are stored as UTC milliseconds and shown in the phone's local time.
- **SQL** uses `?` placeholders only. Multi-step writes use `withWriteTransaction` (`src/db/writeTransaction.js`). expo-sqlite runs `withExclusiveTransactionAsync` on a second connection, where SQLite has foreign keys off (they are turned on per connection); `withWriteTransaction` turns them on there. The test database copies the phone (foreign keys off in transactions), so a save that forgets it fails a test. Only one connection can write at a time and expo-sqlite sets no wait, so every connection (the app's, each transaction's, the nightly backup's) waits up to 5 seconds for another save (`BUSY_WAIT_MS`, `PRAGMA busy_timeout`), and `withWriteTransaction` takes the write lock at the start (`BEGIN IMMEDIATE`), so a save never fails halfway with "database is locked". Only restore keeps foreign keys off on purpose (`{ foreignKeys: false }`) and repairs links at the end (`repairBrokenLinks`).
- **Checks follow the dates.** Shop payments, shop changes and money back are checked in time order, not only against the totals now. Old data that was already wrong is never locked: a change is refused only when it makes things worse.
- **Spending queries** share one definition (`IS_SPENDING`, `IS_INCOME` and `NOT_SHOP_PAYMENT` in `src/db/sql.js`). A new kind of entry must be added there, or it will be counted wrongly.

## 6. Data model (SQLite, schema version 12)

Migrations run in `SQLiteProvider` `onInit`, tracked with `PRAGMA user_version`. Each step runs in its own transaction. A database with a higher version than this code knows is refused with `NEWER_DATABASE`, never opened by older code. **Shipped migrations are never edited**; changes are appended as a new one.

| Table | Purpose | Main columns |
| --- | --- | --- |
| `categories` | Default and custom categories | `name` (unique, ignores case), `is_default`, `sort_order` |
| `transactions` | Every saved entry | `amount_paise` (> 0), `direction`, `purpose`, `category_id`, `occurred_at`, `payment_method`, `merchant` (name), `reference`, `notes`, `source` (manual or notification), `source_text` (the Source shown on the form), `account_id`, `loan_type`, `due_at`, `split_group`, `shop_account_id`, `shop_entry` |
| `settings` | Key and value (for example the last backup time). Keys starting with `device_` belong to this phone only and are left out of backups | `key`, `value` |
| `templates` | **Unused** (feature removed 2026-12-22). Was quick-add entries | `name`, `amount_paise`, `category_id`, `use_count`, `last_used_at` |
| `accounts` | Bank accounts found in messages | `bank_name`, `last4` (unique together), `nickname` |
| `detected_payments` | One row per captured notification | `capture_id` (unique), `source_package`, `raw_text`, parsed fields, `status`, `possible_duplicate`, `transaction_id` |
| `recheck_state` | One row: `changes`, raised by triggers on every insert, update and delete in `transactions` and `detected_payments` (from any screen), and `checked`, its value at the last re-check of waiting payments. Not in backups | `changes`, `checked` |
| `name_memory` | What you saved for a bank's spelling of a name | `bank_name`, `merchant`, `category_id`, `loan_type`, `shop_account_id` |
| `shop_accounts` | Take now, pay later accounts | `name` (unique), `category_id`, `usual_amount_paise`, `opening_due_paise` |
| `budgets` | **Unused** (feature removed 2026-12-22). Was monthly limits; the row with no category was the limit for all spending | `category_id` (unique, NULL for all spending, cascade on delete), `limit_paise` (> 0), `updated_at` |
| `repeating_entries` | **Unused** (feature removed 2026-12-22). Was fixed monthly expenses | `name`, `amount_paise` (> 0), `category_id`, `payment_method`, `account_id` (set NULL on delete), `day_of_month` (1-31) |
| `repeating_months` | **Unused** (feature removed 2026-12-22). Was what happened to a repeating entry in one month | `repeating_id` + `month_key` ('YYYY-MM', together the key; cascade when the entry is deleted), `status` (`added` or `skipped`), `transaction_id` (cascade: deleting the saved entry removes the row) |

Column meanings worth knowing:

- `loan_type`: `lent`, `borrowed`, `lent_repaid`, `borrowed_repaid` (shown as I gave, I took, Money received back, Money returned).
- `status` of a detected payment: `pending`, `added`, `ignored`, `duplicate`, `unrecognized`.
- `shop_entry`: `purchase` (item taken, counted as spending) or `payment` (paying the shop, not spending).
- `split_group`: **unused now** (split payment removed 2026-12-22). Old split entries keep it and stay in the database as separate normal entries; deleting one deletes only that entry. The double-entry check still skips them.
- `due_at`: **unused now** (the Return by date was removed 2026-12-22). The column stays; it is no longer set or shown, and editing an entry saves it as NULL.

**Kept but unused:** the tables `templates`, `budgets`, `repeating_entries` and `repeating_months` and the columns `due_at` and `split_group` belong to removed features. They stay in the database and in backup files, so old backups still restore. No migration was added for the removal.

Categories: 13 defaults (Food & Dining, Groceries, Petrol & Transport, Shopping, Bills & Utilities, Rent, Health, Entertainment, Travel, Education, Personal Care, Transfers, Other), plus **Income**, **Uncategorized** and **Loans**. Loans is used automatically for money given or taken, and is never offered in a category picker. Payment methods: UPI, Cash, Card, Other.

Version history:

| Version | Added |
| --- | --- |
| 1 | Base tables and the 13 default categories |
| 2 | Templates (unused since 2026-12-22) |
| 3 | Bank accounts, detected payments, Income and Uncategorized categories |
| 4 | `loan_type` (money given and taken) and the Loans category |
| 5 | `due_at`, `split_group` (both unused since 2026-12-22), and the `name_memory` table |
| 6 | `shop_accounts`, `shop_account_id` and `shop_entry`, and `name_memory.shop_account_id` |
| 7 | No new columns: names saved with extra spaces inside are made single-spaced, so one person no longer shows as two |
| 8 | `transactions.source_text`. Entries already added from a notification get it filled in (app and bank) |
| 9 | `budgets`, `repeating_entries` and `repeating_months` tables (unused since 2026-12-22) |
| 10 | `categories.is_hidden` (hidden from pickers) and `detected_payments.match_dismissed` ("Not the same") |
| 11 | `detected_payments.memory_before` (Undo puts the remembered name back). Rows older versions left pointing at a deleted row are fixed |
| 12 | The `recheck_state` table and its six triggers, so waiting payments are re-checked only after something changed |

Upgrading never loses data, and an upgrade cannot be undone. Save a backup before installing an update that includes a new version.

## 7. Technology and structure

| Area | Choice | Version |
| --- | --- | --- |
| Framework | React Native with Expo (managed, Continuous Native Generation) | Expo SDK 58 (`expo ~58.1.0`), React Native 0.88.1, React 19.3.0 |
| Language | JavaScript only (no TypeScript, by requirement) | |
| Navigation | Expo Router, file-based, routes in `src/app/` | `expo-router ~58.0.33` |
| Database | `expo-sqlite`, WAL mode, foreign keys on | `~58.0.18` |
| Styling | React Native `StyleSheet`, tokens in `src/constants/theme.js` | |
| Icons | Thin outline icons drawn with `react-native-svg` (no icon font package) | 15.16.0 |
| Gestures and animation | `react-native-gesture-handler`, `react-native-reanimated`, `react-native-worklets` | ~3.3.0, 4.7.1, 0.13.0 |
| Keyboard | `react-native-keyboard-controller` | 1.22.7 |
| Date and time input | `@react-native-community/datetimepicker` | 9.2.1 |
| Backup | `expo-file-system`, `expo-sharing`, `expo-document-picker` | ~58.0.13, ~58.0.24, ~58.0.5 |
| Automatic backup | `expo-background-task`, `expo-task-manager` (config plugin `expo-background-task` in app.json) | ~58.0.12, ~58.0.13 |
| Build settings | `expo-build-properties`: keep rules so code shrinking in release builds does not remove the background work parts the nightly backup needs | ~58.0.12 |
| App icon and splash | `expo-splash-screen` (config plugin in app.json). Images in `assets/` | ~58.0.15 |
| Native code | Local Expo module in Kotlin (`modules/upi-notification-listener`). It also shows the "Payment detected" alerts itself (`ReviewReminder.kt`, with a one-color wallet and ₹ icon drawn as a vector, `res/drawable/ic_stat_payment_detected.xml`, tinted forest green where the phone shows color; it declares `POST_NOTIFICATIONS` itself), so no notification package is needed | |
| Builds | EAS Build in the cloud. `development` (dev client APK) and `preview` (standalone APK) | |
| Tests | Node test runner with `node:sqlite`, through an adapter that mimics the expo-sqlite API | Node 22.13+ or 24.3+ (`.nvmrc` says 24) |
| Code quality | ESLint (`eslint-config-expo`, includes React Compiler rules), Prettier (width 120, single quotes) | |

Notes:
- `react-dom` is pinned to the same version as `react`, or npm fails with ERESOLVE.
- Install packages with `npx expo install` so versions match the SDK.
- The React Compiler lint rules forbid impure calls such as `Date.now()` during render, and reassigning a variable inside a `.map` during render.
- `app.json` still has template `ios` and `web` entries that are unused.

### Folder structure

```
index.js                  Entry file: defines the nightly backup task, then starts Expo Router
src/
  app/                        Screens (Expo Router). Every file is a route.
    _layout.js                Database, migrations, keyboard and gesture providers, the Stack
    (tabs)/                   Bottom tabs: index.js (Expenses), given-taken.js, reports.js, more.js
    transaction/              new.js (add) and [id].js (edit)
    person/[name].js          One person's card, buttons and History
    shops/                    index.js (list and "New shop account"), [id].js (a shop's statement)
    history.js                All expenses and income, with filters
    review-payments.js        Detected payments waiting for Add, Edit or Ignore
    payment-detection.js      Health card (access, battery, alerts) and the Review button
    bank-accounts.js          Bank accounts
    backup.js                 Backup and restore
    categories.js             Categories: add, rename, hide, merge, delete
  components/
    basics/                   Small building blocks: Amount, Button, Card, Chip, TextField, TextLink, CountPill,
                              SegmentedControl, SideScrollRow, BottomSheet, ChoiceCell,
                              ScreenStates, UndoBar, MenuLine, AppDialog, EntryTicket, DialogHost,
                              StyledSheet, Illustration, RoundIconButton, EqualPills
    icons/                    icons.js (all outline drawings, OutlineIcon), CategoryIcon, TabIcon
    form/                     The add/edit form and its parts: TransactionForm, TopPills, TypeRow,
                              MoreDetails, DatePill, AmountSheet, AddNameBox, CategoryIconRow, PersonPicker,
                              SuggestionChips, formChoices
    rows/                     List rows: TransactionRow, TransactionListItem, PersonRows
    sections/                 Larger blocks used by one or two screens: HeroCard, TodoPills,
                              TotalsLine, SideFilterSheet, MonthSelector, ShopAccountCards,
                              ShopAccountForm, ShopMonthSection, PersonHero, PersonActions,
                              PersonTimeline, DetectedPaymentCard, DetectionHealth, WaitingPaymentCard,
                              AutoBackupCard, BackupStatusCard, BankAccountCards, CategoryManageList, CategoryMenuSheet, CategoryDropdown, MoreTiles, DayHeader; Reports: MonthStoryCard,
                              CategoryBars, DayTotalCard, HeatCalendar, DayEntriesCard, WeekdayPattern,
                              WeekByWeek, YearReport
    wrappers/                 Wrap the whole app: DatabaseErrorBoundary, AppErrorBoundary
  constants/                  Theme tokens, default categories, payment methods
  db/                         All SQL, one file per area. migrations.js holds schema versions.
    sql.js                    Shared SQL pieces (what counts as spending, income, the same person)
    writeTransaction.js       Multi-step saves (foreign keys on, busy wait), fixing broken links
    transactions.js           Add, edit, delete, list entries
    people.js                 Money given and taken: balances, checks, rename
    shopAccounts.js           Shop accounts
    reports.js                Expenses tab and Reports totals
    detectedCapture.js        Moving bank messages from the phone's queue into the database, duplicates
    detected.js               Review payments: list, add, ignore, undo
    nameMemory.js             Remembered names
    accounts.js, categories.js, suggestions.js, backup.js, phoneSettings.js
  domain/                     Rules with no UI or SQL, tested alone: validation, entryTypes (I gave, I took...),
                              people, repeats, shopAccounts, transactionForm, reviewChoices,
                              autoBackupSchedule, categorize, banks (also the UPI ID pattern), paymentParser,
                              doubleEntry, manageCategories, detectionHealth, amountFilter, dayGroups, filterCounts,
                              dayStats (Reports Days facts), moreLines (the live lines on the More tiles),
                              categoryOrder (the order of categories on the Review full card)
  hooks/                      useFocusQuery (reload on focus; only the newest load shows), useAsyncValue, useDeleteTransaction,
                              useUndoableAction, useSettledValue (a value once typing pauses),
                              useStableCallback (one function that always runs the newest code)
  services/                   detection.js (native listener to database), backupFile.js (file and share sheet),
                              autoBackup.js, autoBackupTask.js
  utils/                      money, dates, text (plural, cleanName, initials), colors (tint), notify (messages, errors,
                              questions), dialogQueue (popups waiting to show), sourceApps
modules/upi-notification-listener/   Kotlin native module (section 9)
tests/                        Node tests (section 11)
docs/                         This file
```

Rules of the split: screens in `app/` only compose; SQL lives only in `db/`; rules that need no UI or database live in `domain/` so they can be tested alone (`domain/` never imports from `db/`). Non-route code never goes inside `src/app/`. Components go in the folder that matches their size: `basics/` for small pieces used everywhere, `sections/` for blocks of one screen.

Naming: plain English. Functions say what they do (`getPeopleBalances`, `checkPeopleChange`, `openNewEntry`), files are named after what they hold, and comments explain why, in one line where possible.

## 8. Payment detection pipeline

1. **Android service** (`PaymentNotificationListenerService.kt`, a `NotificationListenerService`). It runs only after the user turns on Notification access. On Android 13 and later the user must first allow "restricted settings" for sideloaded apps.
2. **Filter on the phone:** reads only SMS apps (Google Messages, Samsung Messages and the phone's own) and UPI apps (Google Pay, PhonePe, Paytm, BHIM, Amazon), the same list as `src/utils/sourceApps.js`. Chats, email and every other app are never looked at. From those apps it keeps a notification only if it has an amount (₹, Rs, Rs:, INR, or a bare amount next to Dr or Cr wording) and a payment word (debited, credited, paid, received, Dr, Cr, spent, withdrawal, reversed, executed for AutoPay, charged or used for a card, payment, txn, IMPS, NEFT, UPI...). **Never kept:** OTP messages (any mention of an OTP, "OTP is 123456" or "123456 is your OTP"; a warning like "Never share OTP for any reason" or "Bank never asks for OTP" on a payment message does not count), the same rule as the parser; and messages whose sender is a phone number (a person, never a bank). Text is kept up to 1,000 characters. Truecaller copies and the app's own notifications are not on the list.
3. **Full text:** reads conversation-style messages, big text, text lines and plain text, so a whole SMS is captured, not only the preview.
4. **No repeats:** a fingerprint per message (package, title, then the message's own id) is remembered (last 1000) as a short one-way code (half of its SHA-256), so this list never holds message text; lists from older versions are turned into codes once. A conversation message is known by its time and text; big or plain text by the notification and its post time; a line of a list (InboxStyle) by the notification and its text, without the post time, because the list is posted again with all its old lines each time one is added. The same text twice in one list counts twice, and a line not seen for 7 days counts as new.
5. **Private queue:** kept items wait in app-private storage (max 500) until the app opens.
6. **Optional alert:** a "Payment detected" notification (needs `POST_NOTIFICATIONS`) opens Review payments through the `upiexpensetracker://review-payments` link. It is stricter than what is kept and stricter than Review (`isWorthAlert`): a message gets an alert only when it says which way money moved (a debit or credit word, or "payment ... successful") and matches none of the "not a payment" rules (failed, not moved yet or due, a request, a pre-debit notice, a mandate set up, an order update, a wallet top-up, a credit card bill, a scam, an offer, loan or cashback line). So an alert never leads to an empty Review; a real payment with an offer line under it is still listed on Review, just without an alert. Kept messages without an alert can be read again if the rules change. Its 13 shared patterns are the parser's, word for word; `tests/fakeMessages.test.js` checks.
7. **Reconnect:** the service asks Android to rebind when disconnected, and the app asks again on every open. When it connects again (after a reboot, an app update or a battery stop), it reads the notifications still in the shade, so payments that arrived meanwhile are not lost; ones already kept are skipped by the seen list. The app checks whether battery optimization is off and guides the user.
8. **Sync** (`src/db/detectedCapture.js`, called by `services/detection.js` whenever Expenses, Review or Payment detection opens): moves the queue into `detected_payments` in a transaction, then empties the native queue. A failure on one item leaves it queued for retry. One sync runs at a time: a second ask while one runs shares its result. Waiting items are re-read with the current rules when an entry or a bank payment changed since the last re-check (`recheck_state`, counted by the database whichever screen made the change), and only the rows whose reading changed are written. With nothing changed, a sync (on every Expenses visit and month change) opens no write at all. Unrecognized ones are re-read only when `PARSER_VERSION` in `paymentParser.js` goes up, and only from the last 30 days (`READ_AGAIN_MS`), so parser improvements also fix payments already waiting without bringing months-old messages back. Added and ignored items are never changed. **OTP codes are never saved** (`isOtpMessage`), also from an older app build; when the reader goes up, ones kept before are deleted (one already added as an entry keeps its link, only its text goes). **Old messages that are not payments** (unrecognized, ignored, duplicate) are deleted after 90 days (`KEEP_NOT_PAYMENTS_MS`); waiting and added payments stay, and so does the newest message, which the "No SMS for N days" check reads. "Now" for both is the newest message's time or the clock, whichever is earlier.
9. **Parsing** (`src/domain/paymentParser.js`, `src/domain/banks.js`): regex based. Extracts direction, amount in paise, bank (39 banks, longest match wins), last 4 account digits, name and UPI reference. Supports "NAME paid you ₹X" (Google Pay) and "NAME sent you" (PhonePe, the app's name in the title is not part of the name), "Dr./Cr." formats, "Rs:500.00" (Union Bank) and amounts without a currency sign. The UPI number is also read after "UPI:", "UPI 123..." and "UPI/P2M/123.../" (ICICI, HDFC, Axis, Bank of Baroda). When "to" / "from" give no name, it is read where some banks put it: after the UPI number (Axis, stopping before the bank's own name), "; NAME credited" (ICICI), "linked to VPA x@y" (HDFC) and "linked to mobile 9XXX-NAME" (IMPS). Card spends: the shop after "At SHOP On ..." (HDFC), "on DATE on SHOP." (ICICI) or "10:30:00 IST SHOP" (Axis), never "at ATM" or a time, and the card's last 4 digits ("Card XX1234", "Card no.", "card ending in") when no account is named. AutoPay and mandates that ran ("AutoPay of Rs.199 for NETFLIX has been executed") are read with what they paid for. An ATM withdrawal (ATM or cash close to withdrawn / withdrawal / WDL, so an "ATM PIN" footer does not count) gets the name "ATM withdrawal" (`ATM_NAME`, picked by the owner). A loan account named before your own ("EMI for Loan A/c XX9876 debited from A/c XX1234") is passed over. "by Rs500" and "by (Ref no ...)" are not names, nor are "you", "us" ("if not done by you", "report to us"), "Mob Bk" (Union Bank) or "Beneficiary A/c XX9999"; a name ends before "credited", "debited", "in your", "was", "is", "has", "successful" or "done", and at a full stop run into "Bal", "Avl" or "Ref" ("name@okhdfc.Bal INR"). **Account digits** also from "A/c ending in 1234", "account number XXXX1234", "A/C 1234XXXX5678" (the last digits) and "card no. XXXX XXXX XXXX 1234"; a beneficiary's or payee's account is passed over, and when two accounts are named, so is "to A/c" on money paid and "from A/c" on money received. **Amount:** the first one that is not a balance or a limit (an amount right after Bal, Avl, Available, Limit, Outstanding or Due is skipped), else one written without a currency next to a money word. **Direction:** a refund or reversal that happened is money received ("refunded", "reversed", "credited with refund"); "Debit Card" and "Credit Card" name a card, not the direction, and a balance's "Cr" is not read; when the words disagree, "from your A/c" means paid and "to / in your A/c" means received ("Beneficiary NAME credited with Rs 500 from your A/c" is money paid), else the first money word wins; with no money word, "payment / txn / IMPS ... to NAME successful / done" is money paid. **Payment mode** (`findPaymentMethod`, saved on Add and Edit details, shown on the full card): Cash for an ATM withdrawal or a cash deposit, UPI when the message names UPI or a UPI ID (an email address, also one like care@bank.co.in or help@bank.info, or an "SMS BLOCK UPI" footer does not count, and an email is never taken as the name), Card for a card, Other for NEFT, IMPS, RTGS, NACH or ECS; a bank SMS with no sign of UPI (no UPI word, no UPI ID and no 12-digit Ref / RRN / UTR number), such as interest, charges or a cheque, is Other; else UPI (a UPI app's alert, or a message whose app is not known). **Never read as payments:** OTP codes (any mention of an OTP once warnings are taken out, also the Hindi ओटीपी and "वन टाइम पासवर्ड"; a Hindi warning like "ओटीपी किसी के साथ साझा न करें" does not count), an Amazon app notice of a refund or order with money received and no account, card or UPI ID (the bank SMS brings the real refund; a refund to the Amazon Pay balance must be added by hand), scams (`SCAM_SOURCE`: "Congratulations", "you have won ₹", "claim now", "update your KYC", "account will be blocked"), requests ("NAME requested", "collect request", "payment request"), pre-debit notices, an AutoPay or mandate set up or changed, order updates ("Your order ... placed / delivered", "Delivered:"), money added to a wallet (the owner's pick: your own money moving; wallet spends count instead), failed payments (money back for a failed payment still counts), a credit card bill paid (money received on a credit card that is not a refund), cashback received, and any message whose sender is a phone number (`isPhoneNumber`, invisible marks around the number removed first). **Not payments unless money clearly moved:** "will / shall be debited", pending, initiated, scheduled, upcoming, "is due", "due on" and reminders count only when a word like "debited" or "spent" says money moved (read without future phrases and "ignore if already paid"); offers, loans and cashback lines (`PROMO_SOURCE`: "pre-approved", "apply now", "loan of up to", "earn 5% cashback", "50% off", "use code", "scratch card") count only when the message shows no sign of a real payment: an account or card number, a reference, a UPI ID, or a UPI app's "You paid ₹X to NAME". So "Rs 500 debited from A/c XX1234 ... Rs 50 cashback will be credited" and "You paid ₹200 to Prize Bakery" are read. **An SMS from a saved contact** (the owner's pick) needs an account number, a reference or a UPI ID, unless the sender is a bank-style ID ("VM-HDFCBK-S") or a bank name. "loan EMI debited", "insurance claim credited" and "reward points" on a card spend still count. Unknown formats are kept as "unrecognized" so nothing is lost. Text is read up to 1,500 characters.
10. **Duplicates:** the same UPI reference as a saved or detected payment is a duplicate. Without a reference, a similar amount, direction and time within 15 minutes, from the same bank account or one not known, is a **possible** duplicate (never merged silently). Between two apps (a UPI app's alert and the bank's SMS, which is often late) the time is 2 hours (`OTHER_APP_DUPLICATE_WINDOW_MS`). Two different references are never duplicates. **A move between your own accounts:** money out of one of your accounts and the same amount into another of yours (waiting, added or ignored) within 30 minutes (`findOwnTransfer`, `OWN_TRANSFER_WINDOW_MS` in `src/db/detected.js`) gets the note above, so it is not counted as both spent and received; both accounts must be known. Pairs are one to one: each must be the other's closest match, so three ₹500 payments are not all noted.
11. **Category suggestion** (`src/db/detected.js`, `src/domain/categorize.js`): what you saved for that name (remembered names), then the category last used for the name, then keyword rules, then Uncategorized. Received money defaults to Income.

Known source behavior: Google Pay posts no notification for money sent, but does for money received. Bank SMS (through Google Messages) is the main source. A bank or payment app not on the list (its own notification, not an SMS) is not read; add its package to both lists to read it. Messages from other apps that older versions kept are marked ignored at the next sync (`isPaymentSourceApp`). If a bank sends no SMS and no app notification, the payment cannot be detected and must be added by hand.

## 9. Native module API (`modules/upi-notification-listener/index.js`)

`isAvailable`, `isPermissionGranted`, `reconnectListener`, `isBatteryUnrestricted`, `openPermissionSettings`, `openAppSettings`, `areRemindersEnabled`, `setRemindersEnabled`, `canShowReminders`, `supportsReminders`, `getCapturedNotifications`, `removeCapturedNotifications`, `clearCapturedNotifications`.

The `...Reminders` functions belong to the **Payment alerts** switch on Payment detection ("Payment detected" notifications from `ReviewReminder.kt`), not to the removed Return by reminders.

The JS side loads it with `requireOptionalNativeModule`, so the app still runs without it (for example in Expo Go), with detection turned off.

## 10. Privacy and security

- Data is stored only on the phone. No network calls for user data. Android's own backup is off (`allowBackup: false` in app.json), so Google keeps no copy. A new phone set up by copying straight from the old one (cable or phone-to-phone) may still get the app's data, because on Android 12 and later `allowBackup` does not stop that copy; otherwise restore from a backup file. Uninstalling deletes everything.
- Payment detection reads only SMS and UPI apps, and remembers messages it has seen as short codes, not text. OTP codes and messages from a phone number are never kept, and bank messages that are not payments are deleted after 90 days.
- Permissions the app never uses are blocked in app.json (`blockedPermissions`: draw over other apps, vibrate, read and write storage). Files and folders go through Android's file picker, which needs no permission. INTERNET stays, for development builds and app updates.
- **The only internet use** in a release build is the update check (expo-updates, on each open, over HTTPS): it sends the platform, the app version and channel, the current and built-in update IDs and a random install ID (`EAS-Client-ID`) to Expo, and only after an update failed to start, up to 5 failed update IDs and once the last error text. Never entries or messages. Expo stores the install ID and IP address with each request. The privacy policy and the Data safety draft declare it (Expo's guide: https://docs.expo.dev/eas-update/store-privacy-declarations/).
- **Before notification access** the app explains what it reads and keeps (the popup on Payment detection), as Google Play asks.
- Play Store papers: `docs/PRIVACY_POLICY.md` (a **draft** for the owner to review before publishing) and `docs/PLAY_STORE.md` (release checklist and draft Data safety answers). The policy states how long things are kept (90 days, 1,000 characters, the last 1,000 seen notifications, 7 automatic backup files, about an hour for a shared copy); `tests/privacyText.test.js` fails when one of these numbers changes in the code and not in the policy.
- No bank passwords, UPI PINs, OTPs or full account numbers are stored. Only the last 4 digits of an account.
- The listener service is protected by `BIND_NOTIFICATION_LISTENER_SERVICE`, so only Android can bind to it.
- **Not encrypted:** the database, and the backup file, can be read by anyone who has the file or a copy of the phone's storage. The app has no lock of its own; the phone's screen lock is what keeps other people out.
- Test files use made-up sample messages only.

## 11. Testing

`npm test` runs **316 tests** (Node test runner, no phone needed). They use only made-up data.

| File | Covers |
| --- | --- |
| `money`, `dates` | Parsing and formatting money, date edges |
| `paymentParser`, `banks` | Many bank message formats, bank matching |
| `database`, `suggestions`, `paymentDetection` | Migrations and upgrades from older versions, transactions, reports, suggestions, detection sync, duplicates, undo |
| `peopleBalances`, `peopleTools` | Balances, dates, what was left after each entry (`leftText`), sorting and showing people, the name order, similar names, rename and combine, the six kinds on the form, the people offered for money back; how much came back on a person's main side (`backShare`); the person page card numbers and the "Also took" line (`personFigures`) |
| `detectionHealth` | The Payment detection setup lines: what needs a fix, alerts off as a choice, the headline, the tile words ("On" in green, "Off, tap to fix" in amber) |
| `safetyFixes` | The same question asked twice by a double tap shown once (the second answers canceled), a database from a newer app refused and left as it is, "No bank message for 5 days" and "Quiet 5 days" when set up but quiet (a fix comes first), `npm run update` stopping when native code changed under the same version or no build is remembered, the restore order (Undo copy written first, kept after) and Save asking before counting a backup, the database opened without Suspense, a phone without the notification access screen getting a message |
| `moveEntryType` | Moving an entry between Expenses and Given & Taken and back (spending, balances, the Loans category never kept on an expense), and the refusal when money back was already received |
| `accountsAndFilters` | Bank accounts and list filters |
| `amountFilter` | Amount filter: quick ranges, typed Min / Max, the history query |
| `repeats` | Grouping repeat purchases |
| `dayGroups` | Lists split into Today, Yesterday and dates in order, and each day's spending and income |
| `dayStats` | Reports Days: per day average, biggest day and empty days counting only days up to today, averages to the rupee, each weekday's average and the top one, the four weeks with their labels and the weeks still ahead |
| `categoryOrder` | The categories offered on the Review full card: picked first, then recently used, then A to Z; Income last for money paid and after the picked one for money received; nothing left out |
| `moreLines` | The More tile lines: shop dues, bank accounts, detection working or how many fixes, backup age and "Backup due" (the same 7 day rule as the Expenses reminder, only when there is something to save), categories in use |
| `filterCounts` | Filters counts per choice keep the other filters but not their own group; all filters combine; an empty list counts 0; `countFilters` counts the filters that are on |
| `dialogQueue` | Popups show one at a time in order with their answers, Back answers null, the look follows the buttons, the fallback before the host is on screen |
| `reviewChoices` | What a waiting payment becomes from the choices on its Review card, which ones Add all takes |
| `namesAndBackup` | Remembered names (after a rename and a later edit too), backup and restore |
| `shopAccounts` | The diary rule, spending exclusions, shop payments from bank SMS, backup of shop accounts |
| `autoBackup` | Automatic backup rules (one a day, file names, keeping the newest 7, never touching other files), this phone's settings kept out of backups and kept through a restore, the Backup screen headline (backed up, due after 7 days, no backup yet) |
| `shopRulesAndUndo` | Shop accounts that cannot go below zero, editing and removing a shop account, Undo keeping an edit, the version 7 name cleanup |
| `deleteAndEditRules` | Deleting a bank payment, editing or deleting money given or taken, the hidden Loans category, names, restoring an old backup, Add all stopping partway |
| `manageCategories` | Rename (unique, built-in ones refused), hide and pickers, what uses each category, merge moving every reference (also old rows of removed features, added by SQL in the test), delete |
| `screenFixes` | One title rule for rows and groups of repeats (`entryTitle`), a shop payment never dated before what it pays for (`mostPayableOn`, also when editing), old backups with double-spaced names, renaming a person and their remembered names only, account names that must differ |
| `looksFixes` | The muted grey readable on mint, white and pale green, dark text readable on the darkest calendar day, what TalkBack says for a Review card, when the form counts as changed |
| `speedFixes` | The re-check of waiting payments skipped when nothing changed, a change made on another screen still picked up, only changed rows written |
| `cleanupFixes` | A minus amount put back in the amount box with one sign, only settings that really start with `device_` kept off a backup, a 30-letter category name allowed and a longer one told "Use 30 characters or fewer." |
| `detectionPower` | Card spends in HDFC, ICICI and Axis formats (shop and card digits), ATM withdrawals, AutoPay, IMPS names, "by Rs500" not a name, a loan account passed over, a time after "at" not a shop, the payment mode of each, a card spend saved as Card, the phone's money words, a move between your own accounts noted (not too far apart, the same amount, two accounts) and left out of Add all |
| `fakeMessages` | Offers, prizes, loans, cashback, scams and messages from a phone number are not payments, real payments with close words (loan EMI, insurance claim, reward points) still read, a phone number with invisible marks, all 13 shared patterns the same on the phone as in the parser, the phone never keeping OTP codes or phone-number messages, a fake already waiting leaves Review after the update |
| `detectionAccuracy` | Refunds and reversals as money received, balances and limits never the amount, extra lines (cashback, loan offers, "due on", OTP warnings) not hiding a payment, shop names with offer words, payments with no money word, "from / to your A/c", more account formats with the other person's account passed over, names ("you", "us", "Mob Bk", before "credited" or "in your"), card bills, money not moved, requests, OTP wordings, orders and wallet top-ups not payments, SMS from a saved contact, the payment mode with an email or "BLOCK UPI" footer; saving: a UPI app alert and a late bank SMS flagged, moves between accounts paired one to one, OTP codes never saved and old ones deleted, messages that are not payments deleted after 90 days, reading again only 30 days back, an account name already used getting "(2)" |
| `moneyRules` | Shop checks in time order (a tea not moved after its payment, already due not below what was paid ahead on any day), a payment for yesterday saved at the end of that day, shop and people data that was already wrong fixable but never made worse, money back not dated before there was anything to return or leaving a later money back too large, combining people refused when their money back no longer fits, day totals counted like Spent, History loading shop items for Spent but not shop payments |
| `privacyFixes` | Only SMS and UPI apps read (others ignored, also ones already waiting), app.json keeping Android's backup off and blocking unused permissions |
| `privacyText` | The numbers in the privacy policy taken from the code (90 days, 1,000 characters, the last 1,000 seen notifications, 7 automatic backup files, about an hour for a shared copy), Android's backup off and the phone-to-phone copy line (never "does not get your data"), the 18 and over line matching the Play target audience, the Data safety draft declaring the update check |
| `polishFixes` | An email address never a UPI ID or the name, a Hindi OTP not saved (and one kept before deleted when the reader goes up) while a Hindi warning under a payment is fine, Amazon refund notices left to the bank SMS, a bank SMS without a UPI sign saved as Other (a 12-digit reference counts as UPI), names made only of invisible marks refused and emoji kept whole, commas only between digit groups, shares adding up to 100 with "<1%", a shop's 0 already due and "Already due" first month, "paid ahead", a shop entry's name and mode kept on edit, backup whole numbers and an orphan shop entry shown again, screen fixes checked in the source, a hidden category kept as a choice while it is the filter, migrations using their own copies, every `src/` file the README names existing |
| `detectionGaps` | Union Bank "Rs:", "NAME sent you" with the app in the title, names and UPI numbers in ICICI, HDFC and Axis formats, messages not read before read again once after `PARSER_VERSION` goes up, one sync at a time, the busy wait and restore keeping foreign keys off |
| `safeWrites` | Saves in one transaction with foreign keys on (and the test database off, like a phone), Add refused for a category deleted meanwhile, the version 11 repair, restore fixing a file with broken links, the safety copy with waiting payments, Undo putting remembered names back (newest first, a later one kept), shop items never "added already", the account rule for repeats |
| `doubleEntry` | Match rule (amount, direction, 24 hours, closest, dismissed and linked ignored), Yes and No on Save, Same and Not the same on Review, Add all skips noted cards |
| `yearReport` | Month totals of a year, given and taken counted, returns and shop payments not, top category, empty months, month edges in local time |

Commands: `npm run check` runs lint, format check and tests. `npx expo export --platform android --output-dir <folder>` confirms the app bundles. There are no screen (UI) tests: screens are checked by hand on a phone.

## 12. Build and run

| Command | Result |
| --- | --- |
| `npm start` | Try the app in Expo Go, over a tunnel (type the `exp://` address it prints) |
| `npm test` | All tests, no phone needed (`node --no-warnings --test` finds every `*.test.js`) |
| `npm run format` | Tidy formatting of all code and JSON files with Prettier (Markdown is left as written; see `.prettierignore`) |
| `npm run check` | Lint, format check and tests (run before finishing any change) |
| `npm run build` | Cloud build of the standalone APK (the app used day to day). After a successful build it remembers the native code's fingerprint for that version (`native-fingerprint.json`, `scripts/nativeFingerprint.mjs save`) |
| `npm run update -- --message "..."` | Over-the-air update of the JavaScript to the APK (`preview` channel). It first checks the native code is unchanged since the last build of the same version, and stops otherwise (it asks to raise the version in app.json and make a new build) |
| `npx eas-cli@latest build --profile production --platform android` | Play Store app bundle (AAB); the version code goes up by itself (`autoIncrement`) |
| `npx eas-cli@latest update --channel production --environment production --platform android --message "..."` | Over-the-air update of the JavaScript to Play installs, no build used. Run `node scripts/nativeFingerprint.mjs check` first |

**Over-the-air updates (2026-12-28):** `expo-updates` with `runtimeVersion: { policy: "appVersion" }` and the `preview` / `production` channels in eas.json. A phone takes updates made for its app version on the next open and close. Any native change (a native package, the Kotlin module, plugins or permissions in app.json) needs a new build: raise `version` in app.json first, or an update could reach a build that cannot run it. Since 2026-12-28 this is checked, not just remembered: `npm run build` saves the native fingerprint (`@expo/fingerprint`, which comes with Expo) and `npm run update` refuses when it changed under the same version. The version is **1.0.1** (batches 1 and 3 of the deep review changed the Kotlin module). Rollback: set `version` back and use the plain eas-cli commands; updates made for 1.0.1 never reach 1.0.0 builds. The first build with expo-updates is needed before any update can arrive. Release steps: `docs/PLAY_STORE.md`.

**App ID changed (2026-12-28):** `com.personal.upiexpensetracker` became `com.personal.rozpay` for Google Play, to match the RozPay name (the owner picked it). It installed as a **separate app**; the owner moved on 2026-12-29 (backup, install 1.0.1, restore, entry counts matched, old app uninstalled). The Play version has the same ID but Google's signing key, so it cannot install over the APK: `docs/PLAY_STORE.md` has the one-time move.

Rarely needed, so typed in full instead of kept as scripts:

| Command | Result |
| --- | --- |
| `npx expo lint` | Lint only |
| `npx expo-doctor` | Checks package versions against the SDK |
| `npx expo start` | Dev server for the development build |
| `npx eas-cli@latest build --profile development --platform android` | Cloud build of the development client APK |

Scripts were simplified on 2026-11-13 from 11 to 5. Old names: `start:go:tunnel` is now `start`, `build:app` is now `build`.

**Windows note:** put Node 24 first on the path before running project commands, for example in PowerShell `$env:Path = "C:\Users\<you>\AppData\Local\nvm\v24.22.1;" + $env:Path`. Other projects on the same PC may use another Node version.

**Installing a build:** Google Play Protect in India blocks an APK opened from a browser, chat app or file manager when the app uses notification access, and the phone shows only "App not installed" (2026-12-29, build 1.0.1). Install over adb with Wireless debugging on: `adb install -r <file>.apk` (an update, data kept). **Never uninstall first**, because that deletes all data. Save a backup (More > Backup) before updating. Over-the-air updates install nothing, so they are not affected.

**New build needed (2026-12-22):** the native packages `expo-notifications` and `expo-local-authentication` were removed, so the phone needs a new build (`npm run build`) before the simpler app reaches it. Data is kept (schema version unchanged).

**Expo Go** is for looking at screens. It has its own empty database and no payment detection. To open it, type the `exp://` address by hand in Expo Go (the QR code does not work with this project, because the development client is also installed). Expo's own documents disagree on whether Expo Go includes `react-native-keyboard-controller`, so check keyboard behavior in the real build. The nightly backup also needs the real build to test properly: Expo Go has its own database, and Android only runs background work for the installed app.

**Troubleshooting**
- *"Cannot find native module 'ExpoSQLite'"*: the app that opened the project does not have the SQLite part. Open the address in Expo Go itself, not in another app, and close any old dev server (a second server may be running on port 8081).
- *Phone cannot connect over Wi-Fi:* use the tunnel command.

## 13. Known issues and open items

**No open issues** from the code review of 2026-11-11. Its nine findings were fixed the same day (see the change log). In short:

| # | Was | Now |
| --- | --- | --- |
| 1 | Deleting a payment that came from a bank SMS left it marked "added", so the same payment could never be reviewed again | It goes back to Review payments |
| 2 | Editing or deleting money given or taken was not checked against money already received back or returned | Refused when it would leave money received back or returned too large (4.3) |
| 3 | The hidden Loans category could be suggested for expenses | Never suggested (4.9) |
| 4 | A split entered by hand did not flag its bank SMS as a possible duplicate | Compared by the split's total and by UPI reference (feature removed 2026-12-22) |
| 5 | Deleting a split's expense left the other people's parts | Deleting asks: only this one, or all parts (feature removed 2026-12-22) |
| 6 | A search could keep filtering with its box hidden | The box stays while it has text (4.2, 4.6) |
| 7 | A double space in a name made a second person | Names are saved with single spaces (4.3) |
| 8 | Restoring a backup older than schema version 4 lost the Loans category | Built-in categories are added on restore (4.10) |
| 9 | If Add all failed partway, there was no Undo | Undo is offered for what was added (4.9) |

A second round the same day fixed what was listed here as possible: Review details can no longer turn a bank payment around, Undo keeps an edited entry, the backup screen no longer claims a backup was saved, and shop accounts cannot go below zero.

**Full code review (2026-12-26):** five reviewers read every file (database, rules, detection and backup, screens, components) and found 47 issues plus cleanup. Fixed the same day:

| # | Was | Now |
| --- | --- | --- |
| 1 | Saves in one transaction ran with foreign keys off on the phone, so an entry could point at a deleted category (hidden from lists but counted in totals) | Foreign keys on (`withWriteTransaction`); old broken rows fixed in version 11 |
| 2 | A category made on the Review full card flipped back after the list reloaded | The card sends only your changes |
| 3 | Edit details dropped the category picked on the card | Passed to the form |
| 4 | Undo last restore could not bring back waiting payments | The safety copy keeps them |
| 5 | A failed restore replaced the safety copy | Kept only once a restore worked |
| 6 | Items taken at a shop could show as "you may have added this already" | Skipped |
| 7 | A saved payment from another bank account was flagged as a repeat | Same account rule as for bank messages |
| 8 | "Refund will be credited" and credit card bills were read as income | Not read as payments |
| 9 | An OTP message with "One-Time Password" was read as a payment | OTP codes are not payments |
| 10 | Undo of Add or Same kept the name it taught | Put back |
| 11 | The nightly backup deleted the day's file before writing the new one | Reads first, removes a half-written file |
| 12 | More said "All caught up" while loading, or when any tile could not load | Waits for the count; each line loads on its own |
| 13 | The ticket title said "Entry" with no name or category | "Payment made" or "Money received" |
| + | Backup files were written without waiting (SDK 58 `File.write` returns a promise), so the share sheet could open too early | Waits for the write |

Second round, the same day (the screen bugs):

| # | Was | Now |
| --- | --- | --- |
| 14 | Typing a name on a Review card closed the box after one letter | It stays open while you type |
| 15 | The keyboard covered the name box on lower Review cards | The list scrolls it above the keyboard |
| 16 | A fast double tap on Add showed "Something went wrong" | A second tap does nothing |
| 17 | After an action and a quick month change, the old month's list could show | Only the newest load shows |
| 18 | Filters: Min ₹ / Max ₹ hid **Show N entries** behind the keyboard | The body shrinks and scrolls (check on the phone) |
| 19 | The shop Add sheet said "Counted as spending today" with any date | "on the day picked" |
| 20 | Two shop payments on one day showed as "XYZ Tea (2)", like teas taken | "Payment to XYZ Tea (2)" |
| 21 | The Expenses card counted shop items the list leaves out | Counts what the list shows |
| 22 | The month grid reopened on the year browsed to last time | Opens on the year shown |
| 23 | "Already added or ignored" offered Try again, which always failed | "Already handled" with Go back |
| 24 | A shop payment could be dated before what it pays for | Refused, on that day or after |
| 25 | Old backups brought back double-spaced names | Tidied on restore |
| 26 | Renaming a person was two separate writes and renamed an expense's remembered name too | One step, people only |
| 27 | A bank account could be renamed to another's name | Refused |

Third round, the same day (detection):

| # | Was | Now |
| --- | --- | --- |
| 28 | Union Bank "Rs:500.00" was not read, and the phone's own filter dropped it | Read |
| 29 | "TEST PERSON sent you ₹500" with PhonePe in the title gave the name "PhonePe TEST PERSON" | Only the name |
| 30 | ICICI, HDFC and Axis messages lost the name or the UPI number | Read where each bank puts them; messages not read before are read again once |
| 31 | The phone dropped every payment message that mentions OTP, like Union Bank's "Never share OTP" footer | Only OTP messages are dropped (needs a new build) |
| 32 | A list notification (InboxStyle) posted again captured all its old lines again | Lines known by their text for 7 days (needs a new build) |
| 33 | A missed backup was caught up only when the app started | Also when you come back to the app |
| 34 | Two saves at once (two screens, the nightly backup) could fail with "database is locked" | Saves wait up to 5 seconds; one sync and one backup check at a time |

Fourth round, the same day (privacy, the owner picked 35 and 36):

| # | Was | Now |
| --- | --- | --- |
| 35 | Notifications from every app were read, so a chat like "Sent Rs 200 for the cab" could become a Review card | Only SMS and UPI apps; ones already waiting from other apps are ignored |
| 36 | Android's own backup sent the data, bank message text included, to Google | Off; your own backup files are the only copies |
| 37 | The phone's "seen" list kept the full text of the last 1000 payment messages | Short one-way codes |
| 38 | Unused permissions came with the app (draw over other apps, vibrate, storage) | Blocked |
| 39 | Each saved backup file stayed in the app's cache, and so did each picked file | Deleted an hour after sharing; a picked copy once read |

Items 35 to 38 need a new build.

Fifth round, the same day (speed):

| # | Was | Now |
| --- | --- | --- |
| 40 | The re-check of waiting payments ran on every Expenses visit, month tap and Review action, many queries while the database was locked for writing | Only after an entry or a bank payment changed (counted by the database, version 12), and it writes only what changed |
| 41 | History search read the database again on every letter typed | Once typing pauses |
| 42 | Typing on one Review card redrew every card | Only that card redraws |

Sixth round, the same day (looks and accessibility, the owner picked each option):

| # | Was | Now |
| --- | --- | --- |
| 43 | White numbers on the darker Reports calendar days (2.0 to 3.6:1) | Dark text on every day (4.65:1 or more) |
| 44 | The muted grey was 4.03:1 on the mint background | `#5E6D63`: 4.86:1 |
| 45 | TalkBack said only "Add", "Ignore" and "Details and more options" on every Review card | It names the payment: "Add, ₹250.00 paid to Raju Tea" |
| 46 | The "Payment detected" alert showed a white blob in the status bar | A one-color wallet with ₹ (needs a new build) |
| 47 | Back on a half-filled Add or Edit form threw it away | "Discard changes?" with Keep editing and Discard |

Seventh round, the same day (cleanup; on screen only one message changed):

| Was | Now |
| --- | --- |
| `startKind` worked out where a Review card starts, but the screen always passes its own start | Removed; the card falls back to Spent or Income |
| Props nobody passed: `Amount` bold, `DatePill` empty, `Chip` onLongPress and accessory, the sheet header icon, `ChoiceCell` style | Removed with their styles (amounts stay bold) |
| `findOpenPerson` and `BACKUP_EVERY_DAYS` exported but used only in their own file | No longer exported |
| The category icon lookup written twice; two weekday name lists | One lookup (`categoryDrawing`); one list in `utils/dates.js` |
| A minus amount went back in the amount box as "-2.-50" | "-1.50" |
| The backup's settings filter used LIKE, where "_" matches any letter and case is ignored | An exact prefix match |
| A category name that was too long said "Keep it under 30 characters", but 30 is allowed | "Use 30 characters or fewer." (the owner picked it; the limit stays 30) |

Kept as they are: the Ignore and Add buttons on Review cards (smaller than the shared `Button`, with a tick icon), and the two Filters buttons (the owner chose to keep the worded "Filters (2)" pill on History, where the row is often empty, and the round buttons on Expenses and Given & Taken). History later moved to the round button with its new design on 2026-12-28, and `FilterButton` was removed.

Every item from that review is now fixed.

**Checked on a phone (2026-11-15):** the build with the crash fix opens and runs. Features added after it (Day by day in Reports, the Source field, schema 8) pass automated tests and bundle, but need the next build to be checked on the phone. The automated tests do not cover how screens look or behave.

Other limits:
- Bank sender IDs and formats for most of the 39 banks follow common published formats and are **not verified** with real messages. Kotak debit and BoB messages still need real samples, and so do the Union Bank, ICICI, HDFC and Axis formats added on 2026-12-26.
- Parsing is regex based and will miss new formats (kept as "unrecognized").
- Card, ATM, AutoPay and IMPS formats added on 2026-12-28 follow common published formats and are **not verified** with real messages.
- Fakes are caught by wording and by a phone-number sender. A scam worded exactly like a bank message from a bank-like sender name can still get through; a real payment worded like an offer, with no account, reference or UPI ID, is skipped and has to be added by hand. Cashback from Google Pay or PhonePe is skipped on purpose (2026-12-26).
- The detection accuracy formats added on 2026-12-28 (refunds, reversals, balances, card bills, pre-debit notices, requests, account and name formats) come from the code review's made-up examples in common bank formats and are **not verified** with real messages. The phone's part (OTP and phone-number messages not kept, the stricter alert, catching up after a reconnect) is in build 1.0.1 (2026-12-29).
- Bank accounts cannot be deleted or merged yet; a wrong account made by an older reader stays on the list (planned, with design options first). A card's digits make their own account, so one bank account can show twice. The date written inside a message is not read (the notification time is used), and Hindi bank messages are not read.
- The Kotlin code cannot be compiled on this Windows machine (no Android SDK), so every Kotlin change is first compiled by a cloud build. The 2026-12-28 Kotlin changes (detection accuracy, and the notification access fallback) compiled in build 1.0.1 and were checked on a phone on 2026-12-29: a real UPI payment was detected and shown in Review.
- APKs opened from the browser are blocked by Google Play Protect (India, apps with notification access): install over adb, or after the Play release through the Internal testing track (12, `docs/PLAY_STORE.md`). The cause was found on 2026-12-29 from the facts (the same file installed over adb; no clash; space free); the phone's log of the failed try was already gone.
- Whether Google Drive shows in Android's folder picker for the automatic backup is not checked, so since 2026-12-29 the card says "a sync app" and names no app.
- **Waiting for the next build** (Android code, found in the 2026-12-29 review): the same ₹20 tea on two days can be missed in apps that post a list of messages in one notification; Hindi bank messages; several SMS joined in one notification. Until then the phone itself does not know the Hindi word for OTP (such a message waits in the phone's queue and is dropped when the app opens, never saved) and may still show "Payment detected" for an Amazon refund notice that Review then leaves out. Light system popups (`expo-system-ui`) also wait for that build, because a new native package would stop `npm run update`.
- The privacy policy and the Data safety answers are **drafts**: a person must review them, and the name RozPay (close to Razorpay) needs a trademark check, before the Play release.
- Android battery management can still stop the listener despite the reconnect logic.
- A typo in a name creates a separate person (the "Same person as...?" hint and Rename help).
- The backup file has no password.
- The app has no lock of its own (App lock was removed on 2026-12-22); anyone who can unlock the phone can open it.
- The nightly automatic backup runs when Android allows it, not at an exact minute; opening or coming back to the app catches up.
- No dark mode, no crash reporting (by design; the only network use is the update check). Accessibility labels exist on main controls (and name the payment on Review cards) but are not fully audited.
- `LICENSE` is still the Expo template's file and needs a decision.

## 14. Decisions

| Decision | Detail |
| --- | --- |
| Android only, JavaScript only | Required by the owner |
| Published on Google Play (2026-12-28) | So no SMS inbox reading (Play does not allow it for this kind of app); detection stays on notifications. App ID `com.personal.rozpay`, name RozPay (was Expense Tracker until 2026-12-28, the owner picked it) |
| The update check is declared on Play's Data safety form | The owner's pick on 2026-12-29 (over turning update checks off in the Play version): Device or other IDs and Crash logs, collected by Expo as a service provider, as Expo's guide says. Quick fixes keep working without a new build |
| Move to the Play version once, then test through Internal testing | The owner's pick on 2026-12-29 (over a separate app ID for test builds, or giving Play the EAS signing key): the RozPay APK and the Play version share an ID but not a signing key, so the move is backup, uninstall, install from Play, restore. Later test builds use Play's Internal testing, which installs over the Play version and is not blocked by Play Protect |
| RozPay is for adults (18 and over) | The owner's pick on 2026-12-29: the privacy policy says the same as the Play target audience |
| Updates by version (`appVersion`), not by fingerprint | Simple to follow and the same on Windows and the cloud build: raise the version with each build that changes native code. Kept on 2026-12-28 (the owner's pick, over switching to "fingerprint"), with a guard: `npm run update` compares the native fingerprint with the one saved by `npm run build` and stops when it changed under the same version |
| Restore stops if Undo cannot be kept | The owner's pick on 2026-12-28: the copy for Undo is written before anything is replaced; if it cannot be (a full phone), nothing is restored, over asking "Restore without Undo?" |
| A backup counts only after "Yes, saved" | The owner's pick on 2026-12-28: Android does not report whether the share sheet saved the file, so the app asks, over counting it and reminding again after a day |
| The alerts switch stays while Android blocks them | The owner's pick on 2026-12-28: alerts can always be turned off; the Fix is in How to fix. A refused permission leaves them off |
| Quiet days show on Detection and More | The owner's pick on 2026-12-28: "No bank message for 5 days" as the card title and "Quiet 5 days" on the tile, so they agree with "No SMS for 5 days" on Expenses |
| A database from a newer app is not opened | Old code could write into tables it does not know; the message asks to install the latest version, and nothing is deleted |
| Money given and taken is never spending or income | Kept in its own tab, with its own totals |
| Shop payments are not spending | The items already counted on the day taken; otherwise they would count twice |
| Shops kept apart | Shop entries are only on each shop's Statement (More > Shop accounts), not on Expenses or in History, at the owner's request on 2026-12-22. Items taken still count in Spent, with a note on Expenses and (since 2026-12-28) in History |
| History's Spent counts items taken at shops | The owner's pick on 2026-12-28 (option B, over listing shop items again or labeling Spent "without shops"): the same Spent as Expenses and Reports, rows still on each shop's page, a grey line "Includes ₹X from shops" under the card |
| Each purchase stays one transaction | Grouping repeat purchases is display only, so duplicate checks, edit and Undo keep working |
| Small spends feature removed | Grouping small purchases across shops, quick-add tiles and automatic adding of small UPI payments were built and then removed at the owner's request on 2026-11-11 |
| Import and export of statements (CSV) postponed | By the owner |
| Changes to look and wording are shown first | The owner picks from options before anything is applied |
| Nothing is committed for the owner | The owner decides when and where to commit |
| A delete or edit cannot make a person inconsistent | Money received back or returned may never be more than what there was to receive or return at that time. A person who was already inconsistent can still be edited when the change does not make it worse, so old data is never locked. Since 2026-12-28 new money back and combining people follow the same rule |
| Money back and shop checks follow the dates | The owner's pick on 2026-12-28: a money back dated before the money it returns says "... had no money to return to you on that day. Pick a later day." (wording option 1, matching the existing words); shop changes are checked day by day |
| A past-day shop payment is saved at 11:59 PM | The owner's pick on 2026-12-28 (over one minute after the day's last item): simple, and every item of that day counts before it |
| Day headers count like Spent | Money given or taken and shop payments are listed on a day but not added to its header, so a shop payment is not counted on top of the teas it pays for |
| Deleting a bank payment un-adds it | The payment returns to Review payments instead of staying marked as added |
| Payment detection reads only SMS and UPI apps | The owner's pick on 2026-12-26 (code review item 35), over skipping only chat and email apps: most private, but a payment app not on the list is not read |
| Wallet top-ups are not payments | The owner's pick on 2026-12-28: "₹500 added to Paytm Wallet" is your own money moving, like a move between your own accounts; spends from the wallet are counted instead, so nothing counts twice |
| Bank messages that are not payments are deleted after 90 days | The owner's pick on 2026-12-28: unreadable, ignored and duplicate messages; waiting and added payments, and the newest message, stay |
| An SMS from a saved contact needs a sign of a bank message | The owner's pick on 2026-12-28: an account number, a reference or a UPI ID, unless the sender is a bank-style ID or a bank name; otherwise it is kept as unreadable, not listed |
| The payment alert is stricter than Review | An alert only for a message with a money word and none of the "not a payment" rules, so an alert never leads to an empty Review; a payment with an offer line under it is listed without an alert |
| Android's own backup is off | The owner's pick on 2026-12-26 (item 36): Google keeps no copy; the nightly folder backup and Save backup file are the copies. A phone-to-phone copy can still move the data (Android 12+); on 2026-12-29 the owner picked to say so in the docs rather than block it with a build |
| Shop wording and edits | The owner's picks on 2026-12-29 (recommended options): a shop's first month says "Already due"; an account paid ahead (old data) says "₹500.00 paid ahead" in green; a shop entry hides the Paid to row and an item taken hides the mode pill |
| History tabs and empty tabs | The owner's picks on 2026-12-29: on a day opened from Reports, Paid leaves out shop payments (they stay under All); an empty tab says "Nothing under Received" with Show all; rows inside an open repeat group are a bit taller |
| Amazon refund notices and the payment mode | The owner's picks on 2026-12-29: an Amazon app refund or order notice with no account, card or UPI ID is not listed (the bank SMS brings the refund); a bank SMS with no UPI sign is Other. While building it, a 12-digit Ref / RRN / UTR number was also counted as a UPI sign, because HDFC UPI messages often do not say "UPI" |
| Automatic backup folder tip | The owner's pick on 2026-12-29: "Pick a folder that a sync app keeps in sync" in place of naming Google Drive, which was not checked |
| App kept to the core features | Removed at the owner's request on 2026-12-22 to keep the app simple: Budgets, Repeating entries, App lock, Reminders (with the Return by date and Overdue text), Templates, Split payment and the Payment detection extras. Old data is kept, not migrated: split entries stay as normal entries, and the tables of removed features stay so old backups still restore |

Ideas not built (put on hold by the owner): CSV export; "Add" inside the payment alert; dark mode; a password on the backup file.

## 15. Change log

| Date | Change |
| --- | --- |
| 2026-10-25 | Phase 1 (basic app) verified on device; Phase 2 (faster entry) built |
| 2026-10-27 | Phase 3: UPI notification detection, parser, review list, accounts, income; verified for Kotak credit and BOI debit |
| 2026-10-28 | Fixes for missed payments, friendlier review list; money given and taken added |
| 2026-10-30 to 10-31 | UI simplification; wording rules; separate Expenses and Given & Taken tabs; swipe rows; Given & Taken tools (pending time, sort, remind, rename, combine); person page redesign |
| 2026-11-01 | Svg icons and tab icons; Filters bottom sheet; form redesign (icons, More details card); month selector; Reports redesign |
| 2026-11-02 | Review card laid out like the form; today totals and count pills on tiles; Reports ring chart |
| 2026-11-04 | Repeat purchases share a row; split payment; remembered names; return by date; month grid; faster lists; backup and restore; Reports "total on top" layout; keyboard fix; to-do card on Expenses |
| 2026-11-11 | Audit fixes (return by from an old round, remembered names on rename and edit); shop accounts (schema 6) and their redesign; small spends built then removed; More tab redesigned ("Review first"); this documentation |
| 2026-11-11 | Fixed the nine gaps from the code review: deleting a bank payment returns it to Review; editing or deleting money given or taken is checked against money received back; Loans never suggested for expenses; split payments compared by total for duplicates and deleted as a whole on request; search boxes stay while they have text; names saved with single spaces; old backups restore the built-in categories; Add all keeps Undo when it stops partway (113 tests) |
| 2026-11-11 | Second round of fixes: shop accounts cannot go below zero and can be edited or removed; a date can be picked when adding or paying at a shop; Review details keeps the bank payment's direction; Undo keeps an edited entry; split parts share date and payment details on edit; a copy is kept before a restore, with "Undo last restore"; reminders on Expenses for a quiet bank SMS reader and an old backup; old names with extra spaces joined (schema 7); Expo patch updates (118 tests) |
| 2026-11-13 | App lock with the phone's own unlock (locks after 1 minute away); automatic daily backup to a folder you pick, around midnight when Android allows, caught up on the next open, newest 7 files kept; this phone's settings kept out of backups (122 tests) |
| 2026-11-13 | npm scripts cut from 11 to 5: `start` (Expo Go over a tunnel), `test`, `format`, `check`, `build`. Rare commands are listed in section 12 instead |
| 2026-11-13 | Code cleanup, nothing on screen changed: components sorted into basics, icons, form, rows, sections and wrappers; routes renamed (`person/[name]`, `shops/`, `payment-detection`, `bank-accounts`); large files split (database code, the form, the person and shop screens, Review payments); plain-English names and shorter comments everywhere; repeated pieces shared (icons, search bar, totals line, bottom sheet, date pill, shop form, error and question helpers); faster loading (Expenses tab, shop list and statement, review from a bank payment, automatic backup settings, History while typing); test files named by topic (128 tests) |
| 2026-11-13 | New shop account hint now says "Pending amount at the shop today..." instead of a sentence with "owe" (wording rule, section 3) |
| 2026-11-13 | App icon (white wallet with ₹ on the app teal, picked from 6 designs) and a teal splash screen that stays until the database is open, then fades out |
| 2026-11-13 | Fixed: the app closed with "keeps stopping" on open. The crash log (adb) showed Android's background work library (used by the nightly backup) missing a part that the release build's code shrinking (R8, on by default in SDK 58) had removed. Keep rules added through `expo-build-properties`. Expo packages also updated to matching patch versions |
| 2026-11-13 | Reports: "Day by day" calendar (picked design 4 of 5) for Spent, Received, Given and Taken per day, behind a Month | Day by day switch (129 tests) |
| 2026-11-13 | Source field on the form (More details), filled in for detected payments as app and bank; schema 8 fills it in for payments already added (131 tests) |
| 2026-11-15 | Reports "Day by day": **See entries ›** on a tapped day opens History for that day with every kind of entry, shown by a removable "Showing Mon, 3 Nov" chip (133 tests) |
| 2026-11-15 | Budgets (monthly limits, rings on Expenses) and repeating entries (setup in More, "Repeating this month" card on Expenses, matched bank payments on Review); schema 9; preview screen removed (145 tests) |
| 2026-11-15 | Return by reminders: notifications at 9 AM the day before and on the day (More > Reminders), overdue lines in the Expenses to-do card (153 tests). Needs a new build: native package `expo-notifications` |
| 2026-11-15 | Categories & templates (rename, hide, merge, delete; edit templates), the double-entry check on Save and on Review, and a Year view in Reports (schema 10, 176 tests) |
| 2026-11-30 | Add / Edit: all six kinds from anywhere (picked design 3): Paid \| Received, then What is it? (Expense, I gave, Returned / Income, I took, Received back). Returned and Received back typed by hand offer only the people with money open, with what is left. A bank payment shows only What is it?; a shop purchase now shows its type as text. Temporary preview removed |
| 2026-12-23 | **New Add / Edit form** (tried on a practice screen, then approved): two white cards. (1) The amount with Type, Payment mode and Date pills on one line; the Type sheet has rows with a colored icon and a short hint (Money out: Spent, Gave, Paid back / Money in: Received, Took, Got back; "Received" instead of "Income" on the form). (2) Category icons or the person (From / To for money back), What for?, and **More details (N added) ›** opening rows with icons (Paid to, Bank, Time, UPI ref no., Note). Source is no longer on the form, but a detected payment still fills it in. Shorter wording: titles Gave Money, Took Money, Got Money Back, Paid Money Back, notes like "Not spending. Adds to Money to receive.", "Payment mode" instead of "Paid by". Long text fits (names wrap, long amounts use smaller digits). Removed: the Paid \| Received switch, the separate Details and More details cards (MoreDetailsCard, DetailLine), SIDE_CHOICES and KIND_CHOICES, the practice screen and its More row. Saving, checks and data are unchanged (157 tests) |
| 2026-12-23 | **Try new Expenses tab** (temporary, More): the Expenses tab in the "dark hero card" style to try before it replaces the real one. A dark green card on top: the month and how many entries, then **Spent** (red arrow) and **Received** (green arrow) side by side, each with its amount and today's total, and **+ Expense** / **+ Income** buttons. The to-do card becomes a row of pills (3 to review, No SMS for N days, 2 need a purpose, Backup due). All / Paid / Received chips with counts, a search button and a filter button with a count. A new Filters sheet (practice only; History and Given & Taken keep theirs): a dark green header with "Filters", how many are on, **Reset**, and each filter that is on as a chip with × to remove it; below on mint, Sort by as two tiles (Latest, Largest), then Category, Payment mode and Bank as icon tiles (4 a row) that turn green with a ✓ when picked, Amount as range tiles plus Min / Max, and a **Show N entries** button. CategoryIcon now exports each category's drawing. The list is grouped by day (Today, Yesterday, dates) with each day's money out and in; Largest sort shows one list without days. Real entries: adding and editing are real, deleting is off there. Review now uses the same day grouping (`groupByDay` in `src/domain/dayGroups.js`), and icons.js has a search icon (159 tests) |
| 2026-12-23 | **Try new Expenses tab, round 2** (practice only): (1) **Filters with a side menu**, like shopping apps: Sort by, Category, Payment mode, Bank (only with banks saved) and Amount on the left, a green dot on each that is on; the right side lists only that group's choices as rows with an icon and a round check (tap again to clear). Amount: Any amount, the four ranges, then Min / Max boxes. The sheet keeps one height while you switch groups. The tile sheet with a dark header and an amount slider with bars was tried and dropped. Styled further: the left menu has an icon over each name (Sort, Category, Mode, Bank, Amount) and the open one sits on a mint pill; choices are white cards with an icon, the name and **how many entries each would show** (keeping the other filters, the tab and the search; 0 is faded); a picked card turns mint with a green outline and a ✓; the right side fades in when you switch groups; the Show button pops when its number changes and says "No entries match" at 0 (`src/domain/filterCounts.js`; icons.js has grid and rupee icons). (2) **New popup look**: sheets get a white header with an optional icon, a round ✕ and a mint body (StyledSheet); try it with **Try a sheet** on the practice screen; nothing is changed. (3) **Drawings instead of plain text** when the list is empty: a wallet for "Nothing here yet", a magnifier for "No matches" (with Clear filters / Clear search) and a cloud for "Could not load" (Illustration). icons.js has a trash icon (162 tests) |
| 2026-12-23 | **New popups everywhere** (real app): every question, error and note is now the app's own card in place of the plain Android dialog: white, an icon in a colored ring (red bin for delete and remove, amber ⚠ for problems, green ⓘ otherwise), centered text, two buttons side by side. Same buttons, answers and actions as before; Back or a tap outside counts as Cancel; several at once show one after another. "Delete this entry?" shows the entry as a receipt ticket (icon, big signed amount, name or purpose in 2 lines at most, tear line, date and payment mode chips, zigzag edge) in place of one long line of text, and Delete has a bin icon. New `AppDialog`, `EntryTicket` and `DialogHost` in `components/basics/`, `utils/dialogQueue.js`, and `showNotice` / `showProblem` in `utils/notify.js`; the 16 direct `Alert.alert` calls now use them. icons.js has a warning icon. Toasts are unchanged (165 tests) |
| 2026-12-23 | Swipe to edit or delete removed from every list (Expenses, History, shop pages, a person's statement) with its tips. Tap a row to edit, long-press to delete (with the confirm question). Given & Taken keeps its swipe to record money back. `editDeleteActions` removed |
| 2026-12-23 | **New Expenses tab** (tried on a practice screen, then approved): the dark green totals card with + Expense / + Income, to-do pills, All / Paid / Received chips with round Search and Filters buttons, the side menu Filters with counts, the list grouped by day with each day's totals, and drawings on empty and error states. Delete works again (long press, receipt question). The parts moved out of the practice folder: HeroCard, TodoPills and SideFilterSheet to `components/sections/`, StyledSheet and Illustration to `components/basics/`. Removed: the practice screen, its More row and route, the `expensesPreview` folder, and `TodoCard` (the old to-do card). Data and totals are unchanged (165 tests) |
| 2026-12-23 | **New look in the rest of the app** (Part B of the Expenses rollout): (1) every sheet that slides up has the white header with a round ✕ (`SheetHeader`, shared by `BottomSheet` and `StyledSheet`; bodies unchanged). (2) Every empty and error screen shows a drawing (wallet, magnifier or cloud) with its words; `IllustratedState` folded into `EmptyState` / `ErrorState`. (3) History and Given & Taken use the side menu Filters (no counts there); `SideFilterSheet` now takes each screen's groups (`pickOneGroup`, `paymentGroups`, `amountGroup`, `ChoiceCard`). History sort reads "Newest first" / "Oldest first". Removed: `FilterSheet.js` (`NO_FILTERS` and `countFilters` moved to `domain/filterCounts.js`, `FilterButton` to `SearchFilterBar.js`). Data and filtering are unchanged (166 tests) |
| 2026-12-23 | **Try new Given & Taken tab** (temporary, More): the Given & Taken tab in the new style, to try before it replaces the real one. The dark green card on top ("8 people · 5 open", **To receive** and **To return** with "Given today" / "Taken today" lines, **+ Gave money** / **+ Took money**). Given / Taken chips with counts and round Search and Filters buttons (same side menu Filters). Each open person (only what you need at a glance; every detail is on the person page): initials, name, "Open 4 days", the amount still open with its label (**To receive** in green or **To return** in red) and a small round ↩ button at the end of the row (Got back, or Paid back for money taken) that opens the form with the name and amount filled in, in place of the swipe. Settled people in their own short card at the end ("✓ Settled in 12 days"). Shared changes with no change on screen: `HeroCard` takes two halves and two buttons (Expenses passes Spent / Received), the round button moved to `basics/RoundIconButton.js`, and `backShare` in `domain/people.js` (how much came back, used by the person page ring). The real Given & Taken tab is unchanged (167 tests) |
| 2026-12-23 | **New Given & Taken tab** (tried on a practice screen, then approved): the dark green card (To receive, To return, today's lines, + Gave money / + Took money), Given / Taken chips with round Search and Filters buttons, people with money open as short rows (name, "Open 4 days", the amount left labeled To receive or To return, a round ↩ button to record money back), settled people in their own card ("✓ Settled in 12 days"). Rounds on the practice screen: a progress bar and three labeled numbers were tried and moved off the list (the person page has the details); the money back button went from a text button to a round ↩ at the end of the row. Removed: the swipe and its tip, the practice screen, its More row and route, `PersonBalanceRow`, `SwipeableRow`, `TotalTile`, `StatusIcon`, `SearchFilterBar` (History's Filters button is now `sections/FilterButton.js`) and `balanceParts`. Balances, filters and the money back form are unchanged (167 tests) |
| 2026-12-23 | **Try new person page** (temporary, More): the person page in the new style, with real data and a row of names to pick who to show. A dark green card (name, status and since when, ✎, the amount still open, a bar with how much came back, Gave \| Got back \| Open for, and "Also took ₹3,000" when money went both ways), one big **↩ Got back** button with the amount plus Remind / Gave more / Took more pills, and a History timeline (oldest first; after "make it look cool and stylish", picked "Icon badges": round arrow badges on the line, the type in bold, what was left in a small pill; then "Everything, always" with chips and a note box; that looked too busy, unbalanced and hard to read, so it became "Labeled rows": what was left under the amount on the right, then Purpose, Payment, Ref no. and Note as plain labeled rows, one unbroken line between the badges). New `personFigures` in `domain/people.js` and a `short` word on each money given and taken type in `entryTypes.js`; `HeroCard` shares its arrow (`WayArrow`); the money out / in arrow drawings, copied in HeroCard and the form's TypeRow, are now `ICONS.arrowOut` / `ICONS.arrowIn` in icons.js. The real person page is unchanged (168 tests) |
| 2026-12-23 | **New person page** (tried on a practice screen, then approved): the dark green card (name, status and since when, ✎ to rename, the amount still open, a bar with how much came back, Gave \| Got back \| Open for, "Also took ₹3,000" when money went both ways), one big **↩ Got back** / **Paid back** button with the amount and Remind / Gave more / Took more pills, and the History timeline (oldest first, round arrow badges on one line, what was left under each amount, then Purpose, Payment, Ref no. and Note as labeled rows). Rename, combine, Remind, the money back form, edit and delete work as before. Moved to `components/sections/`: `PersonHero`, `PersonActions`, `PersonTimeline`. Removed: the practice screen, its More row and route, `PersonSummaryCard` (the ring), `PersonStatementRow` (the table), `PersonIcon`, the round action buttons, `personSummary` and `remainingText` (no longer used) and its test lines (168 tests) |
| 2026-12-24 | **Try mint top cards** (temporary, More): the near-black top card felt heavy next to the white and mint screens (it stands out from the page at 14 : 1, white cards at 1.1 : 1, and small light text on dark can look blurry), so the owner picked a soft mint card. Practice screen with real numbers: the Expenses card, the Given & Taken card and the person card with its buttons on mint (`primarySoft`, a thin green edge, a soft shadow): dark and forest green words (never grey, which is under 4.5 : 1 on mint), red and green amounts, white circles behind the arrows, initials and ✎, a white bar with a green fill, the first button solid green and the second white. Selected chips are forest green in place of near-black. A temporary `light` option on `HeroCard`, `WayArrow`, `PersonHero` and `Chip` draws it; the real screens are unchanged (168 tests) |
| 2026-12-24 | **Mint top cards** (tried on a practice screen, then approved): the top card on Expenses, Given & Taken and the person page is soft mint in place of near-black (`primarySoft`, a thin green edge `MINT_LINE`, a soft shadow): dark and forest green words, red and green amounts, white circles behind the arrows, initials and ✎, a white bar with a forest green fill, the first button forest green and the second white. Selected chips everywhere are forest green in place of near-black. Near-black (`colors.dark`) is left only on the Undo bar and a detail in the drawings. Removed: the practice screen, its More row and route, the temporary `light` option, and the dark card colors (`OUT_ON_DARK` and the see-through white fills). Data and actions are unchanged (168 tests) |
| 2026-12-24 | **Try new Reports** (temporary, More): Reports in the same style as the other tabs (picked: mint card with Spent \| Received, bars per category, all three views). Month / Days / Year chips; Month: the mint card with the change from last month under Spent and the payment count under Received, Where it went as category bars (icon, amount, share bar, "34% · 6 expenses") in place of the ring and legend, Given & Taken lines with round arrows; Days: kind chips and the total on a mint card; Year: a mint card with the bars, then the month lines in a white card. Shared changes with no change on screen: `MINT_CARD` (the mint card style) shared by HeroCard and PersonHero, `tint` moved to `utils/colors.js`, `entriesText` / `kindTotal` exported from DayCalendar, `Bar` / `MonthLine` / `monthName` exported from YearReport (`MonthLine` can leave out its top line). The real Reports tab is unchanged (168 tests) |
| 2026-12-24 | **Try new Reports, round 2** (practice only), after "make it more cool, stylish and readable at a glance": the Month card became one story (picked "One-line story + split bar"): "You spent ₹12,450.00", the change from last month, one bar split by category with the top three named, Received and Saved (or Overspent) side by side. Where it went shows the five biggest categories with **Show all N categories** for the rest (picked "Top 5 + Show all"), and its small text is bigger (11 to 13px). The Spent \| Received `HeroCard` is no longer used on Reports, so its optional buttons and colored last line were taken back out. The real Reports tab is unchanged (168 tests) |
| 2026-12-24 | **Try new Reports, round 3** (practice only), after "make Days more powerful, stylish and meaningful": picked Quick facts, Weekday pattern, Week by week, Day's entries on tap and the Refined heat calendar. The mint card adds **Per day**, **Biggest day** and **No-spend** days (days up to today only). A refined calendar: today in a forest green circle, days ahead faded and not tappable, the tapped day outlined in forest green, a hint and a Less to More scale. Tapping a day shows its entries under the calendar (up to five, then See all in History). New **By weekday** bars ("You spend most on Saturdays") and **Week by week** lines. New `src/domain/dayStats.js` with tests; `compactINR` exported from DayCalendar. The real Reports tab is unchanged (171 tests) |
| 2026-12-24 | **New Reports** (tried on a practice screen over three rounds, then approved): Month / Days / Year as forest green chips. Month: the mint story card (You spent, the change from last month, a bar split by category with the top three, Received and Saved or Overspent), Where it went as bars (top 5, then Show all) and Given & Taken with round arrows. Days: the mint card with Per day, Biggest day and No-spend days, the heat calendar (today circled, days ahead faded, the tapped day outlined, a Less to More scale), the tapped day's entries, By weekday and Week by week. Year: the mint card with the bars, then the month lines. Moved to `components/sections/`: `MonthStoryCard`, `CategoryBars` (now also `shortPercent` and `categorySlices`, the old ring's slices), `DayTotalCard`, `HeatCalendar` (now also the day kinds), `DayEntriesCard`, `WeekdayPattern`, `WeekByWeek`; the year cards became `YearReport`. Removed: the practice screen, its More row and route, the ring drawing (`CategoryRing.js`), the old calendar with its day detail (`DayCalendar.js`), the old year card, and Reports data no screen read (weekly totals and `getWeeksOfMonth`, the highest expense, the average and `averagePaise`, the percent change, the received count) with their test lines (170 tests) |
| 2026-12-25 | **Try new More** (temporary, More): the More tab as a tile grid (picked "Tile grid"), to try before it replaces the real one. The mint Review card on top ("3 payments to review", "Detected automatically" and a **Review now** button, or "All caught up" with ›), then six white tiles, two a row, each with an icon, a short name and a live line: History (Search past entries), Shop accounts ("₹1,200 due", "Nothing due", "No shops yet"), Bank accounts ("3 accounts"), Detection ("✓ Working" in green or "⚠ Needs 2 fixes" in amber), Backup ("Saved 2 days ago", or "⚠ Backup due" in amber after 7 days), Categories ("14 in use"). Until the numbers load (or if they cannot), each tile shows a plain description, so the menu always works. Shared changes with no change on screen: the backup due rule moved from the Expenses tab to `isBackupDue` in `domain/autoBackupSchedule.js`, and reading the detection settings from Android moved from Payment detection to `readDetectionSettings` in `services/detection.js`. New `src/domain/moreLines.js` with tests. The real More tab is unchanged (174 tests) |
| 2026-12-25 | **New More tab** (tried on a practice screen, then approved): the mint Review card on top (Review now while payments wait, All caught up otherwise), then six white tiles, two a row, each with a live line: History, Shop accounts (what is due), Bank accounts (how many), Detection (Working, or how many fixes in amber), Backup (how long ago, or Backup due in amber), Categories (how many in use). The tile names are shorter ("Detection", "Backup"); the screens they open keep their titles. Moved to `components/sections/`: `MoreTiles` (`ReviewCard`, `MoreTile`). Removed: the practice screen, its More row and route, the `morePreview` folder, the old list of rows, and the `ListRow` options only the old More tab used (icon, grey icon, count badge, spoken label, `LIST_ROW_ICON_SIZE`); the shop list still uses `ListRow` as before (174 tests) |
| 2026-12-26 | **Try new Review** (temporary, a full-width tile under the More grid): Review payments in the new style (picked "Mint card + slim cards"), to try before it replaces the real one. Real payments: Add, Ignore, Add ready and Undo work as on the real screen. The mint card on top: "5 payments to review · 2 need a look", **Paid** and **Received** with their totals and how many payments each, and **+ Add 3 ready** (or **Add all 5**; no button when none is ready). Each day shows its money out and in, as on Expenses. Slim cards: the same head (category icon to change it, name, time, amount, ⓘ), small equal pills for what it was (Spent, Gave, Paid back, Shop / Received, Took, Got back) in place of the big round buttons, "may be a repeat" and "you may have added this already" in an amber box with ⚠, then Ignore and ✓ Add on one row. The ⓘ full card was tried in four looks on the phone (Ticket, Mint, Compact, Big amount) and **Ticket** was picked: the payment as the torn mint receipt of "Delete this entry?" (category icon, amount, "Paid to Amazon", date and UPI chips; it follows the picks), "Found in Notification" under it, "What was it?" as equal pills, the category as one row "(icon) Shopping, Change ▾" that opens every category four a row with + New (picked after "the category section looks too large"; it starts open when no category is picked, and closes when one is picked; after "make the category options more correct and stylish" the open list shows full names in place of the first word, ordered by `orderCategories` in `src/domain/categoryOrder.js`: the picked one first, then the recently used, then A to Z, with Income last for money paid and right after the picked one for money received; nothing is left out. Chips, Cards and Tiles were tried and none was liked, so four new styles are tried with a "Practice style" switch above the category: **Dropdown** (a field "(icon) Shopping ▾" that opens a list of every category under it, the picked one mint with ✓, + New category last), **Suggestions** (four suggestion tiles always in view, the picked one forest green, and **All categories ›** opening a list with search, Recent then All), **Colorful** (every category in its own soft color, four a row, the picked one with a forest green ring and ✓) and **Add form** (the same sideways row as the Add / Edit form, in the new order). The order is fixed when the card opens, so choices do not jump when one is tapped), the main Add button, Ignore and Edit details side by side, and Bank message. When nothing is waiting, the practice screen shows four made-up sample payments (two ready, one that may be a repeat, one that may be an entry typed already) so the look can be tried; their buttons save nothing and say so. Shared changes with no change on screen: the Expenses day title with its totals is now `sections/DayHeader.js`, and `HeroCard` takes one button or none, and a button can be greyed out while something runs. The real Review screen is unchanged (177 tests) |
| 2026-12-26 | **New Review payments** (tried on a practice screen over several rounds, then approved): the mint card on top ("5 payments to review · 2 need a look", Paid and Received with their counts, + Add 3 ready), each day with its money out and in, slim cards (small equal pills for what it was, an amber ⚠ box when something needs a look, Ignore and ✓ Add on one row), and the ⓘ full card as the receipt ticket (picked from four looks tried on the phone: Ticket, Mint, Compact, Big amount) with "What was it?" pills, the category as a dropdown (picked after Chips, Cards and Tiles, then Dropdown, Suggestions, Colorful and the Add form row were tried; full names, the picked one first, then recently used, Income last for money paid, `orderCategories` with tests), the main Add button, Ignore and Edit details side by side, and Bank message. Adding, checks, Add all, Undo and the repeat notes work as before. Moved to their places: `EqualPills` to `components/basics/`, `CategoryDropdown` to `components/sections/`, the slim card is now `WaitingPaymentCard` and the ticket card `DetectedPaymentCard`. Removed: the practice screen with its sample payments, the `reviewPreview` folder, the Try new Review tile and route, the big round type buttons, the old choice bar and info lines of the full card, `LineIcon` (no longer used) and the `small` option of `SegmentedControl` (only the old full card used it) (177 tests) |
| 2026-12-26 | **Full code review fixes** (the first 13 of 47 findings, see section 13): saves in one transaction now have foreign keys on (`src/db/writeTransaction.js`), and version 11 fixes rows older versions left pointing at deleted rows; restore repairs such rows in a file; the Review card keeps a category made on the full card; Edit details keeps the picked category; Undo of a restore brings back waiting payments, and a failed restore keeps the old safety copy; Undo of Add or Same puts the remembered name back; shop items are never "added already"; a payment from another account is not a repeat; refunds on the way, credit card bills and OTP codes are not read as payments; the nightly backup reads first and removes a half-written file; backup files are fully written before sharing; More never says "All caught up" by mistake; the ticket title says "Payment made" or "Money received" instead of "Entry". The test database now runs transactions with foreign keys off, like a phone (189 tests) |
| 2026-12-26 | **Screen bug fixes** (second round of the code review, items 14 to 27, see section 13): the name box on a Review card stays open while you type; the Review list scrolls it above the keyboard; a second tap on Add does nothing; only the newest load shows (no old month under a new one); the Filters body shrinks with the keyboard; the shop Add note says "on the day picked"; shop payments grouped say "Payment to"; the Expenses card counts what its list shows; the month grid opens on the year shown; "Already handled" with Go back; a shop payment cannot be dated before what it pays for; old backups get double-spaced names tidied; renaming a person is one step and leaves an expense's remembered name alone; bank account names must differ (195 tests) |
| 2026-12-26 | **Detection fixes** (third round of the code review, items 28 to 34, see section 13): Union Bank "Rs:" amounts are read; "NAME sent you" no longer takes in the app's name; names and UPI numbers in more ICICI, HDFC and Axis formats (`PARSER_VERSION` 2, so messages not read before are read again once); the phone keeps payment messages with a "Never share OTP" footer and reads "Rs:" amounts; a list notification posted again does not capture its old lines again; a missed backup is caught up when you come back to the app; saves wait for each other (busy wait, `BEGIN IMMEDIATE`), and only one sync and one backup check run at a time. Needs a new build for the phone's filter and the list lines (205 tests) |
| 2026-12-26 | **Privacy fixes** (fourth round of the code review, items 35 to 39, see section 13; 35 and 36 picked by the owner): payment detection reads only SMS and UPI apps (`isPaymentSourceApp`, `SOURCE_APPS` in the listener), and messages from other apps already waiting are ignored; Android's own backup is off (`allowBackup: false`); the phone's "seen" list keeps short one-way codes, not message text; unused permissions are blocked (`blockedPermissions`); backup files made for sharing are deleted an hour later and a picked file's copy once read (`clearOldShareCopies`). Truecaller is no longer a separate rule: it is not on the list. Needs a new build (208 tests) |
| 2026-12-26 | **Speed fixes** (fifth round of the code review, items 40 to 42, see section 13): schema version 12 adds `recheck_state`, a change counter the database raises by triggers, so waiting payments are re-checked only after an entry or a bank payment changed (not on every Expenses visit and month tap), and only changed rows are written; History search and the Min / Max boxes read the database once typing pauses (`useSettledValue`); typing on one Review card no longer redraws the others (`memo` with `sameCard`, `useStableCallback`, a fixed empty shop list, day groups made once per load). Nothing changes on screen (211 tests) |
| 2026-12-26 | **Looks and accessibility fixes** (sixth round of the code review, items 43 to 47, see section 13; the owner picked each option): dark numbers on every Reports calendar day (white only on today's circle); the muted grey a step darker (`#5E6D63`, 4.86:1 on mint); TalkBack names the payment on each Review card button (`spokenPayment`); the "Payment detected" alert uses a one-color wallet and ₹ icon (`ic_stat_payment_detected.xml`, needs a new build); Back on a changed Add or Edit form asks "Discard changes?" (`usePreventRemove`, `hasFormChanges`) (215 tests) |
| 2026-12-26 | **Cleanup** (seventh and last round of the code review, see section 13; on screen only one message changed): removed `startKind` and props nobody passed (`Amount` bold, `DatePill` empty, `Chip` onLongPress and accessory, the sheet header icon, `ChoiceCell` style); `findOpenPerson` and `BACKUP_EVERY_DAYS` no longer exported; one category icon lookup; one weekday name list (`WEEKDAY_NAMES` moved to `utils/dates.js`); `paiseToInputString` keeps a minus sign right; the backup's settings filter matches `device_` exactly; a category name that is too long now says "Use 30 characters or fewer." (the owner picked it; History keeps its worded Filters button, also the owner's pick). Docs: the Review card pills say Income, not Received (217 tests) |
| 2026-12-26 | **Fake messages are not payments** (after the owner got "Payment detected" for fake SMS and notifications): offers, prizes, loans, cashback and scams (`OFFER_OR_SCAM_SOURCE`) and messages whose sender is a phone number (`isPhoneNumber`) are no longer read as payments. The phone's "Payment detected" alert now follows the same rules as Review (`isWorthAlert` in `PaymentNotificationListenerService.kt`, needs a new build); such messages are still kept, just not alerted. `PARSER_VERSION` 3, so fakes already waiting leave Review once. Cashback is skipped on purpose (add it by hand). New `tests/fakeMessages.test.js` (222 tests) |
| 2026-12-28 | **Stronger payment detection** (Phase A of the production plan): card spends keep the shop and the card's last 4 digits (HDFC, ICICI, Axis formats); AutoPay and mandates that ran are read; ATM withdrawals are read as Spent named "ATM withdrawal" with mode Cash (picked by the owner); IMPS sender names; "by Rs500" no longer becomes a name; a loan account is passed over for your own. Entries from bank messages get their real payment mode (Card, Cash, Other or UPI, `findPaymentMethod`) instead of always UPI. A move between your own accounts gets an amber note on both Review cards ("Looks like money moved to your ... If so, tap Ignore.", picked by the owner), is left out of Add all, and Add asks first. The phone keeps messages with the new money words (needs a new build). `PARSER_VERSION` 4. New `tests/detectionPower.test.js` (227 tests) |
| 2026-12-28 | **Production setup** (Phase B, for Google Play): the 14 Expo packages updated to the SDK 58 versions (`expo-doctor` 20/20); over-the-air updates (`expo-updates`, `appVersion` runtime, `preview` and `production` channels); a production profile that builds a Play app bundle with `autoIncrement`; the icon and splash in forest green `#1E6B3A`; a "Something went wrong" crash screen with Try again (`AppErrorBoundary`); a "Read payment notifications?" popup before notification access; app ID `com.personal.expensetracker` (installs as a new app, move data by backup). New `docs/PRIVACY_POLICY.md` (draft for review) and `docs/PLAY_STORE.md`. Needs a new build (227 tests) |
| 2026-12-28 | **Renamed to RozPay** (the owner picked the name): the name under the icon and on Google Play (`name` in app.json), the label in Android's notification access list ("RozPay payment detection", needs a new build), the Payment detection steps and messages, the README, this document, the privacy policy draft and the Play checklist. The app ID became `com.personal.rozpay` to match (it was `com.personal.expensetracker` for a few hours and never uploaded). The EAS project name (`slug`) and the link scheme stay as they are (227 tests) |
| 2026-12-28 | **New History design** (Phase C, round 1; tried on a practice screen, the owner picked "a mix of Summary card and Search bar", then "Mix 2"): a search box with a round Filters button (badge with the count) on one line, the month arrows (or an "All months ✕" / "Showing Mon, 3 Nov ✕" chip in their place), the mint card with Spent and Received for the whole view, **All / Paid / Received** tabs that narrow only the list (filtered on the phone), and one white card per day whose title and totals stay on top while scrolling. The summary line and the worded Filters pill left History; `FilterButton` removed. Nothing else changed: search, Filters, links from Expenses and Reports, the day view and long-press delete work as before (227 tests) |
| 2026-12-28 | **New Payment detection design** (Phase C, round 2; tried on a practice screen with sample states, the owner picked "Tiles"): a mint card with the headline, the last bank message and the Review button inside; Access and Battery as two tiles ("On" or "Off, tap to fix"); Payment alerts as a row with its switch; a **How to fix** card with a Fix button and the steps for each problem (the owner picked the Fix button there, so the steps keep their words). A tile does what its Fix does; Access that is already on opens the list without the popup. `DetectionHealthCard` became `DetectionHealth`; the setup lines gained a `short` word and `tileLine` (228 tests) |
| 2026-12-28 | **New Shop accounts design** (Phase C, round 3; tried on a practice screen, the owner picked "Quick add"): the list has a mint card with the number of shops, the total due and **+ New shop account**, then one card per shop with **+ ₹40** and **Pay** right on the list (no need to open the shop). The Statement page has the mint card (name, ✎ for Edit account, due, breakdown, + ₹40 and Pay) and every month open like a passbook (month title and due, three small figures, the entries), no more folding rows. `ShopTotalCard` and `ShopQuickCard` added, `ShopAccountHeader` and `ShopMonthSection` redrawn; the "Edit account" link became ✎; `ListRow` removed (nothing used it). How amounts are counted did not change (228 tests) |
| 2026-12-28 | **New Backup design** (Phase C, round 4; tried on a practice screen with sample states, the owner picked "Tiles"): a mint card on top says "Your data is backed up", "Backup due" or "No backup yet" with the last backup time and how many entries the phone has (`BackupStatusCard`, rule `backupStatus`); **Save backup** and **Restore** are two tiles ("Saving..." while it runs, greyed out while busy; `MoreTile` gained `disabled`); a soft amber "Restored the wrong file?" card with **Undo last restore** shows only after a restore; the Automatic backup card is unchanged. Saving, restoring and undo work as before (229 tests) |
| 2026-12-28 | **New Bank accounts design** (Phase C, round 5; tried on a practice screen, the owner picked "Tiles"): a mint card with how many accounts and **+ Add account**, the accounts as tiles two a row (name and "••1234"), a dashed **Add account** tile, and renaming in a sheet that slides up instead of a name box always open on every card. `BankAccountCards` (`BankTotalCard`, `BankTiles`, `RenameAccountSheet`) added, `AccountRow` removed. Renaming and adding work as before (229 tests) |
| 2026-12-28 | **New Categories design** (Phase C, round 6 and last; tried on a practice screen, the owner picked "Mint rows"): a mint card with how many categories and how many are hidden, the tip and **+ Add category**; the categories A to Z in one white card with full size icons; the hidden ones always shown in their own "Hidden · not in the pickers" card instead of the "Hidden (2): ... Show ›" line. The Rename, Hide, Merge and Delete sheet did not change. Phase C is done: every screen now has the new look (229 tests) |
| 2026-12-28 | **Detection accuracy** (the deep review's detection round; the owner picked the recommended options): refunds and reversals are money received (money back for a failed payment too); a balance or limit is never the amount; credit card bill payments are not income; pre-debit notices, "will be debited", pending, collect and payment requests, mandates being set up, Amazon order updates and wallet top-ups are not payments; more OTP wordings ("OTP to authorise ...") are never listed or saved, and ones kept before are deleted; an extra line under a real payment (cashback, loan offer, "due on", "Never share OTP for any reason") no longer hides it, and shop names like "Prize Bakery" are read; payments with no money word ("payment ... successful"); "from / to your A/c" decides the direction; more account formats, the other person's account passed over; names no longer "you", "us" or "AMAZON credited to your a/c"; an SMS from a saved contact needs a sign of a bank message; an email or "BLOCK UPI" footer no longer means UPI. A UPI app alert and a late bank SMS (up to 2 hours) are flagged as a possible duplicate; moves between your own accounts pair one to one; an auto-made account whose name is used gets "(2)". Bank messages that are not payments are deleted after 90 days, and a new reader reads unreadable ones again only 30 days back. The phone (needs a new build): the same 13 rules word for word, OTP codes and phone-number messages never kept, text kept up to 1,000 characters, a stricter alert, and payments still in the shade read after a reconnect. `PARSER_VERSION` 5. New `tests/detectionAccuracy.test.js` (277 tests) |
| 2026-12-28 | **Money rules** (the deep review's money round; the owner picked the recommended options): shop changes are checked in time order, so a tea cannot move to a day after the payment that covered it and "Already due" cannot drop below what was paid ahead on any day (`lowestDue`, `paidAheadPaise`); a payment made from the Pay sheet for an earlier day is saved at 11:59 PM of that day (`shopPaymentTime`), so that day's items count first; money received back or returned cannot be dated before there was anything to return, or leave a later money back too large (`mostReturnableOn`, two new messages); combining two people is refused when their money back no longer fits; old data that was already wrong can still be fixed but never made worse (`returnExcessPaise`, and editing an old shop payment no longer refused); History's Spent now counts items taken at shops, with "Includes ₹X from shops" under its card; day headers count spending and income only (291 tests) |
| 2026-12-28 | **Safety fixes** (the deep review's safety round; the owner picked the recommended options): restore writes the copy for Undo before replacing anything and stops if it cannot ("A copy for Undo could not be saved first..."); Save backup asks "Did you save the backup?" (Not yet / Yes, saved) and only Yes counts; a refused notification permission leaves alerts off, and a blocked alert keeps its switch (Fix in How to fix); Detection and More show "No bank message for 5 days" / "Quiet 5 days"; the same question asked twice by a double tap shows once (`dialogQueue`), the + ₹40 and Pay sheets and the Backup buttons run one at a time (`useOneAtATime`); Try again on the database error screen really reopens it (`SQLiteProvider` without Suspense); a database from a newer app is refused with its own message; a phone without the notification access screen gets a message (Kotlin `startIfPossible`, needs the next build); version 1.0.1 with `npm run build` saving and `npm run update` checking the native fingerprint (298 tests) |
| 2026-12-29 | **Privacy text** (the deep review's privacy round; the owner picked the recommended options): the privacy policy draft now says how long things are kept (messages that are not payments 90 days, added payments with their entry, at most 1,000 characters, the copy for Undo, a shared backup copy about an hour, 7 automatic backup files), that a new phone does not get the data by itself, what the update check sends and what Expo keeps, and that the app is for adults (18 and over). The Data safety draft declares the update check (Device or other IDs, Crash logs; collected, not shared) as Expo's guide says. `docs/PLAY_STORE.md`: the one-time move from the APK to the Play version (same ID, different signing key), Internal testing for later test builds, the Play Protect block of browser installs (install over adb), a trademark check of the name. README and section 12 install over adb. Docs and a test only, no app change. New `tests/privacyText.test.js` (301 tests) |
| 2026-12-29 | **Update command for Android only:** `npm run update` and the Play update command now pass `--platform android`. Without it, `eas update` also bundles for web, which fails because the app does not install `react-native-web`, so nothing was published. The polish update was then published to the `preview` channel (runtime 1.0.1). No app change (316 tests) |
| 2026-12-29 | **Polish** (the deep review's last round; the owner picked the recommended options): detection reads an email address as neither a UPI ID nor the name, treats a Hindi OTP as an OTP (warnings in Hindi do not count), leaves Amazon refund notices to the bank SMS, and saves a bank SMS with no UPI sign as Other (a 12-digit reference counts as UPI); `PARSER_VERSION` 6, so Hindi OTPs kept before are deleted. Names made only of invisible marks are refused and long names never cut an emoji; commas only between digit groups and zeros in front ignored; Reports shares add up to 100% ("<1%" for a sliver). Shops: 0 allowed for Already due, the first month says "Already due", "paid ahead" in green, a shop entry keeps its name and an item taken its mode. Backup: one moment in time, whole numbers checked, an orphan shop entry shown again, the Undo card reads only the count. Screens: "Today" moves on after midnight (`useToday`), History waits for data before Filters, an empty tab offers Show all, Paid on a day view leaves out shop payments, spoken labels for the ✕ chips and shop months, bigger tap areas, the category sheet stays above the keyboard, the Filters sheet scrolls with the keyboard, Payment detection refreshes only while in front, shop months redraw only when changed. Cleanup: migrations use their own copies of the category and app lists, unused results and exports removed. Docs: README (file names, folder tree, Node 24), the real permission list in `docs/PLAY_STORE.md`, the phone-to-phone copy line in the privacy policy, and the backup folder tip. JavaScript only, no build. New `tests/polishFixes.test.js` (316 tests). Sent as an update the same day and checked on the phone by the owner: the Filters boxes above the keyboard, the Rename sheet, the taller repeat rows and "Already due" |
| 2026-12-22 | Shops kept apart: the shop strips left the Expenses tab, and shop items and payments left the Expenses list and History (each shop's Statement under More > Shop accounts is its history; a Reports day view still lists them). Spent still counts items taken, with a line "Includes ₹X from shops" under the Expenses list. History search hint now "Search by name or purpose". Removed the unused `ShopAccountRow` (155 tests) |
| 2026-12-22 | Calm motion, visual only: cards fade in and rise as they appear, buttons, chips and total tiles shrink slightly while held, bottom sheets slide up over a fading background; all follow the phone's "Remove animations" setting. Uses the installed Reanimated (no new package). Tab bar keeps its soft fade (picked) |
| 2026-12-22 | One design system on every screen, visual only (no change to what anything does): shared text roles, tap feedback, control sizes and screen layout in `src/constants/theme.js`; about 100 copied text styles now use them; buttons, the Filters sheet labels, empty-state titles and to-do lines made consistent; the 12 text symbols (› ▾ ▴ ▸ ⌃ ⓘ ✎) are now SVG line icons (new `Chevron`, `ICONS.info`); one label column on Add / Edit; switch off color set (155 tests) |
| 2026-12-22 | New soft mint look, based on a design the user shared: mint background, white cards with a soft shadow, forest green buttons and selections, dark selected chips, pill in-screen tabs, flat headers and a floating tab bar (labels kept). Colors and the shadow live in `src/constants/theme.js`. App icon and splash stay teal. No change to screens, wording or data (needs a new build) |
| 2026-12-22 | App made simpler on request: removed Budgets, Repeating entries, App lock, Reminders (and the Return by date with Overdue text), Templates, Split payment, and the Payment detection extras (waiting cards, Earlier list, message sheet, Share masked); Payment detection now shows the health card and a Review button. More menu down to 6 rows. Packages expo-notifications and expo-local-authentication removed (needs a new build). Old data kept: split entries stay as normal entries, tables of removed features stay so old backups restore (155 tests) |
| 2026-12-15 | History now lists payments to shop accounts under All and Paid (picked "Show shop payments in History"), so a payment made by mistake (for example ₹1,000 instead of ₹300) can be found and edited or deleted from History, not only from the shop's Statement page. They are not counted in Spent. New `withShopPayments` option on `listTransactions` (192 tests) |
| 2026-12-01 | Amount filter on History, Expenses and Given & Taken (picked "Quick chips + own range"): an Amount row at the bottom of each Filters sheet with four range chips and Min / Max boxes; counts as one filter on the Filters button; Clear all and Clear filters reset it. The Filters sheet now stays above the keyboard. Code: `src/domain/amountFilter.js`, `AmountFilter` in `FilterSheet.js` (191 tests) |
| 2026-12-01 | Design pass over every screen and form (two code reviews, all fixes applied): rounder borderless cards and pill buttons everywhere; calm section labels; one set of type words (Spent / Gave / Paid back, Income / Took / Got back) on the form, the Review full card and the cards; "Record" became Got back / Paid back; More: a white Review row with a count badge and shorter subtitles; History: Paid / Received tabs, rows in a card, "All months ✕" and "Showing <day> ✕" chips, "entries" wording; Reports: "Days", › on tappable rows instead of tip lines, zero parts left out of year lines, red spending bars; person page: icon buttons like the cards, ring color follows the side; message sheet: shorter labels without hint lines, "Duplicate"; budgets: taller box and a short "Saved"; Payment detection: Shop for money paid; shorter intros on Shops, Repeating, Bank accounts, Backup and App lock; "Delete entry"; fixes: a name typed on a Review card is used by the full card and Edit, hidden suggested category still shown on the full card, Reminders shows an error with retry, Backup's Save spinner (188 tests) |
| 2026-12-01 | Money back (Received back / Returned): the person is now chosen from one clean field that opens a sheet of only the people with money open and what is left (picked "Person field + list sheet"), on the Add / Edit form and on the waiting payment cards (Got back / Paid back); the typed name box and the pile of "Name · ₹amount" chips are gone |
| 2026-12-01 | Expenses screen: the overdue lines ("Ravi: ₹500 overdue by 2 days") removed from the to-do card on request (overdueReturnItems and its tests removed; people still show "Overdue by" in red). Budgets: clearing a limit did not stick because the box only saved when it lost focus, which Android's Back (hide keyboard) and leaving the screen skip; now it also saves on Done and when leaving the screen, and 0 means no limit like an empty box (188 tests) |
| 2026-12-01 | Packages updated to what SDK 58 expects (expo-doctor 20/20): expo ~58.1.0, expo-dev-client, expo-notifications, expo-router, expo-sharing, expo-splash-screen, expo-sqlite (patch updates). `expo install --fix` re-added the expo-sharing config plugin to app.json; removed again (it stays out on purpose). Needs a new build to reach the phone |
| 2026-12-01 | Review payments now uses the new cards (the same as Payment detection): add each payment right on its card, Shop added as a fourth button for money paid, "Add all N" for the ones that need no check, ⓘ opens the full card. The tick list, its bottom bar, ReviewRow and the tick helpers (isTicked, rowSummary, checkReason) removed (189 tests) |
| 2026-12-01 | Move any entry between Expenses and Given & Taken (either way) by changing its type on Edit. Fixed: moving money given or taken to an expense kept the hidden "Loans" category and counted it as spending under Loans; now the category is cleared (choose one) or set to Income (193 tests) |
| 2026-12-01 | Payment detection: waiting payments are now cards you add right on the screen (picked after several previews: icon-led, few words). The left icon is the category (tap to change); three round buttons Spent · Gave · Paid back (Income · Took · Got back); Ignore and Add. Other messages are quiet rows under Earlier. The ⓘ sheet keeps Edit before adding, I already saved it and Ignore; adding moved out of the sheet. Temporary preview removed |
| 2026-12-01 | Payment detection: tapping a bank message opens a sheet with everything the app read and every action (picked design 1, "Details sheet"): add a waiting payment right there with any of the six kinds, edit before adding, link to a typed entry, ignore (all with Undo); open a saved entry; add an ignored one now; open what a duplicate repeats or add it anyway; add by hand from a message that is not a payment (new `messageId` on the Add screen). Temporary preview removed (190 tests) |
| 2026-11-30 | Payment detection redesigned (picked design 1, "Health card"): one card with access, battery and alerts lines (Fix only when needed), messages as short rows that open on tap, pull to refresh; DetectionSetupCards and CapturedMessageCard replaced; temporary preview removed (186 tests) |
| 2026-11-29 | Categories are listed A to Z everywhere (the Add / Edit icon row, Review card, Filters, Budgets, Repeating entries, Categories list); a new one takes its place by name. "+ Add category" on More > Categories & templates |
| 2026-11-29 | Back button on screens opened from a notification (Review payments, a person's page): the tabs are now underneath |
| 2026-11-29 | Shop accounts: optional Purpose on the Add and Pay sheets; the category stays the shop's (181 tests) |
| 2026-11-29 | Review payments is now a checklist (picked design 8 "Tick and add"): short rows ticked when ready, amber "Check ›" rows that open the full card, long press opens the full card in a bottom sheet, a bottom bar with Ignore and Add N (Undo for both); Bank accounts link moved to More only; the temporary preview screen removed (180 tests) |

## 16. Suggested review focus

1. **Money handling:** paise conversion, totals that exclude given or taken and shop payments where they should.
2. **Deleting and editing rules** (`useDeleteTransaction`, `checkPeopleChange`, `deleteTransactions`): could a valid change be refused, or a bad one slip through?
3. **Parser robustness** (`paymentParser.js`, `banks.js`): false positives (OTP, offers, balance alerts) and misses.
4. **Duplicate logic** (`src/db/detectedCapture.js`): could a real payment be marked duplicate, or a duplicate slip through?
5. **Native service** (`PaymentNotificationListenerService.kt`, `CapturedNotificationStore.kt`): thread safety, the fingerprint design, behavior when the app is killed.
6. **Migrations and backup restore:** safety of upgrades and restores on a phone with existing data.
7. **Privacy:** logs, shared text, backup file handling, notifications on the lock screen.
8. **Code quality:** the folder split (section 7) and whether any screen still repeats a shared piece.
