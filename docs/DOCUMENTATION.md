# Smart UPI Expense Tracker: Documentation

The complete reference for what the app does, how it is built and the rules it follows.
Everything about the app is defined here. When the app changes, this file changes too (see section 1).

| | |
| --- | --- |
| Last updated | 2026-12-22 |
| Database schema version | 10 |
| Automated tests | 177, all passing |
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
- All data stays on the phone in SQLite. There is no server, no account and no upload.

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
| Opened from More | Review payments | Detected payments as a checklist: tick, then Add or Ignore |
| Opened from More | Payment detection | One health card (access, battery, alerts) and a button to Review payments while payments wait |
| Opened from More | Bank accounts | Rename accounts found in bank SMS, add your own |
| Opened from More | Shop accounts, Statement | Take now, pay later accounts (`shops/index.js`, `shops/[id].js`) |
| Opened from More | Backup & restore | Save everything to a file, bring it back, automatic daily backup (`backup.js`) |
| Opened from More | Categories | Add, rename, hide, merge or delete categories (`categories.js`) |

The More tab (`more.js`, parts in `sections/MoreTiles.js`):

- **The mint Review card** on top: "3 payments to review", "Detected automatically" and a **Review now** button while payments wait; "All caught up" and "No payments waiting" with › otherwise. Tapping it opens Review payments either way.
- **Six white tiles**, two a row, each with an icon, a short name, a › and a live line (`src/domain/moreLines.js`):

| Tile | Opens | Live line |
| --- | --- | --- |
| History | History | Search past entries |
| Shop accounts | Shop accounts | "₹1,200 due" (all shops together), "Nothing due" or "No shops yet" |
| Bank accounts | Bank accounts | "3 accounts" or "None yet" |
| Detection | Payment detection | "✓ Working" in green, or "⚠ Needs 2 fixes" in amber (the same checks as its health card); "Not available" outside the app build |
| Backup | Backup & restore | "Saved today", "Saved yesterday", "Saved 3 days ago", or "⚠ Backup due" in amber (same rule as the Expenses pill: something to save and nothing saved in 7 days); "Not saved yet" with no entries |
| Categories | Categories | "14 in use" (hidden ones left out) |

- The lines reload each time the tab opens. Until they load, or if one cannot load, each tile shows a plain description ("Pay-later shops", "Save or restore"...), so the menu always works.

The four tabs use thin outline icons with a small label below. The Given & Taken title bar has an info button that explains why those totals are kept apart.

### 4.2 Expenses tab

From top to bottom:

1. **Month selector** (see 4.11).
2. **The mint card** (`HeroCard`): the month and how many entries ("December 2026 · 24 entries", forest green), then **Spent** (red arrow, red amount) and **Received** (green arrow, green amount) side by side with the month's totals. In the current month each has a last line "Today ₹x" or "Nothing today"; past months leave it out. Under them, **+ Expense** (forest green) and **+ Income** (white) open the form. The card is soft mint (`primarySoft`) with a thin green edge and a soft shadow, the same brightness as the rest of the screen; its small words are dark or forest green (never grey, too faint on mint) and the arrows sit on white circles.
3. **To-do pills** (`TodoPills`, only when something needs you), one row that scrolls sideways, in this order:
   - "N to review" (green), first because those payments are not counted until added. Opens Review payments.
   - "No SMS for N days" (after 3 quiet days, only when payment detection is set up and has read something before): Android may have stopped the reader. Opens Payment detection.
   - "N need a purpose", which opens History filtered to expenses with no purpose.
   - "Backup due" (no backup yet, or the last one 7 or more days ago; only when there are entries). Opens Backup & restore.
   The others are amber.
4. **All / Paid / Received chips** with a count on each, then two round buttons:
   - **Search** (shown from 6 entries, or while it has text so it can always be cleared): opens a box that matches name or purpose; tapping it again closes the box and clears it.
   - **Filters**, green with a count when any filter or the Largest sort is on.
5. **Filters** (`SideFilterSheet`, on the white-header sheet `StyledSheet`): a side menu like shopping apps. On the left, an icon over each group (Sort, Category, Mode, Bank only when banks are saved, Amount), a green dot on each that is on, the open one on a mint pill. On the right, only that group's choices as white cards with an icon, the name and **how many entries each would show** (keeping the other filters, the tab and the search; 0 is faded); a picked card turns mint with a ✓, tap it again to clear. Amount: Any amount, Under ₹100, ₹100–500, ₹500–2,000, Over ₹2,000, then Min ₹ / Max ₹ boxes (both ends included; swapped if typed the wrong way round). The header shows how many are on and **Reset**; the bottom button says **Show N entries**, or "No entries match" at 0. Counts: `filterCounts` in `src/domain/filterCounts.js`. History and Given & Taken use the same sheet without counts (4.5, 4.6). When filters are on, a line under the chips shows the entry count with Spent and Received.
6. **The list, grouped by day**: a heading per day (Today, Yesterday, then dates) with that day's money out in red and in in green, and that day's rows in one white card (`groupByDay`, `dayTotals` in `src/domain/dayGroups.js`). Sorting by Largest shows one card without day headings. Tap a row to edit, long-press to delete (the receipt question, see 4.11). Repeat purchases share a row (see 4.4). The list only draws the rows on screen, so a busy month stays smooth. Shop account entries are not listed (each shop has its own Statement, see 4.7; `withoutShops: true` on `listTransactions`).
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
   - **Fixed type, plain text pill:** money back opened from a person's page ("Got back" or "Paid back"; the person is fixed too), a shop payment ("Payment to Raju Tea") and something taken at a shop ("Pay later at Raju Tea"; a long shop name uses two lines).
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
| Money received back or returned | Cannot be more than the remaining amount (`checkReturnAmount`) |
| Editing or deleting money given or taken | Cannot leave money received back or returned larger than what there was to receive or return at that time (`checkPeopleChange`). Example: ₹1,000 given and all paid back cannot be lowered to ₹500, deleted or turned into money taken. A person who was already inconsistent before (for example from an entry dated in the past) can still be edited |
| Editing or deleting something taken at a shop | Cannot leave more paid than taken at that shop (`checkShopChange`) |

A fast double tap on Save cannot save twice (a ref guards it). If saving fails, the error shows and everything typed stays.

**Double-entry check on Save.** When you add something by hand (not from a bank payment), the app looks for a waiting bank payment with the same amount and direction within 24 hours. If one is found (the closest in time), the phone asks "Is this the same payment?": "A bank payment of ₹500.00 to RAJU TEA was detected today at 3:05 PM. Yes: it is saved once (the bank payment leaves Review). No: both are kept." **Yes, same** saves your entry and marks the bank payment added with it (empty UPI reference and bank account are filled from it, the name is remembered). **No, keep both** saves it and that bank payment never asks again. Closing the question saves nothing. The payment method is not compared, so a cash entry can also be asked about. Code: `src/domain/doubleEntry.js`, `src/db/detected.js`.

### 4.4 Repeat purchases

Display only. Every purchase stays its own transaction, so totals, UPI matching, edit and delete are unchanged.

- Entries with the **same name** (shop or purpose, ignoring capitals and extra spaces), **category**, **direction** and **day** share one row: "Chocolate (3), −₹90.00, 9:10 AM to 6:40 PM".
- Tap the row to open it and see each purchase (time, how paid, amount). Tap one to edit, long-press to delete.
- Entries with no name never group. A single entry is a normal row. A payment to a shop account never joins the purchases it pays for.
- Used on the Expenses tab and in History. Sorting by Largest orders groups by their day total.

### 4.5 History

Opened from Expenses ("View all") and More. Lists expenses and income. **Shop account entries are not here** (items taken and payments): each shop keeps its own history on its Statement page (More > Shop accounts, see 4.7), where a wrong one is edited or deleted. Money given or taken is not here either. Both show only in the day view below. Done with `withoutShops: true` on `listTransactions` (the day view uses `withShopPayments: true` instead). The Spent figure in the summary line adds up the listed entries, so outside the day view it leaves out shop items; the Expenses tile and Reports still count them.

- Search by name or purpose (plain substring match, so `%` and `_` are not wildcards).
- Month selector, or **All months** from the Filters sheet.
- **All / Paid / Received** chips.
- **Filters**: the side menu sheet, as on Expenses (4.2): Sort (Newest first, Oldest first), Show (Missing purpose, All months; both can be on), Category, Mode, Bank (only with banks saved), Amount (the same ranges and Min / Max boxes; done in the database query, `minPaise` / `maxPaise` on `listTransactions`). The choices have no counts, because History filters in the database. The button says **Show N entries**, or "No entries match" at 0.
- A summary line: number of transactions, Spent and Received.
- Links from other screens open it already filtered: "need a purpose" (from Expenses) and a category (from Reports).
- **Day view** (from **See all in History ›** under a tapped day on the Reports calendar): a selected chip **Showing Mon, 3 Nov** lists every entry of that day by the phone's calendar, including money given, taken, received back and returned and shop payments (here **All** means every kind; Paid and Received still narrow it). Those rows read like "Gave money to Amit" with the type ("Gave money") under the name, and are never grouped as repeats. Spent and Received in the summary line still count expenses and income only. Tap the chip (or pick another month, All months, or Clear filters) to go back to the normal month view.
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
- **Mint card** (`PersonHero`, the same look as the tabs' card: white circles behind the initials, the arrow and ✎, a red or green amount, a white bar with a forest green fill): initials, the name, "⏱ Pending · since 31st Oct 2026" (or "✓ Settled on 2nd Nov 2026") and a round ✎ to **rename or combine** (typing the name of someone already in the list merges the two; it changes money given and taken entries only). Then **To receive** or **To return** with its arrow and the amount still open, big ("All settled" for a settled person). A bar with how much came back ("3% back", or "25% paid back" for money taken; never 100% before all of it is back). Three labeled numbers: **Gave | Got back** (or **Took | Paid back**) and **Open for** (or **Settled in**). When money went both ways, one short line: "Also took ₹3,000 · paid back ₹1,000". The card shows the open amount's side, or for a settled person the bigger one (`personFigures` and `backShare` in `domain/people.js`).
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
- You cannot pay more than what is due, and you cannot delete or lower something taken if that would leave more paid than taken. Change or delete the payment first.

**Set up:** More > Shop accounts > **+ New shop account**: name, category, usual amount, already due.

**Kept apart from everyday entries:** shops are opened from More > Shop accounts only. Their entries are not on the Expenses tab or in History; each shop's Statement page is its own history. Items taken still count in Spent and Reports, and the Expenses tab shows a grey line "Includes ₹1,500 from shops" under its list.

**Statement page:** the amount due (big) with a breakdown ("₹1,000 from Oct + ₹1,500 in Nov"), **+ ₹40** (opens a sheet with the last amount filled in and a **Date** pill: Today, or pick an earlier day) and **Pay** (UPI or Cash, with the same Date pill). Under it, **Edit account** opens a card to change the shop name (also written on its entries and remembered names), the usual amount and the amount already due (not below what is already paid); an account with no entries can be removed there. Below, one folding row per month, newest first and open: due at the end, three figures (From last month, Taken · N times, Paid) and the entries by day. Tap to edit, long-press to delete.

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

**Days**
- Pick **Spent**, **Received**, **Given** or **Taken**. Spent and Received follow the money rules (section 5); Given and Taken count new money given or taken only, not money received back or returned. Day totals: `getDailyTotals` in `src/db/reports.js`.
- **The mint card** (`DayTotalCard`): "Spent in December · 24 expenses", the amount, then three quick facts side by side: **Per day** ("₹520", "over 24 days"), **Biggest day** ("₹3,200", "Sat, 12 Dec") and **No-spend** ("8 days", "of 24"; "No money in", "None given" or "None taken" for the other chips). Only days up to today count, so this month's average is not pulled down by days still ahead; averages are to the rupee. The facts hide when the month has none of that kind.
- **The heat calendar** (`HeatCalendar`, weeks start on Sunday): each day with money shows a short amount (₹950, ₹1.2k, ₹1.5L), bigger days a deeper shade of the chip's color (red spent, green received, blue-grey given and taken). Today's number sits in a forest green circle, days still ahead are faded and cannot be tapped, the tapped day is outlined in forest green (tap it again to close). Under it, "Tap a day to see its entries" and a **Less ▢▢▣■ More** scale. Changing the month clears the tapped day.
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
- **The mint card on top** (`HeroCard`): "5 payments to review · 2 need a look", **Paid** and **Received** with their totals and how many payments each ("None" when 0), and **+ Add 3 ready** (**Add all 5** when every one is ready; no button when none is; greyed out while an add runs).
- **Each card:** the icon on the left is the category (a small ▾; tap it for a grid of category icons), the name, "Food & Dining · 3:05 PM", the signed amount and **ⓘ**. A row of small equal pills says what it was (`EqualPills`, the picked one forest green): **Spent · Gave · Paid back**, plus **Shop** when shop accounts exist (money paid), or **Received · Took · Got back** (money received). Gave / Took / Paid back / Got back show a person icon and a ✎ to type the name (for Paid back / Got back the same person field as the form, with its sheet and what is left); Shop shows the shop with a ✎ to pick another. A note in an amber box with ⚠ when needed: "You may have added this already: ... Tap ⓘ to link it." or "May be a repeat of a payment already in your list." Then **Ignore** and **✓ Add** on one row; problems (no category, no name, more than is left or due) show on the card.
- What a card starts with: your pick, then the money-back suggestion, then the remembered shop, then the remembered given or taken, then Spent / Income (`typeOf`). Every change on a card is kept in the screen's picks, so the full card and Add all use the same choices.
- **Add all N** (on the mint card, "Add N ready" when some need a look): adds every card that needs no check (no possible repeat, not maybe added already, not money back, not a shop payment, has a category, a name for money given or taken) with what its card shows, without a question; Undo covers it. Rule: `canAddInBatch`. The others are added one by one.
- **ⓘ** opens the full card in a bottom sheet "Review payment" (it scrolls when tall and stays above the keyboard for "+ New category"). Closing it updates the card. Code: `src/components/sections/DetectedPaymentCard.js`.
- The full card: the payment as the torn mint receipt of "Delete this entry?" (`EntryTicket`: the category icon, the signed amount, "Paid to Amazon", then the date and "UPI · bank" as chips; it follows what is picked), "Found in Notification" (and "Ref ..." when there is a UPI reference) under it, and "Bank shows "RAHUL KUMAR S" · filled from last time" when the name came from last time. **What was it?** as the same equal pills. **Category** as a dropdown (`CategoryDropdown`, hidden for given, taken and shop): a field "(icon) Shopping ▾" that opens every category under it with its full name, the picked one mint with ✓ and **+ New category** last; picking one closes it, and it starts open when no category is picked. The list order is `orderCategories` (`src/domain/categoryOrder.js`): the category picked when the card opened, then the recently used, then A to Z, with Income last for money paid and right after the picked one for money received. Then the main button (**Add expense**, **Add income**, the money given or taken label, or **Add as shop payment**), **Ignore** and **Edit details** side by side (no Edit details for a shop payment), and **Bank message** to unfold the original text.
- **"You may have added this already"**: a waiting payment with the same amount and direction as an entry you typed by hand (not linked to any bank payment; parts of an old split payment are skipped) within 24 hours, and different UPI references never match. The card shows "You may have added this already: ₹500.00, Raju Tea, 2:58 PM" (the date too when another day) with **Not the same** and **Same**. Same links the bank payment to your entry without a new one (it fills an empty UPI reference or bank account; Undo puts the payment back and clears only what it filled). Not the same hides the note for good (`match_dismissed`). Add on such a card asks "Add this anyway?" first; Add all leaves it out. A card never shows two warnings.
- **Possible duplicates** show a warning in an amber box with the payment they look like; **Ignore duplicate** is the main action and **Add anyway** asks first.
- Add, Ignore and Add all show an **Undo** bar for a few seconds; Undo after Add all brings back all of them. Undo keeps an entry you changed after adding it, and says so. If Add all stops partway because of an error, Undo is still offered for the payments already added.
- A payment you added and later **delete** (from a list or its edit screen) comes back here to be reviewed again, instead of staying marked as added.
- Category suggestions never use the hidden **Loans** category, whether they come from a past entry, remembered names or the form's name and purpose chips.
- If the name matches a person with money still open, the card suggests Money received back or Money returned (only when the amount fits the remaining amount) and says why.

**Remembered names** (table `name_memory`)
- When you add a detected payment, the app remembers, for the bank's spelling of the name ("RAHUL KUMAR S"): your spelling ("Rahul"), the category (expenses and income), and the type (I gave, I took, or the shop account).
- The next payment with that name arrives filled in, with a line "Bank shows "RAHUL KUMAR S" · filled from last time".
- Order of choice on a card: your pick, then the money-back suggestion, then the remembered shop, then the remembered given or taken, then expense or income. Possible duplicates ignore the remembered type.
- Editing the saved entry later updates what is remembered, and renaming a person updates it too.

**Bank accounts:** created automatically from the bank name and last 4 digits in messages. Tap one to give it a friendly name. **+ Add account** adds one by hand.

### 4.10 Backup and restore

More > Backup & restore.

- The **Save a backup** card starts with "One file with all N entries, categories and accounts. Keep it off the phone: Google Drive, WhatsApp or email."
- **Save backup file** writes one JSON file and opens the share sheet (Google Drive, WhatsApp to yourself, email). The screen shows when the last backup file was made (the app cannot know whether you then saved it somewhere, and says so). Keep the file off the phone.
- **Choose backup file** reads a file, checks it, then asks before replacing everything on the phone. It shows how many entries the file has and how many the phone has now. Restoring is all or nothing, and it also clears payments waiting for review.
- **Undo last restore:** just before a restore, a copy of what was on the phone is kept in the app's own storage (only the latest one). The screen then offers "Undo last restore", which brings it back and uses the copy up.
- Included: categories, bank accounts, shop accounts, all transactions, remembered names and settings. The tables of removed features (templates, budgets, repeating entries and their months) are still in the database and still written and read, so older backup files restore as before. Not included: the captured bank messages (they hold raw SMS text; what you added from them is in your transactions).
- A backup from an older database version restores with defaults for new columns, and the built-in categories it lacks (Income, Uncategorized, Loans) are added, so money given or taken can still be saved. A backup from a newer version is refused, and so is a file with no categories (it is treated as damaged).
- The file is **not encrypted or password protected**. The screen says so.
- Format: `{ app: 'upi-expense-tracker', format: 1, schemaVersion, createdAt, tables: {...} }`. Code: `src/db/backup.js`, `src/services/backupFile.js`.
- Settings that belong to this phone only (the automatic backup switch and folder, keys starting with `device_`, see `src/db/phoneSettings.js`) are never written into a backup file, and a restore leaves them as they are.

**Automatic backup** (a card on the same screen; off until you switch it on)
- **Back up every day:** the first time you switch it on, Android's folder picker opens. Pick a folder once, ideally one that Google Drive or another app keeps in sync, so a copy also lives off the phone. Android remembers the permission. Today's file is saved straight away, so you can see the folder works.
- **When it runs:** around midnight, through Android's background work (`expo-background-task`, asked for about once a day). **Android decides the exact time**: usually at night while the phone is idle or charging, and a phone maker's battery saver can skip it. If a day was missed, the backup runs the next time you open the app. So at most one day can be missed, never more.
- **Files:** one per day, `expense-auto-backup-YYYY-MM-DD.json` (a second run the same day replaces it). The newest **7** are kept; older automatic files are removed. Other files in the folder, including backups you saved by hand, are never touched.
- The card shows the folder, the last automatic backup time, and the reason if the last try failed (for example the folder was deleted). **Change folder** picks another one.
- A successful automatic backup also counts as "last backup", so the Expenses reminder stays quiet.
- Code: `src/services/autoBackup.js` (writing and cleaning up), `src/services/autoBackupTask.js` (the nightly task, defined from the entry file `index.js` so Android can run it without opening a screen), `src/domain/autoBackupSchedule.js` (the rules), `src/db/phoneSettings.js`.

### 4.11 Small interface behavior

- **Month selector:** a calendar-style tile with the month and year, round arrows, and a month name you can tap to open a **month grid** (year arrows, 12 months, "Go to this month"). You cannot go past the current month.
- **Keyboard:** Android draws apps edge to edge, so the screen no longer shrinks when the keyboard opens. `react-native-keyboard-controller` keeps the box you type in above the keyboard on the form, the person page, Bank accounts, Review payments and Shop accounts. The form's Save bar rides on top of the keyboard.
- **Rows:** tap edits, long-press deletes (always with confirmation). Swiping was removed from every list on 2026-12-23 (Given & Taken records money back with a round ↩ button instead). `react-native-gesture-handler` is still installed and the root layout still wraps the app with it, though no screen uses it now. Deleting works the same from every list and from the edit screen (`useDeleteTransaction`):
  - a payment that came from a bank SMS goes back to Review payments;
  - an entry left from an old split payment is deleted alone, like any other entry;
  - money given or taken is refused, with the reason, when deleting it would leave money received back or returned larger than what there was at that time;
  - something taken at a shop is refused when deleting it would leave more paid than taken.
- **Look shared by every screen (soft mint look, 2026-12-22):** a pale mint background (`colors.background` `#EEF3EE`) with white cards, radius 20 (`radius.card`), no border and a very soft shadow (`shadow.card`, a `boxShadow` style: Android 9 and newer, older phones show the card flat). The shadow is on `Card.js` and every hand-built card; the Expenses and History lists, built row by row, stay flat. Headers are flat on the mint background with no line under them. The tab bar is a floating white pill (`tabBarBackground` with `shadow.raised`) that keeps its place below the screen, so no list hides behind it; the selected tab shows a white icon on a forest green pill, and the labels stay. Section labels small, bold, grey, sentence case; buttons are pills 46px tall (`Button.js`: forest green `#1E6B3A` main button, a white pill with a soft shadow for secondary); chips are white pills, forest green when selected (near-black until 2026-12-24); the top cards on Expenses, Given & Taken and the person page are soft mint (`primarySoft`) with a thin green edge; in-screen tabs (`SegmentedControl`) are a white pill on a pale green track; small icon circles are mint; pop-up backdrops a dim green (`colors.backdrop`). Text boxes and boxes that look like one (the person picker) share `radius.field` (14). The Undo bar is a dark green rounded bar (`colors.dark`); the Save bar on Add / Edit blends into the mint screen with no line on top; the month picker pop-up uses the card radius. Forest green only for the main action and selections; amounts red for paid, green for received (spending bars and the day calendar follow the kind's color, not the main color); chevrons › at `fontSize.lg` on rows you can tap; tap targets at least about 36 to 40px. Short wording: "entries" instead of "transactions" on screen; "Undo" in the Undo bar.
- **Design system (2026-12-22):** every screen takes its look from tokens in `src/constants/theme.js`; screens add layout only (alignment, margins, widths).
  - **Text roles** (`type`): `title` (17, bold), `sectionLabel` (13, bold, grey), `rowTitle` (15, semi-bold), `body` (15), `muted` (13, grey), `hint` (13, grey, centered), `caption` (11, grey), `error` (13, red), `button` / `buttonSmall` (15 / 13, semi-bold). Bold for titles and section labels, semi-bold for row titles and every button. The phone's own font (no custom font).
  - **Tap feedback** (`opacity`): 0.6 while pressing rows, links, chips and icons; 0.85 for filled buttons; 0.5 for anything that can't be used right now.
  - **Sizes** (`size`): buttons 46 tall, small buttons and in-screen tabs 40, text boxes 48, chips 36, the Add / Edit label column 130; icons 14 (small), 16, 20 (large).
  - **Screen layout** (`layout.screen`): 16 page margin, 16 between sections, 24 at the end. Lists built row by row (Expenses, History, Review, bank accounts) and Categories (its tip sits close to its list) set their own.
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
- **App icon and splash screen:** the icon is a white wallet with a ₹ on teal (`#0F766E`, kept on purpose when the app moved to forest green), also used as the round and themed Android icons. On opening, the splash shows the same wallet on teal; it stays until the database is open (`HideSplash` in `_layout.js`) and then fades out (about 0.4 seconds), so there is no blank white flash. If the database cannot open, the splash hides so the error message shows. Expo Go shows neither: check them in a real build.

### 4.12 Categories

More > Categories (`categories.js`, title "Categories").

- First a **+ Add category** line (tap it, type the name, Add), then every category A to Z, each with its icon and what uses it ("48 entries", "2 shop accounts", "48 entries and 1 shop account") or "Not used yet". Tap one for a sheet: **Rename**, **Hide from the pickers** (or show again), **Merge into another category**, **Delete**. Hidden ones are listed at the end ("Hidden (1): Gifts", Show).
- **Hide:** the category is left out of every picker (form, Review card, Filters, shops) and is never suggested, but entries keep it and lists and reports still show it. A form editing an entry that uses it still shows it as selected.
- **Merge, or Delete when something uses it:** pick where its entries go, then confirm ("Move 21 entries from Groceries to Food & Dining and delete Groceries?"). Everything moves in one step: entries, shop accounts and remembered names. Leftover rows of removed features in older data (templates, budgets, repeating entries) move too; a leftover budget moves unless the target has one.
- **Delete:** refused only when entries or shop accounts use it (then it asks where to move them, as above). An unused category is just deleted, and any leftover rows of removed features that still point at it are deleted with it.
- **Built-in:** Income and Uncategorized say "Built-in category" and cannot be changed; the internal category for money given and taken is not listed.
- **Renamed defaults** keep their keyword suggestions (the 13 starting categories are known by their order). Their icon becomes the general one after a rename.
- Code: `src/app/categories.js`, `src/db/categories.js`, `src/domain/manageCategories.js` (`usesText` covers entries and shop accounts).

### 4.13 Payment detection

Opened from More (picked design 1, "Health card"). A simple status screen; the waiting payments themselves are added on Review payments (4.9). Code: `src/app/payment-detection.js`, `src/components/sections/DetectionHealthCard.js`, rules in `src/domain/detectionHealth.js`.

From top to bottom:

1. **Health card:** "Payment detection is working" (green) or "Detection needs 1 fix" (amber), and "Last bank message: 30 Nov, 3:05 PM". Under it three short lines:
   - **Notification access:** On, or Off with **Fix** (opens Android's notification access list) and the "Restricted setting" steps with an Open app info link.
   - **Battery:** Unrestricted, or Restricted with **Fix** (opens app info) and the step "open Battery and choose Unrestricted".
   - **Payment alerts:** a switch. Off is your choice, not a problem ("payments still wait in Review"). Turned on but blocked by Android shows **Fix** instead. An old app build says "Needs the latest app build".
   - Long help text shows only for a line that needs fixing. A privacy line at the bottom: only payment notifications are kept, never OTPs; nothing leaves the phone.
2. **Review N waiting payments ›**, a green button, only while payments wait. It opens Review payments.
3. "Pull down to refresh." Before any bank message has arrived, this line says "No bank messages yet. Make a small UPI payment or wait for a bank SMS, then come back here." (or "No bank messages yet. Turn on notification access first.").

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
- **Direction:** `'debit'` is money paid, `'credit'` is money received.
- **Remaining amount:** I gave and money returned add to what a person owes you; I took and money received back subtract (see `NET_SIGN` in `src/domain/people.js`).
- **Dates** are stored as UTC milliseconds and shown in the phone's local time.
- **SQL** uses `?` placeholders only. Multi-step writes use `withExclusiveTransactionAsync`.
- **Spending queries** share one definition (`IS_SPENDING`, `IS_INCOME` and `NOT_SHOP_PAYMENT` in `src/db/sql.js`). A new kind of entry must be added there, or it will be counted wrongly.

## 6. Data model (SQLite, schema version 10)

Migrations run in `SQLiteProvider` `onInit`, tracked with `PRAGMA user_version`. Each step runs in its own transaction. **Shipped migrations are never edited**; changes are appended as a new one.

| Table | Purpose | Main columns |
| --- | --- | --- |
| `categories` | Default and custom categories | `name` (unique, ignores case), `is_default`, `sort_order` |
| `transactions` | Every saved entry | `amount_paise` (> 0), `direction`, `purpose`, `category_id`, `occurred_at`, `payment_method`, `merchant` (name), `reference`, `notes`, `source` (manual or notification), `source_text` (the Source shown on the form), `account_id`, `loan_type`, `due_at`, `split_group`, `shop_account_id`, `shop_entry` |
| `settings` | Key and value (for example the last backup time). Keys starting with `device_` belong to this phone only and are left out of backups | `key`, `value` |
| `templates` | **Unused** (feature removed 2026-12-22). Was quick-add entries | `name`, `amount_paise`, `category_id`, `use_count`, `last_used_at` |
| `accounts` | Bank accounts found in messages | `bank_name`, `last4` (unique together), `nickname` |
| `detected_payments` | One row per captured notification | `capture_id` (unique), `source_package`, `raw_text`, parsed fields, `status`, `possible_duplicate`, `transaction_id` |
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

**Kept but unused:** the tables `templates`, `budgets`, `repeating_entries` and `repeating_months` and the columns `due_at` and `split_group` belong to removed features. They stay in the database and in backup files, so old backups still restore. No migration was added for the removal (schema version is still 10).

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
| Native code | Local Expo module in Kotlin (`modules/upi-notification-listener`). It also shows the "Payment detected" alerts itself (`ReviewReminder.kt`, with the app icon; it declares `POST_NOTIFICATIONS` itself), so no notification package is needed | |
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
                              ListRow, SegmentedControl, SideScrollRow, BottomSheet, ChoiceCell,
                              ScreenStates, UndoBar, MenuLine, AppDialog, EntryTicket, DialogHost,
                              StyledSheet, Illustration, RoundIconButton, EqualPills
    icons/                    icons.js (all outline drawings, OutlineIcon), CategoryIcon, TabIcon
    form/                     The add/edit form and its parts: TransactionForm, TopPills, TypeRow,
                              MoreDetails, DatePill, AmountSheet, AddNameBox, CategoryIconRow, PersonPicker,
                              SuggestionChips, formChoices
    rows/                     List rows: TransactionRow, TransactionListItem, PersonRows, AccountRow
    sections/                 Larger blocks used by one or two screens: HeroCard, TodoPills,
                              TotalsLine, FilterButton, SideFilterSheet, MonthSelector, ShopAccountCards,
                              ShopAccountForm, ShopMonthSection, PersonHero, PersonActions,
                              PersonTimeline, DetectedPaymentCard, DetectionHealthCard, WaitingPaymentCard,
                              AutoBackupCard, CategoryManageList, CategoryMenuSheet, CategoryDropdown, MoreTiles, DayHeader; Reports: MonthStoryCard,
                              CategoryBars, DayTotalCard, HeatCalendar, DayEntriesCard, WeekdayPattern,
                              WeekByWeek, YearReport
    wrappers/                 Wrap the whole app: DatabaseErrorBoundary
                              (the practice Review screen)
  constants/                  Theme tokens, default categories, payment methods
  db/                         All SQL, one file per area. migrations.js holds schema versions.
    sql.js                    Shared SQL pieces (what counts as spending, income, the same person)
    transactions.js           Add, edit, delete, list entries
    people.js                 Money given and taken: balances, checks, rename
    shopAccounts.js           Shop accounts
    reports.js                Expenses tab and Reports totals
    detectedCapture.js        Moving bank messages from the phone's queue into the database, duplicates
    detected.js               Review payments: list, add, ignore, undo
    nameMemory.js             Remembered names
    accounts.js, categories.js, suggestions.js, backup.js, phoneSettings.js
  domain/                     Rules with no UI or SQL, tested alone: validation, entryTypes (I gave, I took...),
                              people, repeats, shopAccounts, transactionForm, reviewChoices (also startKind),
                              autoBackupSchedule, categorize, banks (also the UPI ID pattern), paymentParser,
                              doubleEntry, manageCategories, detectionHealth, amountFilter, dayGroups, filterCounts,
                              dayStats (Reports Days facts), moreLines (the live lines on the More tiles),
                              categoryOrder (the order of categories on the Review full card)
  hooks/                      useFocusQuery (reload on focus), useAsyncValue, useDeleteTransaction,
                              useUndoableAction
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
2. **Filter on the phone:** keeps a notification only if it has an amount (₹, Rs, INR, or a bare amount next to Dr or Cr wording) and a payment word (debited, credited, paid, received, Dr, Cr...). Messages with OTP wording are dropped. Truecaller copies are ignored. The app's own notifications are ignored.
3. **Full text:** reads conversation-style messages, big text, text lines and plain text, so a whole SMS is captured, not only the preview.
4. **No repeats:** a fingerprint per message (package, title, message id or key, post time, text) is remembered (last 1000).
5. **Private queue:** kept items wait in app-private storage (max 500) until the app opens.
6. **Optional alert:** a "Payment detected" notification (needs `POST_NOTIFICATIONS`) opens Review payments through the `upiexpensetracker://review-payments` link.
7. **Reconnect:** the service asks Android to rebind when disconnected, and the app asks again on every open. The app checks whether battery optimization is off and guides the user.
8. **Sync** (`src/db/detectedCapture.js`, called by `services/detection.js` whenever Expenses, Review or Payment detection opens): moves the queue into `detected_payments` in a transaction, then empties the native queue. A failure on one item leaves it queued for retry. Waiting items are re-read with the current rules on every sync; unrecognized ones only when `PARSER_VERSION` in `paymentParser.js` goes up, so parser improvements also fix payments already waiting. Added and ignored items are never changed.
9. **Parsing** (`src/domain/paymentParser.js`, `src/domain/banks.js`): regex based. Extracts direction, amount in paise, bank (39 banks, longest match wins), last 4 account digits, name and UPI reference. Supports "NAME paid you ₹X" (Google Pay), "Dr./Cr." formats and amounts without a currency sign. Unknown formats are kept as "unrecognized" so nothing is lost.
10. **Duplicates:** the same UPI reference as a saved or detected payment is a duplicate. Without a reference, a similar amount, direction and time within 15 minutes is a **possible** duplicate (never merged silently). Two different references are never duplicates.
11. **Category suggestion** (`src/db/detected.js`, `src/domain/categorize.js`): what you saved for that name (remembered names), then the category last used for the name, then keyword rules, then Uncategorized. Received money defaults to Income.

Known source behavior: Google Pay posts no notification for money sent, but does for money received. Bank SMS (through Google Messages) is the main source. If a bank sends no SMS and no app notification, the payment cannot be detected and must be added by hand.

## 9. Native module API (`modules/upi-notification-listener/index.js`)

`isAvailable`, `isPermissionGranted`, `reconnectListener`, `isBatteryUnrestricted`, `openPermissionSettings`, `openAppSettings`, `areRemindersEnabled`, `setRemindersEnabled`, `canShowReminders`, `supportsReminders`, `getCapturedNotifications`, `removeCapturedNotifications`, `clearCapturedNotifications`.

The `...Reminders` functions belong to the **Payment alerts** switch on Payment detection ("Payment detected" notifications from `ReviewReminder.kt`), not to the removed Return by reminders.

The JS side loads it with `requireOptionalNativeModule`, so the app still runs without it (for example in Expo Go), with detection turned off.

## 10. Privacy and security

- Data is stored only on the phone. No network calls for user data. Uninstalling deletes everything.
- No bank passwords, UPI PINs, OTPs or full account numbers are stored. Only the last 4 digits of an account.
- The listener service is protected by `BIND_NOTIFICATION_LISTENER_SERVICE`, so only Android can bind to it.
- **Not encrypted:** the database, and the backup file, can be read by anyone who has the file or a copy of the phone's storage. The app has no lock of its own; the phone's screen lock is what keeps other people out.
- Test files use made-up sample messages only.

## 11. Testing

`npm test` runs **177 tests** (Node test runner, no phone needed). They use only made-up data.

| File | Covers |
| --- | --- |
| `money`, `dates` | Parsing and formatting money, date edges |
| `paymentParser`, `banks` | Many bank message formats, bank matching |
| `database`, `suggestions`, `paymentDetection` | Migrations and upgrades from older versions, transactions, reports, suggestions, detection sync, duplicates, undo |
| `peopleBalances`, `peopleTools` | Balances, dates, what was left after each entry (`leftText`), sorting and showing people, the name order, similar names, rename and combine, the six kinds on the form, the people offered for money back; how much came back on a person's main side (`backShare`); the person page card numbers and the "Also took" line (`personFigures`) |
| `detectionHealth` | The Payment detection health card lines: what needs a fix, alerts off as a choice, the headline |
| `moveEntryType` | Moving an entry between Expenses and Given & Taken and back (spending, balances, the Loans category never kept on an expense), and the refusal when money back was already received |
| `accountsAndFilters` | Bank accounts and list filters |
| `amountFilter` | Amount filter: quick ranges, typed Min / Max, the history query |
| `repeats` | Grouping repeat purchases |
| `dayGroups` | Lists split into Today, Yesterday and dates in order, and each day's money out and in |
| `dayStats` | Reports Days: per day average, biggest day and empty days counting only days up to today, averages to the rupee, each weekday's average and the top one, the four weeks with their labels and the weeks still ahead |
| `categoryOrder` | The categories offered on the Review full card: picked first, then recently used, then A to Z; Income last for money paid and after the picked one for money received; nothing left out |
| `moreLines` | The More tile lines: shop dues, bank accounts, detection working or how many fixes, backup age and "Backup due" (the same 7 day rule as the Expenses reminder, only when there is something to save), categories in use |
| `filterCounts` | Filters counts per choice keep the other filters but not their own group; all filters combine; an empty list counts 0; `countFilters` counts the filters that are on |
| `dialogQueue` | Popups show one at a time in order with their answers, Back answers null, the look follows the buttons, the fallback before the host is on screen |
| `reviewChoices` | What a waiting payment becomes from the choices on its Review card, which ones Add all takes, the kind a waiting payment starts on (`startKind`) |
| `namesAndBackup` | Remembered names (after a rename and a later edit too), backup and restore |
| `shopAccounts` | The diary rule, spending exclusions, shop payments from bank SMS, backup of shop accounts |
| `autoBackup` | Automatic backup rules (one a day, file names, keeping the newest 7, never touching other files), this phone's settings kept out of backups and kept through a restore |
| `shopRulesAndUndo` | Shop accounts that cannot go below zero, editing and removing a shop account, Undo keeping an edit, the version 7 name cleanup |
| `deleteAndEditRules` | Deleting a bank payment, editing or deleting money given or taken, the hidden Loans category, names, restoring an old backup, Add all stopping partway |
| `manageCategories` | Rename (unique, built-in ones refused), hide and pickers, what uses each category, merge moving every reference (also old rows of removed features, added by SQL in the test), delete |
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
| `npm run build` | Cloud build of the standalone APK (the app used day to day) |

Rarely needed, so typed in full instead of kept as scripts:

| Command | Result |
| --- | --- |
| `npx expo lint` | Lint only |
| `npx expo-doctor` | Checks package versions against the SDK |
| `npx expo start` | Dev server for the development build |
| `npx eas-cli@latest build --profile development --platform android` | Cloud build of the development client APK |

Scripts were simplified on 2026-11-13 from 11 to 5. Old names: `start:go:tunnel` is now `start`, `build:app` is now `build`.

**Windows note:** put Node 24 first on the path before running project commands, for example in PowerShell `$env:Path = "C:\Users\<you>\AppData\Local\nvm\v24.22.1;" + $env:Path`. Other projects on the same PC may use another Node version.

**Installing a build:** open the download link on the phone and tap **Update**. **Never uninstall first**, because that deletes all data. Save a backup (More > Backup & restore) before updating.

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

**Checked on a phone (2026-11-15):** the build with the crash fix opens and runs. Features added after it (Day by day in Reports, the Source field, schema 8) pass automated tests and bundle, but need the next build to be checked on the phone. The automated tests do not cover how screens look or behave.

Other limits:
- Bank sender IDs and formats for most of the 39 banks follow common published formats and are **not verified** with real messages. Kotak debit and BoB messages still need real samples.
- Parsing is regex based and will miss new formats (kept as "unrecognized").
- Android battery management can still stop the listener despite the reconnect logic.
- A typo in a name creates a separate person (the "Same person as...?" hint and Rename help).
- The backup file has no password.
- The app has no lock of its own (App lock was removed on 2026-12-22); anyone who can unlock the phone can open it.
- The nightly automatic backup runs when Android allows it, not at an exact minute; opening the app catches up.
- No dark mode, no crash reporting (by design, no network). Accessibility labels exist on main controls but are not audited.
- `LICENSE` is still the Expo template's file and needs a decision.

## 14. Decisions

| Decision | Detail |
| --- | --- |
| Android only, JavaScript only | Required by the owner |
| Money given and taken is never spending or income | Kept in its own tab, with its own totals |
| Shop payments are not spending | The items already counted on the day taken; otherwise they would count twice |
| Shops kept apart | Shop entries are only on each shop's Statement (More > Shop accounts), not on Expenses or in History, at the owner's request on 2026-12-22. Items taken still count in Spent, with a note on Expenses |
| Each purchase stays one transaction | Grouping repeat purchases is display only, so duplicate checks, edit and Undo keep working |
| Small spends feature removed | Grouping small purchases across shops, quick-add tiles and automatic adding of small UPI payments were built and then removed at the owner's request on 2026-11-11 |
| Import and export of statements (CSV) postponed | By the owner |
| Changes to look and wording are shown first | The owner picks from options before anything is applied |
| Nothing is committed for the owner | The owner decides when and where to commit |
| A delete or edit cannot make a person inconsistent | Money received back or returned may never be more than what there was to receive or return at that time. A person who was already inconsistent can still be edited, so old data is never locked |
| Deleting a bank payment un-adds it | The payment returns to Review payments instead of staying marked as added |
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
