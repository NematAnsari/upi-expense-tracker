# Smart UPI Expense Tracker: Documentation

The complete reference for what the app does, how it is built and the rules it follows.
Everything about the app is defined here. When the app changes, this file changes too (see section 1).

| | |
| --- | --- |
| Last updated | 2026-12-15 |
| Database schema version | 10 |
| Automated tests | 188, all passing |
| Platform | Android only |
| Personal data | Not included here on purpose: no names, account numbers, project IDs or real messages |

## 1. Keeping this document up to date

This file is the single source of truth. Update it **in the same change** as the code, not later.

| If you change... | Update these sections |
| --- | --- |
| A screen, button, label or flow | 4 (Features) and, if it affects counting, 5 (Money rules) |
| On-screen wording | 2 (Wording rules) and the section that shows it |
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

- Add expenses and income by hand in a few taps, with remembered names, purposes and templates.
- Let the app **detect payments from bank SMS and UPI app notifications**, then review and add them with one tap.
- Track **money given to and taken from people**, kept apart from spending and income.
- Keep a running account with a **shop where you take now and pay later** (for example tea paid monthly).
- See monthly totals, spending by category and a comparison with last month.
- Set **monthly budgets** (per category and overall) and keep **repeating entries** such as rent ready to add each month.
- **Back up** everything to a file and restore it, by hand or automatically every day.
- **Lock the app** with the phone's own fingerprint, face, PIN or pattern.
- All data stays on the phone in SQLite. There is no server, no account and no upload.

## 3. Wording rules

The app never shows the words loan, lend, borrow, owe or repay. The internal names (`loan_type`, `lent`...) are unchanged; only what the screen says follows these rules. The source of the wording is `src/domain/entryTypes.js` (type names) and `src/domain/people.js` (balance text).

| Use | Instead of |
| --- | --- |
| I gave money, I took money | lend, borrow |
| Money to receive, Money to return | owed to you, you owe |
| Money received back, Money returned | repaid |
| Remaining amount, Fully settled | outstanding, cleared |

Amounts are always colored: money paid is **red**, money received is **green**. This comes from one `Amount` component and `amountColor()` in the theme. Colors for other meaning (teal for actions, amber for warnings) are never used on amounts.

## 4. Features

### 4.1 Screens at a glance

| Where | Screen | What it is for |
| --- | --- | --- |
| Tab | **Expenses** | This month's spending and income, budget rings, to-do reminders, repeating entries, shop accounts, the list |
| Tab | **Given & Taken** | People you gave money to or took money from |
| Tab | **Reports** | Month: total, ring chart by category. Days: a calendar of spent, received, given and taken |
| Tab | **More** | Review payments and the less frequent screens |
| Opened from tabs | Add / Edit transaction | The form (`transaction/new.js`, `transaction/[id].js`) |
| Opened from tabs | History | Every expense and income entry, any month, with filters |
| Opened from tabs | Person page | One person's balance and statement (`person/[name].js`) |
| Opened from More | Review payments | Detected payments as a checklist: tick, then Add or Ignore |
| Opened from More | Payment detection | One health card (access, battery, alerts) and recent bank messages as short rows |
| Opened from More | Bank accounts | Rename accounts found in bank SMS, add your own |
| Opened from More | Shop accounts, Statement | Take now, pay later accounts (`shops/index.js`, `shops/[id].js`) |
| Opened from More | Backup & restore | Save everything to a file, bring it back, automatic daily backup (`backup.js`) |
| Opened from More | App lock | Switch the lock on or off (`app-lock.js`) |
| Opened from More | Reminders | Return by reminders on or off (`reminders.js`) |
| Opened from More | Categories & templates | Rename, hide, merge or delete categories; edit or delete templates (`categories.js`) |
| Opened from More | Budgets | Monthly limit for all spending and each category (`budgets.js`) |
| Opened from More | Repeating entries | Rent, recharge, subscriptions: the list and the add/edit screen (`repeating/index.js`, `repeating/[id].js`) |

The four tabs use thin outline icons with a small label below. The Given & Taken title bar has an info button that explains why those totals are kept apart.

### 4.2 Expenses tab

From top to bottom:

1. **Month selector** (see 4.13).
2. **Two tiles, Spent and Received.** Each shows the month's total, a small grey count pill, and a **+** to add. In the current month the last line is "Today ₹x" with a pill for today's count, or "Nothing today". Past months leave that line blank.
3. **Budget rings** (only when a limit is set, see 4.14): a row of small rings, swipe for more.
4. **To-do card** (only when something needs you), up to four lines in this order:
   - "Payments to review (N)", first because those are not counted until added.
   - "No bank SMS read for N days" (after 3 quiet days, only when payment detection is set up and has read something before): Android may have stopped the reader. Opens Payment detection.
   - "Need a purpose (N)", which opens History filtered to expenses with no purpose.
   - "No backup saved yet" or "Last backup N days ago" (after 7 days, only when there are entries). Opens Backup & restore.
5. **Repeating this month** card (current month only, when repeating entries exist, see 4.15). It sits after the to-do card so payments to review stay on top.
6. **Shop account strips**, one per shop account (see 4.8).
7. **All / Paid / Received** switch with a count on each.
8. **Search** (shown from 6 entries, or while it has text so it can always be cleared; matches name or purpose) and a **Filters** button. Filters is a bottom sheet: Sort by (Latest, Largest), Category, Paid by, Bank account, **Amount** (quick chips Under ₹100, ₹100–500, ₹500–2,000, Over ₹2,000, plus Min ₹ – Max ₹ boxes for your own range; tapping a chip empties the boxes, typing turns the chip off; both ends included; Min and Max are swapped if typed the wrong way round). When filters are on, a line shows the entry count with Spent and Received.
9. **The list**, one white card. Swipe a row right to edit, left to delete (with confirmation). Repeat purchases share a row (see 4.5). The list only draws the rows on screen, so a busy month stays smooth.
10. **View all in History**.

### 4.3 Add / Edit transaction

Order on the form:

1. **Templates** (Add only, when Paid): tap to fill the form, long press to delete.
2. **Amount**, large. Under it, on Add with Paid selected, the **Split with someone** pill (see 4.4).
3. **Type choice** (picked design 3, "Paid / Received, then kind"). Two rows, so any of the six kinds can be saved from anywhere:
   - **Paid | Received**, then **What is it?**: Spent · Gave · Paid back (paid) or Income · Took · Got back (received). Switching Paid | Received starts that side as Expense or Income.
   - **Moving an entry:** Edit any entry and change its type to move it between Expenses and Given & Taken, either way (an expense becomes I gave, money taken becomes income...). Money given or taken is saved under the hidden "Loans" category, so moving it to an expense clears the category (you choose one) and to income picks Income; an expense category is kept while you switch back and forth. Moving is refused when it would leave money back larger than what was open (`checkPeopleChange`), for example money given that was already paid back. Rule: `categoryAfterTypeChange` in `src/domain/transactionForm.js`. Shop entries keep their type.
   - Where the form was opened only sets the starting type: Expenses starts on Expense (Home's "Add income" on Income), Given & Taken on I gave or I took. Editing starts on the entry's own type.
   - **A bank payment** (Review details): Paid | Received is hidden, because the bank message already says which; only What is it? shows.
   - **Fixed text, no choice:** money received back or returned opened from a person's page (the person is fixed too), a shop payment ("Payment to Raju Tea") and something taken at a shop ("Pay later at Raju Tea").
   - **Returned / Received back:** the name line becomes a **person field** (label "Received from" or "Paid back to"): the chosen person with round initials and ▾; tapping it opens a sheet ("Who paid you back?" / "Who did you pay back?") listing only the people with money open on that side, with what is left ("₹1,500.00 left to receive"). No typing, so the name always matches. Under the field: "₹1,500.00 left to receive", or "No one has money to return to you right now." (the field is then disabled), or a hint when the name is not one of them (for example from a bank message). When editing, the entry's own amount counts as open again. Saving more than is left is still refused by `checkReturnAmount`. Code: `src/components/form/PersonPicker.js`; rule `openPeopleFor` in `src/domain/people.js`. From a person's page the person stays fixed as before.
   The screen title follows the choice ("Add Expense", "Money Given", "Edit Shop Payment"...). Choices: `src/components/form/formChoices.js` (`SIDE_CHOICES`, `KIND_CHOICES`, `typePickerFor`), the six kinds in `ACTIVITIES` (`src/domain/transactionForm.js`); the same words as the Review checklist.
4. **Category**, a row of icons to scroll and tap, with **+ New**. Hidden for money given or taken (saved under the hidden "Loans" category) and for shop payments.
5. **Details card:** name (Paid to whom? / Received from whom? / Person's name), What for? (Note for given or taken), and **Return by** for I gave or I took. Past names and purposes appear as suggestion chips; picking one can fill an empty category. For people, "Same person as Rahul Kumar?" appears when a similar name exists.
6. **More details card** (always open): payment method (UPI, Cash, Card, Other), bank account (+ New), date and time as two pills (future dates are blocked), UPI reference, **Source** (where the money came from or went; typed by you, or filled in for a payment from a notification as the app and the bank, for example "SMS · Kotak Mahindra Bank" or "Google Pay · Bank of India", which you can still change; kept the same on every part of a split), notes.
7. **Save as template** (Add, Paid only) and **Delete** (Edit only).
8. A **Save bar** fixed at the bottom. It rides on top of the keyboard.

Validation (`src/domain/validation.js`):

| Rule | Detail |
| --- | --- |
| Amount | More than ₹0, at most 2 decimals, at most ₹1,00,00,000 |
| Category | Required (set automatically for given or taken) |
| Date and time | Not in the future (one minute of tolerance) |
| Type | Must match the direction (paid or received) |
| Name | Required for money given or taken. Saved with one space between words, so "Rahul  Kumar" and "Rahul Kumar" are one person |
| Return by | Only kept for I gave or I took, and not before the entry's day |
| Money received back or returned | Cannot be more than the remaining amount (`checkReturnAmount`) |
| Editing or deleting money given or taken | Cannot leave money received back or returned larger than what there was to receive or return at that time (`checkPeopleChange`). Example: ₹1,000 given and all paid back cannot be lowered to ₹500, deleted or turned into money taken. A person who was already inconsistent before (for example from an entry dated in the past) can still be edited |
| Split | Your share must stay above ₹0 (see 4.4) |
| Editing or deleting something taken at a shop | Cannot leave more paid than taken at that shop (`checkShopChange`) |

A fast double tap on Save cannot save twice (a ref guards it). If saving fails, the error shows and everything typed stays.

**Double-entry check on Save.** When you add something by hand (not from a bank payment), the app looks for a waiting bank payment with the same amount and direction within 24 hours (a split is compared by its total). If one is found (the closest in time), the phone asks "Is this the same payment?": "A bank payment of ₹500.00 to RAJU TEA was detected today at 3:05 PM. Yes: it is saved once (the bank payment leaves Review). No: both are kept." **Yes, same** saves your entry and marks the bank payment added with it (empty UPI reference and bank account are filled from it, the name is remembered). **No, keep both** saves it and that bank payment never asks again. Closing the question saves nothing. The payment method is not compared, so a cash entry can also be asked about. Code: `src/domain/doubleEntry.js`, `src/db/detected.js`.

### 4.4 Split payment

For one payment where part was yours and part was for other people, for example a ₹1,000 train ticket where ₹400 was for a friend.

- Tap **Split with someone** under the amount (Add only, Paid only). The pill turns teal ("Split ✕"); tap it again to remove the split.
- A **Split card** appears under the type choice: your share (updates as you type), a bar of your share against theirs, and one row per person (initials, name, amount, remove), plus **+ Add person**.
- On save, **your share is saved as an expense** and each other person's share is saved as **money given** to that person. All parts share `split_group` (the id of your share) and are saved together or not at all.
- From Review details on a detected bank payment, the same split works, and Undo removes all parts.
- Deleting one part asks: **Only this one** or **All N parts** (your share and what was paid for others). Editing one part carries what the parts share to the others: date and time, payment method, bank account and UPI reference. Amounts, names and categories stay each part's own.

### 4.5 Repeat purchases

Display only. Every purchase stays its own transaction, so totals, UPI matching, edit and delete are unchanged.

- Entries with the **same name** (shop or purpose, ignoring capitals and extra spaces), **category**, **direction** and **day** share one row: "Chocolate (3), −₹90.00, 9:10 AM to 6:40 PM".
- Tap the row to open it and see each purchase (time, how paid, amount). Each can be swiped to edit or delete.
- Entries with no name never group. A single entry is a normal row. A payment to a shop account never joins the purchases it pays for.
- Used on the Expenses tab and in History. Sorting by Largest orders groups by their day total.

### 4.6 History

Opened from Expenses ("View all") and More. Lists expenses, income and **payments to shop accounts** (under All and Paid, row "Payment to XYZ Tea"), so a wrong shop payment can be found and edited or deleted here like any entry (tap or swipe right to edit, swipe left to delete; Pay's limit still applies). Shop payments are never counted in Spent. Money given or taken is not here (except in the day view below). Done with `withShopPayments: true` on `listTransactions`; the Expenses tab and reports still leave shop payments out.

- Search by name, shop or purpose (plain substring match, so `%` and `_` are not wildcards).
- Month selector, or **All months** from the Filters sheet.
- **All / Paid / Received** chips.
- **Filters** sheet: Sort by (Newest, Oldest), Missing purpose, All months, Category, Paid by, Bank account, Amount (the same chips and Min / Max boxes as Expenses; done in the database query, `minPaise` / `maxPaise` on `listTransactions`).
- A summary line: number of transactions, Spent and Received.
- Links from other screens open it already filtered: "need a purpose" (from Expenses) and a category (from Reports).
- **Day view** (from **See entries ›** on a Reports calendar day): a selected chip **Showing Mon, 3 Nov** lists every entry of that day by the phone's calendar, including money given, taken, received back and returned and shop payments (here **All** means every kind; Paid and Received still narrow it). Those rows read like "Gave money to Amit" with the type ("Gave money") under the name, and are never grouped as repeats. Spent and Received in the summary line still count expenses and income only. Tap the chip (or pick another month, All months, or Clear filters) to go back to the normal month view.
- The list only draws what is on screen, which matters with All months.

### 4.7 Given & Taken

Money you gave to people and money you took from people. None of it is spending or income.

**The tab**
- Two tiles, **Money to receive** and **Money to return**, each with a **+** to add and a line "Given today ₹x" or "Taken today ₹x" (or "Nothing today").
- A **Money given (n) | Money taken (n)** switch. Each list shows people with the remaining amount, a status icon (amber clock while pending, green tick once settled), how long it has been open, the totals ("Gave ₹59,000", "Got back ₹2,000"), the start date and, if set, **Return by** or **Overdue**.
- Fully settled people come last. Swipe a person right to record money received back or returned.
- **Search** appears from 6 people, or while it has text. **Filters** sheet: Show (All, Pending, Settled), Sort by (Latest, Largest, Oldest pending) and Amount (same chips and boxes; matches the amount left on each person's row, so settled people drop out while it is on).

**The person page**
- A card with initials, the name, a Pending or Settled tag, and a pencil to **rename or combine** (typing the name of someone already in the list merges the two; it changes money given and taken entries only).
- The remaining amount (big), when it started and how long it has been open, the **Return by** line, and two total tiles ("Total given | Received back" or "Total taken | Returned").
- Round buttons (52px grey circles with icons, like the payment cards): **Got back** / **Paid back** (money received back or returned, with the name and the remaining amount filled in), **Remind** (shares a friendly message, only for money to receive), **Gave more**, **Took more**.
- **Summary:** a ring with the share that came back, since when, when money last came back, and the entry count.
- **Statement:** every entry oldest first, with "→ ₹50,000.00 left" after each. Swipe right to edit, left to delete.

**Return by (optional)**
- Set on an I gave or I took entry. Stored as the end of the chosen day.
- Shown as "Return by 9 Nov", or in red "Overdue by 3 days". Only the date set since the current amount opened counts, so an old date from a settled round never marks new money overdue. A settled person shows no line.
- There is no reminder notification (see 14).

**People matching:** by name, ignoring capitals and spaces at the ends (`lower(trim(merchant))`).

### 4.8 Shop accounts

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

**On the Expenses tab:** one slim strip per account: icon, name, "₹2,500.00 due · 38 this month ›" and a **+ ₹40** button. The button opens a sheet with the last amount filled in and a **Date** pill (Today, or pick an earlier day); saving adds the item (shown in lists as "Pay later"). Tap the rest of the strip for the Statement.

**Statement page:** the amount due (big) with a breakdown ("₹1,000 from Oct + ₹1,500 in Nov"), **+ ₹40** and **Pay** (UPI or Cash, with the same Date pill). Under it, **Edit account** opens a card to change the shop name (also written on its entries and remembered names), the usual amount and the amount already due (not below what is already paid); an account with no entries can be removed there. Below, one folding row per month, newest first and open: due at the end, three figures (From last month, Taken · N times, Paid) and the entries by day. Swipe to edit or delete.

**Paying from a bank SMS:** on the Review card, money paid shows a **Shop** choice (when at least one shop account exists). The bank name is remembered for next time (see 4.10). A payment edited later is titled "Edit Shop Payment" and cannot be turned into something else.

**Where shop entries show up**

| Entry | Spending | Expenses list and History | Statement |
| --- | --- | --- | --- |
| Item taken (purchase) | Yes, on its day | Yes, as "Pay later" | Yes |
| Payment to the shop | No | No | Yes |
| Already due | No | No | Carried over |

Items taken need no purpose, so they never appear under "Need a purpose". Both sheets (**+ ₹40** / Add and **Pay**) have an optional **Purpose** box ("For example: tea, biscuits", "For example: October bill"); it is saved on the entry, and the category stays the shop's.

### 4.9 Reports

A switch at the top picks **Month** (one month at a glance, built to be understood quickly), **Days** or **Year**.

- **Month card:** "Spent in November", the total (large), the change from last month ("▲ ₹2,000 more than Oct" in red, "▼ ... less" in green, "Same as Oct", or "Nothing spent in Oct to compare"), a **ring** of spending by category (top five plus a grey "Other categories"; nothing is written inside it), a two-column legend with each name and %, then "Received ₹x · N expenses".
- **Where it went:** every category with its color dot, expense count, amount and %. Tap one to see its entries in History for that month.
- **Given & Taken:** one card with Money to receive and Money to return as full-width lines and a "View all ›" link (shown only when there are people). All time, never part of spending or income.
- With no expenses in the month, an empty state explains how to add one.
- **Days:** pick **Spent**, **Received**, **Given** or **Taken**. The month total for that choice and its entry count show on top, then the month as a calendar (weeks start on Sunday). Each day with money shows a short amount (₹950, ₹1.2k, ₹1.5L) on a teal tile; bigger days are a deeper teal. Tap a day to see all four of its totals (only the ones that are not zero). If the day has any entry, **See entries ›** under the totals opens History for that day with every kind of entry (section 4.6). Spent and Received follow the money rules (section 5); Given and Taken count new money given or taken only, not money received back or returned. Changing the month clears the tapped day. Code: `getDailyTotals` in `src/db/reports.js`, `src/components/sections/DayCalendar.js`.

- **Year:** a year switcher ("‹ 2026 ›", the same round arrows as the month selector; not past the current year, back without limit; it opens on the year of the month you were viewing). A card "Spent in 2026" with the year's spending (red), 12 teal bars (one per month, sized against the biggest month; empty months a thin grey line; month initials below), then one line per month, newest first (the current year stops at the current month): spent (red), "Received ₹x · Given ₹y · Taken ₹z" (grey) and "Most on <category>" (left out with no spending). A month with nothing says "Nothing". Tap a bar or a month line to open it in **Month**. Totals follow the Day by day rules. Code: `getYearTotals` in `src/db/reports.js`, `src/components/sections/YearReport.js`.

The ring colors were checked for color-blind safety, and every slice is also named with its percentage.

### 4.10 Review payments, remembered names, bank accounts

**Review payments** (More tab, banner at the top with the waiting count)
- Payments found in bank SMS and UPI app notifications, as **cards you add right there** (the same card as on Payment detection, `WaitingPaymentCard`), newest first, grouped by day ("Today", "Yesterday", "25 Oct"). See section 8 for how they are found. It replaced the tick list (design 8) on 2026-12-01.
- **Each card:** the icon on the left is the category (a small ▾; tap it for a grid of category icons), the name, "Food & Dining · 3:05 PM", the signed amount and **ⓘ**. Round buttons say what it was: **Spent · Gave · Paid back**, plus **Shop** when shop accounts exist (money paid), or **Income · Took · Got back** (money received). Gave / Took / Paid back / Got back show a person icon and a ✎ to type the name (for Paid back / Got back the same person field as the form, with its sheet and what is left); Shop shows the shop with a ✎ to pick another. A short note when needed (may be added already, a possible repeat, a repeating entry). **Ignore** and **Add**; problems (no category, no name, more than is left or due) show on the card.
- What a card starts with: your pick, then the money-back suggestion, then the remembered shop, then the remembered given or taken, then Spent / Income (`typeOf`). Every change on a card is kept in the screen's picks, so the full card and Add all use the same choices.
- **Add all N** (top right, "Add N ready" when some need a look): adds every card that needs no check (no possible repeat, not maybe added already, not money back, not a shop payment, has a category, a name for money given or taken) with what its card shows, without a question; Undo covers it. Rule: `canAddInBatch`. The others are added one by one.
- **ⓘ** opens the full card in a bottom sheet (it scrolls when tall and stays above the keyboard for "+ New"): Add, Ignore, Same, Not the same and Review details work as before. Closing it updates the card.
- The full card is laid out like the form: name and signed amount; a choice bar (**Spent | Gave | Paid back** for money paid, **Income | Took | Got back** for money received, plus **Shop** when shop accounts exist); Category icons with + New (hidden for given, taken and shop); read-only lines (Payment method, Bank account, Date & time, UPI reference, Found in); the main button; links **Review details**, **Ignore**, **Bank message**.
- **"You may have added this already"**: a waiting payment with the same amount and direction as an entry you typed by hand (not linked to any bank payment, not a split part) within 24 hours, and different UPI references never match. The card shows "You may have added this already: ₹500.00, Raju Tea, 2:58 PM" (the date too when another day) with **Not the same** and **Same**. Same links the bank payment to your entry without a new one (it fills an empty UPI reference or bank account; Undo puts the payment back and clears only what it filled). Not the same hides the note for good (`match_dismissed`). Add on such a card asks "Add this anyway?" first; Add all leaves it out. A card never shows two warnings.
- **Possible duplicates** show a warning with the payment they look like; Ignore is the main action and Add anyway asks first.
- Add, Ignore and Add all show an **Undo** bar for a few seconds; Undo after Add all brings back all of them. Undo keeps an entry you changed after adding it, and says so. If Add all stops partway because of an error, Undo is still offered for the payments already added.
- A payment you added and later **delete** (from a list or its edit screen) comes back here to be reviewed again, instead of staying marked as added.
- Category suggestions never use the hidden **Loans** category, whether they come from a past entry, remembered names or the form's name and purpose chips.
- If the name matches a person with money still open, the card suggests Money received back or Money returned (only when the amount fits the remaining amount) and says why.
- **Repeating entry match:** a waiting payment of money paid with exactly a repeating entry's amount, within 3 days of its day (in the payment's month or the month either side, so rent paid on 30 Oct counts for 1 Nov), and not yet added or skipped for that month, shows a teal note under the name: "Looks like your Rent. Adding it marks Rent as done for November." Adding it as an expense (Add, Review details then Save, or Add all) marks that month added with the new entry. If Add all takes two payments that match the same month, only the first is linked. Undo un-marks it. Possible duplicates never match. Rule: `findRepeatingMatch` in `src/domain/repeating.js`.

**Remembered names** (table `name_memory`)
- When you add a detected payment, the app remembers, for the bank's spelling of the name ("RAHUL KUMAR S"): your spelling ("Rahul"), the category (expenses and income), and the type (I gave, I took, or the shop account).
- The next payment with that name arrives filled in, with a line "Bank shows "RAHUL KUMAR S" · filled from last time".
- Order of choice on a card: your pick, then the money-back suggestion, then the remembered shop, then the remembered given or taken, then expense or income. Possible duplicates ignore the remembered type.
- Editing the saved entry later updates what is remembered, and renaming a person updates it too.

**Bank accounts:** created automatically from the bank name and last 4 digits in messages. Tap one to give it a friendly name. **+ Add account** adds one by hand.

### 4.11 Backup and restore

More > Backup & restore.

- **Save backup file** writes one JSON file and opens the share sheet (Google Drive, WhatsApp to yourself, email). The screen shows when the last backup file was made (the app cannot know whether you then saved it somewhere, and says so). Keep the file off the phone.
- **Choose backup file** reads a file, checks it, then asks before replacing everything on the phone. It shows how many entries the file has and how many the phone has now. Restoring is all or nothing, and it also clears payments waiting for review.
- **Undo last restore:** just before a restore, a copy of what was on the phone is kept in the app's own storage (only the latest one). The screen then offers "Undo last restore", which brings it back and uses the copy up.
- Included: categories, bank accounts, shop accounts, templates, all transactions, remembered names, settings, budgets, repeating entries and their months. Not included: the captured bank messages (they hold raw SMS text; what you added from them is in your transactions).
- A backup from an older database version restores with defaults for new columns (and no budgets or repeating entries before version 9), and the built-in categories it lacks (Income, Uncategorized, Loans) are added, so money given or taken can still be saved. A backup from a newer version is refused, and so is a file with no categories (it is treated as damaged).
- The file is **not encrypted or password protected**. The screen says so.
- Format: `{ app: 'upi-expense-tracker', format: 1, schemaVersion, createdAt, tables: {...} }`. Code: `src/db/backup.js`, `src/services/backupFile.js`.
- Settings that belong to this phone only (the App lock switch and the automatic backup folder, keys starting with `device_`, see `src/db/phoneSettings.js`) are never written into a backup file, and a restore leaves them as they are.

**Automatic backup** (a card on the same screen; off until you switch it on)
- **Back up every day:** the first time you switch it on, Android's folder picker opens. Pick a folder once, ideally one that Google Drive or another app keeps in sync, so a copy also lives off the phone. Android remembers the permission. Today's file is saved straight away, so you can see the folder works.
- **When it runs:** around midnight, through Android's background work (`expo-background-task`, asked for about once a day). **Android decides the exact time**: usually at night while the phone is idle or charging, and a phone maker's battery saver can skip it. If a day was missed, the backup runs the next time you open the app. So at most one day can be missed, never more.
- **Files:** one per day, `expense-auto-backup-YYYY-MM-DD.json` (a second run the same day replaces it). The newest **7** are kept; older automatic files are removed. Other files in the folder, including backups you saved by hand, are never touched.
- The card shows the folder, the last automatic backup time, and the reason if the last try failed (for example the folder was deleted). **Change folder** picks another one.
- A successful automatic backup also counts as "last backup", so the Expenses reminder stays quiet.
- Code: `src/services/autoBackup.js` (writing and cleaning up), `src/services/autoBackupTask.js` (the nightly task, defined from the entry file `index.js` so Android can run it without opening a screen), `src/domain/autoBackupSchedule.js` (the rules), `src/db/phoneSettings.js`.

### 4.12 App lock

More > App lock. One switch, **off** until you turn it on.

- Uses the **phone's own unlock**: fingerprint, face, PIN, pattern or password. There is no separate app PIN to remember or forget. Anyone who can unlock the phone can also open the app.
- **When it asks:** when the app opens, and when you come back after being away for **1 minute** or more. The screens stay loaded underneath, so you return to where you were.
- **The lock screen:** a padlock, "Expense Tracker is locked" and an **Unlock** button. The phone's prompt opens by itself; if you cancel it, tap Unlock to try again.
- **Turning it on or off** asks you to confirm with the phone's unlock first. It cannot be turned on when the phone has no screen lock; the app says to set one in the phone's settings.
- The More tab's App lock row says whether it is on.
- It protects the app on this phone only. A backup file is separate and has no password.
- Code: `src/components/wrappers/AppLockProvider.js` (`AppLockProvider`, wrapped around all screens in `_layout.js`), `src/app/app-lock.js`. Package: `expo-local-authentication`.

### 4.13 Small interface behavior

- **Month selector:** a calendar-style tile with the month and year, round arrows, and a month name you can tap to open a **month grid** (year arrows, 12 months, "Go to this month"). You cannot go past the current month.
- **Keyboard:** Android draws apps edge to edge, so the screen no longer shrinks when the keyboard opens. `react-native-keyboard-controller` keeps the box you type in above the keyboard on the form, the person page, Bank accounts, Review payments, Shop accounts, Budgets and the repeating entry screen. The form's Save bar rides on top of the keyboard.
- **Swipe rows:** right edits, left deletes (always with confirmation). Needs `react-native-gesture-handler` (the root layout wraps the app). Deleting works the same from every list and from the edit screen (`useDeleteTransaction`):
  - a payment that came from a bank SMS goes back to Review payments;
  - a part of a split asks whether to delete only it or all parts;
  - money given or taken is refused, with the reason, when deleting it would leave money received back or returned larger than what there was at that time;
  - something taken at a shop is refused when deleting it would leave more paid than taken.
- **Look shared by every screen (design pass 2026-12-01):** white cards with radius 18 (`radius.card`) and no border on the grey background (`Card.js` and every hand-built card); section labels small, bold, grey, sentence case; buttons are pills 46px tall (`Button.js`: teal main button, a white outlined pill for secondary); teal only for the main action and selections; amounts red for paid, green for received (spending bars and the day calendar follow the kind's color, not teal); chevrons › at `fontSize.lg` on rows you can tap; tap targets at least about 36 to 40px. Short wording: tips like "Swipe right to edit, left to delete."; "entries" instead of "transactions" on screen; "Undo" in the Undo bar.
- **One set of type words** everywhere you choose a type: money paid **Spent · Gave · Paid back** (plus **Shop**), money received **Income · Took · Got back** (`ACTIVITIES` labels in `src/domain/transactionForm.js`, used by the form, the Review full card and the waiting cards). The money-back button on Given & Taken and on a person's page says **Got back** or **Paid back**.
- **Counts and today lines** use a shared grey pill (`CountPill`).
- **Empty, loading and error states** use shared components (`components/basics/ScreenStates.js`).
- **Back button from a notification:** a screen opened straight from a notification or link (Review payments from "Payment detected", a person's page from a reminder) opens with the tabs underneath, so it has a back arrow and Android's back gesture returns to the app instead of closing it (`unstable_settings.anchor = '(tabs)'` in `src/app/_layout.js`).
- **App icon and splash screen:** the icon is a white wallet with a ₹ on the app teal (`#0F766E`), also used as the round and themed Android icons. On opening, the splash shows the same wallet on teal; it stays until the database is open (`HideSplash` in `_layout.js`) and then fades out (about 0.4 seconds), so there is no blank white flash. If the database cannot open, the splash hides so the error message shows. Expo Go shows neither: check them in a real build.

### 4.14 Budgets

More > Budgets (`budgets.js`). A monthly limit for **All spending** and for each spending category (not Income, not the hidden Loans category).

- Each row has a ₹ box with "No limit" as placeholder. A box is saved when you leave it, tap Done, or leave the screen (on Android, hiding the keyboard with Back does not leave the box, so leaving the screen saves too). An empty box, or 0, removes the limit (`parseLimit` in `src/domain/budgets.js`). A wrong amount shows its error under the box. The note says "Each month starts fresh. Leave a box empty (or 0) for no limit."
- Spending counts exactly like the app's spending (`IS_SPENDING`: no money given or taken, no shop payments; a shop item counts on its day, your share of a split counts).
- **Expenses tab rings** (design 3, "Rings"): for the month being viewed, a row of small rings under the Spent and Received tiles, only when at least one limit is set. "All" first when the overall limit is set, then categories with a limit, the most used share first. Each ring shows the name and "₹600 left" or "₹1,200 over". **Teal** while fine, **amber** from 80%, **red** over the limit.
- Tapping a category ring opens History filtered to that category and month (money paid). Tapping "All" opens History for that month's money paid.
- Code: `src/db/budgets.js`, `src/domain/budgets.js` (color, left text, ring order), `src/components/sections/BudgetRings.js`.

### 4.15 Repeating entries

Fixed monthly expenses such as rent, a phone recharge or a subscription. Money paid only.

- **Setup:** More > Repeating entries (`repeating/index.js`): each entry with "Every month on the 1st" and its amount, then "+ Add a repeating entry". Tap one to edit (`repeating/[id].js`): name, amount, day of the month (1 to 31; on a shorter month its last day is used, so the 31st is the 28th in February), category, payment method and bank account (the same lines as the form's More details). Edit also has **Delete repeating entry** (asks first; entries already saved from it are kept).
- **Expenses tab card "Repeating this month"** (design 2, "Month card"), current month only. Header right: "1 of 3 added". Each line: name, "₹8,000.00 · 1st" (the day it falls on this month), and on the right:
  - "✓ Added 1 Nov" (green, the date of the saved entry);
  - "Skipped" (grey; tapping it takes the Skip back);
  - on its day or after: **Skip** (grey text) and **Add** (teal pill);
  - before its day: "Due tomorrow" or "Due in N days".
- **Add** opens the add form filled in (amount, category, name as both name and purpose, payment method, bank account). Saving it marks the month added with that entry, in one database transaction. Changing the type to money given or taken does not mark it.
- **Skip** marks the month skipped; nothing is saved.
- **Deleting** the added entry (from any list, its edit screen, or Undo on Review) shows the month as due again: the month's row is removed through its foreign key (`ON DELETE CASCADE`).
- A matching bank payment on Review payments can mark it too (see 4.10).
- Code: `src/db/repeating.js`, `src/domain/repeating.js` (due day, month lines, Review match, form check), `src/components/sections/RepeatingMonthCard.js`.

### 4.16 Return by reminders

More > Reminders. One switch, **Return by reminders**. It shows off until you turn it on and Android allows notifications (asked once).

- For each person with money not settled and a **Return by** date, a phone notification at **9 AM the day before** and **9 AM on the day**. Android may show it a few minutes late (exact-time alarms need an extra permission the app does not ask for).
- Wording: title "Money to receive tomorrow", "Money to receive today", "Money to return tomorrow" or "Money to return today"; below it "Ravi · ₹500 · return by Sat, 16 Nov" (or "return by today"). The amount is what is left.
- Tapping a reminder opens that person's page, also when the app was closed.
- Reminders are refreshed when the app opens and whenever the Expenses tab, the Given & Taken tab or a person's page opens, so a new, edited, settled or deleted entry is picked up. Only this feature's notifications are replaced. At most the 100 soonest are scheduled (Android's limit).
- **Overdue** (the date has passed and money is still left): shown in red on the person's row and page ("Overdue by 3 days"). There is no overdue line on the Expenses screen any more (removed 2026-12-01 on request).
- The switch is a setting of this phone only (`device_return_reminders`), so it is not in backups.
- Notification icon: a white wallet (`assets/notification-icon.png`), teal accent.
- Code: `src/domain/returnReminders.js` (what to schedule; tested), `src/services/returnReminders.js` (`expo-notifications`), `src/app/reminders.js`.

### 4.17 Categories & templates

More > Categories & templates, with a switch: **Categories | Templates**.

- **Categories:** first a **+ Add category** line (tap it, type the name, Add), then every category A to Z, each with its icon and "48 entries" or "Not used yet". Tap one for a sheet: **Rename**, **Hide from the pickers** (or show again), **Merge into another category**, **Delete**. Hidden ones are listed at the end ("Hidden (1): Gifts", Show).
- **Hide:** the category is left out of every picker (form, Review card, Filters, Budgets, Repeating entries, shops, templates) and is never suggested, but entries keep it and lists and reports still show it. A form editing an entry that uses it still shows it as selected.
- **Merge, or Delete when something uses it:** pick where its entries go, then confirm ("Move 21 entries from Groceries to Food & Dining and delete Groceries?"). Everything moves in one step: entries, templates, repeating entries, shop accounts and remembered names; a budget moves unless the target has one. An unused category is just deleted.
- **Built-in:** Income and Uncategorized say "Built-in category" and cannot be changed; the internal category for money given and taken is not listed.
- **Renamed defaults** keep their keyword suggestions (the 13 starting categories are known by their order). Their icon becomes the general one after a rename.
- **Templates:** name, category and amount ("Amount typed each time" when none). Tap one to rename it, change its amount or category, or delete it.
- Code: `src/app/categories.js`, `src/db/categories.js`, `src/db/templates.js`, `src/domain/manageCategories.js`.

### 4.18 Payment detection

Opened from More (picked design 1, "Health card"). Code: `src/app/payment-detection.js`, `src/components/sections/DetectionHealthCard.js`, `src/components/rows/CapturedMessageRow.js`, rules in `src/domain/detectionHealth.js`.

- **Health card** on top: "Payment detection is working" (green) or "Detection needs 1 fix" (amber), and "Last bank message: 30 Nov, 3:05 PM". Under it three short lines:
  - **Notification access:** On, or Off with **Fix** (opens Android's notification access list) and the "Restricted setting" steps with an Open app info link.
  - **Battery:** Unrestricted, or Restricted with **Fix** (opens app info) and the step "open Battery and choose Unrestricted".
  - **Payment alerts:** a switch. Off is your choice, not a problem ("payments still wait in Review"). Turned on but blocked by Android shows **Fix** instead. An old app build says "Needs the latest app build".
  - Long help text shows only for a line that needs fixing. A privacy line at the bottom: only payment notifications are kept, never OTPs; nothing leaves the phone.
- **Waiting · N:** every waiting payment as a card you add right there (`src/components/sections/WaitingPaymentCard.js`), few words and mostly icons:
  - Top line: the **icon on the left is the category** (a small ▾ in its corner; tap it to open a grid of category icons and pick one), the name, "Food & Dining · 3:05 PM" (another day: "30 Nov, 3:05 PM"), the amount (−₹40.00 red / +₹500.00 green) and **ⓘ** (opens the details sheet).
  - Three big round buttons with one word each; the chosen one is teal. Paid: **Spent · Gave · Paid back**. Received: **Income · Took · Got back** (the six kinds, `ACTIVITIES`). It starts on the money back suggestion or last time's choice for this name, else Spent / Income.
  - Gave, Took, Paid back or Got back: the left icon becomes a person icon. Gave / Took: the name gets a ✎ (tap to type the person; the box opens by itself when there is no name). Paid back / Got back: a person field opens a sheet with only the people with money open on that side and what is left, with "₹800.00 left to receive" under it (`PersonPicker`).
  - A short note when it helps: "You may have added this already: ... Tap ⓘ to link it.", "May be a repeat of a payment already in your list.", or the repeating entry it matches.
  - **Ignore** and **Add** (wide, teal). Errors ("Choose a category.", "Enter the person's name.", more than is left) show on the card.
- **Earlier:** the other bank messages (newest 50) as quiet rows in one rounded card (`src/components/rows/CapturedMessageRow.js`): a small status icon, the name (or the message's first line when it is not a payment), "Added · 30 Nov, 11:20 AM" in the status color (Added, Ignored, Duplicate, Not a payment), the amount and ›. Tap a row to open its sheet.
- **Details sheet** (`src/components/sections/MessageSheet.js`, rules in `src/domain/messageActions.js`). On top, what the app read: amount, To / From, bank account, UPI reference, Came from (SMS, Google Pay...), time; for a message that is not a payment, "Why skipped". **Show message** (the full text, selectable) and **Share masked**. A note: "Saved as: Paid to DMart, ₹250.00", "The saved entry was deleted." or why a duplicate was skipped. Then the actions for that kind (the first is the main button, each with a one-line explanation):

  | Message | Actions |
  | --- | --- |
  | Waiting (from ⓘ) | **Edit and add** (the full Add screen, with the kind and the name chosen on the card), **Already saved** (only when an entry typed by hand matches; links it, no new entry), **Ignore**, and an Open Review payments link (for shop payments and anything else Review does) |
  | Added | **Open saved entry** (edit or delete there) |
  | Ignored | **Add now** (back to Waiting, as a card at the top), **Review again** |
  | Duplicate | **Open the first one** (the saved entry with the same UPI reference; Review payments when the first copy is still waiting), **Add anyway** |
  | Not a payment | **Add from message** |

  Add, Already saved and Ignore show "Added: Expense, ₹250.00" with **Undo** at the bottom. Add uses the same rules as Review: money back cannot be more than what is left, a possible duplicate or a matching typed entry asks "Add this anyway?", and a payment matching a repeating entry marks that month added. **Add anyway** and **Add from message** open the Add screen with what the message has (date, bank account, source; amount, side, name and UPI when it was a payment; never the UPI reference, so it is not a duplicate again). That entry is saved by itself; the message keeps its status.
- The screen refreshes when opened, when the app comes back from Android Settings, and on pull down. The Review payments, Bank accounts and Refresh buttons are gone (both screens are in More).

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
| Shop item taken | Yes | No | Yes ("Pay later") | No | Yes |
| Shop payment | No | No | No | No | Yes |
| Split | Your share is an expense; each other share is money given | | | | |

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
| `templates` | Quick-add entries (amount optional) | `name`, `amount_paise`, `category_id`, `use_count`, `last_used_at` |
| `accounts` | Bank accounts found in messages | `bank_name`, `last4` (unique together), `nickname` |
| `detected_payments` | One row per captured notification | `capture_id` (unique), `source_package`, `raw_text`, parsed fields, `status`, `possible_duplicate`, `transaction_id` |
| `name_memory` | What you saved for a bank's spelling of a name | `bank_name`, `merchant`, `category_id`, `loan_type`, `shop_account_id` |
| `shop_accounts` | Take now, pay later accounts | `name` (unique), `category_id`, `usual_amount_paise`, `opening_due_paise` |
| `budgets` | Monthly limits. The row with no category is the limit for all spending | `category_id` (unique, NULL for all spending, cascade on delete), `limit_paise` (> 0), `updated_at` |
| `repeating_entries` | Fixed monthly expenses | `name`, `amount_paise` (> 0), `category_id`, `payment_method`, `account_id` (set NULL on delete), `day_of_month` (1-31) |
| `repeating_months` | What happened to a repeating entry in one month | `repeating_id` + `month_key` ('YYYY-MM', together the key; cascade when the entry is deleted), `status` (`added` or `skipped`), `transaction_id` (cascade: deleting the saved entry removes the row) |

Column meanings worth knowing:

- `loan_type`: `lent`, `borrowed`, `lent_repaid`, `borrowed_repaid` (shown as I gave, I took, Money received back, Money returned).
- `status` of a detected payment: `pending`, `added`, `ignored`, `duplicate`, `unrecognized`.
- `shop_entry`: `purchase` (item taken, counted as spending) or `payment` (paying the shop, not spending).
- `split_group`: parts of one split payment share the id of your share.
- `due_at`: the "Return by" date, only used for `lent` and `borrowed`.

Categories: 13 defaults (Food & Dining, Groceries, Petrol & Transport, Shopping, Bills & Utilities, Rent, Health, Entertainment, Travel, Education, Personal Care, Transfers, Other), plus **Income**, **Uncategorized** and **Loans**. Loans is used automatically for money given or taken and for split parts, and is never offered in a category picker. Payment methods: UPI, Cash, Card, Other.

Version history:

| Version | Added |
| --- | --- |
| 1 | Base tables and the 13 default categories |
| 2 | Templates |
| 3 | Bank accounts, detected payments, Income and Uncategorized categories |
| 4 | `loan_type` (money given and taken) and the Loans category |
| 5 | `due_at`, `split_group`, and the `name_memory` table |
| 6 | `shop_accounts`, `shop_account_id` and `shop_entry`, and `name_memory.shop_account_id` |
| 7 | No new columns: names saved with extra spaces inside are made single-spaced, so one person no longer shows as two |
| 8 | `transactions.source_text`. Entries already added from a notification get it filled in (app and bank) |
| 9 | `budgets`, `repeating_entries` and `repeating_months` tables |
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
| App lock | `expo-local-authentication` | ~58.0.2 |
| Return by reminders | `expo-notifications` (config plugin in app.json sets the notification icon and color). Local notifications only, no push | ~58.1.10 |
| Build settings | `expo-build-properties`: keep rules so code shrinking in release builds does not remove the background work parts the nightly backup needs | ~58.0.12 |
| App icon and splash | `expo-splash-screen` (config plugin in app.json). Images in `assets/` | ~58.0.15 |
| Native code | Local Expo module in Kotlin (`modules/upi-notification-listener`) | |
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
    _layout.js                Database, migrations, app lock, keyboard and gesture providers, the Stack
    (tabs)/                   Bottom tabs: index.js (Expenses), given-taken.js, reports.js, more.js
    transaction/              new.js (add) and [id].js (edit)
    person/[name].js          One person's balance, summary and statement
    shops/                    index.js (list and "New shop account"), [id].js (a shop's statement)
    history.js                All expenses and income, with filters
    review-payments.js        Detected payments waiting for Add, Edit or Ignore
    payment-detection.js      Health card (access, battery, alerts) and recent bank messages
    bank-accounts.js          Bank accounts
    backup.js                 Backup and restore
    app-lock.js               App lock switch
    reminders.js              Return by reminders switch
    categories.js             Categories & templates: rename, hide, merge, delete
    budgets.js                Monthly limits
    repeating/                index.js (list of repeating entries), [id].js (add, edit, delete; "new" adds)
  components/
    basics/                   Small building blocks: Amount, Button, Card, Chip, TextField, TextLink, CountPill,
                              ListRow, SegmentedControl, SideScrollRow, SwipeableRow, BottomSheet, ChoiceCell,
                              LineIcon, ScreenStates, UndoBar, MenuLine
    icons/                    icons.js (all outline drawings, OutlineIcon), CategoryIcon, StatusIcon, TabIcon
    form/                     The add/edit form and its parts: TransactionForm, MoreDetailsCard, SplitCard,
                              DueDateInput, DatePill, AmountSheet, AddNameBox, CategoryIconRow, PersonPicker, SuggestionChips,
                              TemplateBar, DetailLine, formChoices, useTemplates
    rows/                     List rows: TransactionRow, TransactionListItem, PersonBalanceRow, AccountRow,
                              CapturedMessageRow (Payment detection's Earlier list)
    sections/                 Larger blocks used by one or two screens: TotalTile, TotalsLine, TodoCard,
                              SearchFilterBar, FilterSheet, MonthSelector, CategoryRing, ShopAccountCards,
                              ShopAccountForm, ShopMonthSection, BudgetRings, RepeatingMonthCard, PersonSummaryCard, PersonStatementRow,
                              PersonIcon, DetectedPaymentCard, DetectionHealthCard, MessageSheet, WaitingPaymentCard,
                              AutoBackupCard, DayCalendar, YearReport, CategoryManageList, CategoryMenuSheet,
                              TemplateManageList, TemplateMenuSheet
    wrappers/                 Wrap the whole app: AppLockProvider, DatabaseErrorBoundary
  constants/                  Theme tokens, default categories, payment methods
  db/                         All SQL, one file per area. migrations.js holds schema versions.
    sql.js                    Shared SQL pieces (what counts as spending, income, the same person)
    transactions.js           Add, edit, delete, list entries
    splitPayments.js          Split payments
    people.js                 Money given and taken: balances, checks, rename
    shopAccounts.js           Shop accounts
    reports.js                Expenses tab and Reports totals
    detectedCapture.js        Moving bank messages from the phone's queue into the database, duplicates
    detected.js               Review payments: list, add, ignore, undo
    nameMemory.js             Remembered names
    budgets.js                Monthly limits and spending against them
    repeating.js              Repeating entries and their months
    accounts.js, categories.js, templates.js, suggestions.js, backup.js, phoneSettings.js
  domain/                     Rules with no UI or SQL, tested alone: validation, entryTypes (I gave, I took...),
                              people, split, repeats, shopAccounts, budgets, repeating, transactionForm, reviewChoices,
                              autoBackupSchedule, categorize, banks, paymentParser, returnReminders, doubleEntry,
                              manageCategories, detectionHealth, messageActions
  hooks/                      useFocusQuery (reload on focus), useAsyncValue, useDeleteTransaction,
                              useUndoableAction
  services/                   detection.js (native listener to database), backupFile.js (file and share sheet),
                              autoBackup.js, autoBackupTask.js
  utils/                      money, dates, text (plural, cleanName, initials), notify (messages, errors,
                              questions), maskText, sourceApps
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
10. **Duplicates:** the same UPI reference as a saved or detected payment is a duplicate. Without a reference, a similar amount, direction and time within 15 minutes is a **possible** duplicate (never merged silently). Two different references are never duplicates. A split payment saved by hand is compared by its **total** (its shares added up), both by time and by UPI reference, because the bank reports the whole amount.
11. **Category suggestion** (`src/db/detected.js`, `src/domain/categorize.js`): what you saved for that name (remembered names), then the category last used for the name, then keyword rules, then Uncategorized. Received money defaults to Income.

Known source behavior: Google Pay posts no notification for money sent, but does for money received. Bank SMS (through Google Messages) is the main source. If a bank sends no SMS and no app notification, the payment cannot be detected and must be added by hand.

## 9. Native module API (`modules/upi-notification-listener/index.js`)

`isAvailable`, `isPermissionGranted`, `reconnectListener`, `isBatteryUnrestricted`, `openPermissionSettings`, `openAppSettings`, `areRemindersEnabled`, `setRemindersEnabled`, `canShowReminders`, `supportsReminders`, `getCapturedNotifications`, `removeCapturedNotifications`, `clearCapturedNotifications`.

The JS side loads it with `requireOptionalNativeModule`, so the app still runs without it (for example in Expo Go), with detection turned off.

## 10. Privacy and security

- Data is stored only on the phone. No network calls for user data. Uninstalling deletes everything.
- No bank passwords, UPI PINs, OTPs or full account numbers are stored. Only the last 4 digits of an account.
- The listener service is protected by `BIND_NOTIFICATION_LISTENER_SERVICE`, so only Android can bind to it.
- "Share masked" on a captured message hides account numbers, UPI IDs and references. It cannot detect names, and the UI says so.
- **Not encrypted:** the database, and the backup file, can be read by anyone who has the file or a copy of the phone's storage. App lock (4.12) keeps people out of the app itself, using the phone's own unlock.
- Test files use made-up sample messages only.

## 11. Testing

`npm test` runs **192 tests** (Node test runner, no phone needed). They use only made-up data.

| File | Covers |
| --- | --- |
| `money`, `dates`, `maskText` | Parsing and formatting money, date edges, masking text |
| `paymentParser`, `banks` | Many bank message formats, bank matching |
| `database`, `suggestionsAndTemplates`, `paymentDetection` | Migrations and upgrades from older versions, transactions, reports, templates, suggestions, detection sync, duplicates, undo |
| `peopleBalances`, `peopleTools` | Balances, dates, summaries, sorting and showing people, the name order, similar names, rename and combine, the six kinds on the form, the people offered for money back |
| `detectionHealth` | The Payment detection health card lines: what needs a fix, alerts off as a choice, the headline |
| `moveEntryType` | Moving an entry between Expenses and Given & Taken and back (spending, balances, the Loans category never kept on an expense), and the refusal when money back was already received |
| `messageActions` | The actions for each kind of bank message, the kind a waiting payment starts on, adding from the sheet (category, name, Loans), a duplicate leading to the entry it repeats |
| `accountsAndFilters` | Bank accounts and list filters |
| `amountFilter` | Amount filter: quick ranges, typed Min / Max, the history query |
| `repeats` | Grouping repeat purchases |
| `reviewChoices` | What a waiting payment becomes from the choices on its Review card, which ones Add all takes |
| `splitReturnByAndBackup` | Split payments, remembered names, return by, backup and restore, audit fixes |
| `shopAccounts` | The diary rule, spending exclusions, shop payments from bank SMS, backup of shop accounts |
| `autoBackup` | Automatic backup rules (one a day, file names, keeping the newest 7, never touching other files), this phone's settings kept out of backups and kept through a restore |
| `shopRulesAndUndo` | Shop accounts that cannot go below zero, editing and removing a shop account, Undo keeping an edit, split parts staying together, the version 7 name cleanup |
| `deleteAndEditRules` | Deleting a bank payment, editing or deleting money given or taken, the hidden Loans category, split duplicates and split delete, names, restoring an old backup, Add all stopping partway |
| `budgets` | Limits saved and cleared (an empty box or 0 clears), the month's spending against each limit (money given or taken and shop payments left out), ring order, colors, left and over text |
| `manageCategories` | Rename (unique, built-in ones refused), hide and pickers, merge moving every reference, delete, renamed defaults keep suggestions, templates edit and delete |
| `doubleEntry` | Match rule (amount, direction, 24 hours, closest, dismissed and linked ignored), Yes and No on Save, Same and Not the same on Review, Add all skips noted cards |
| `yearReport` | Month totals of a year, given and taken counted, returns and shop payments not, top category, empty months, month edges in local time |
| `returnReminders` | Day before and on the day at 9 AM, past times skipped, settled people skipped, receive and return wording, amount left |
| `repeating` | Due day (31st in February), the setup form check, added, skipped, due and later lines, deleting the saved entry un-marks the month, the Review match rule, adding a matched bank payment and Undo, the version 9 upgrade from a version 8 database, backup round trip and an older backup without the new tables |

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

**Expo Go** is for looking at screens. It has its own empty database and no payment detection. To open it, type the `exp://` address by hand in Expo Go (the QR code does not work with this project, because the development client is also installed). Expo's own documents disagree on whether Expo Go includes `react-native-keyboard-controller`, so check keyboard behavior in the real build. App lock and the nightly backup also need the real build to test properly: Expo Go has its own database, and Android only runs background work for the installed app.

**Troubleshooting**
- *"Cannot find native module 'ExpoSQLite'"*: the app that opened the project does not have the SQLite part. Open the address in Expo Go itself, not in another app, and close any old dev server (a second server may be running on port 8081).
- *Phone cannot connect over Wi-Fi:* use the tunnel command.

## 13. Known issues and open items

**No open issues** from the code review of 2026-11-11. Its nine findings were fixed the same day (see the change log). In short:

| # | Was | Now |
| --- | --- | --- |
| 1 | Deleting a payment that came from a bank SMS left it marked "added", so the same payment could never be reviewed again | It goes back to Review payments |
| 2 | Editing or deleting money given or taken was not checked against money already received back or returned | Refused when it would leave money received back or returned too large (4.3) |
| 3 | The hidden Loans category could be suggested for expenses | Never suggested (4.10) |
| 4 | A split entered by hand did not flag its bank SMS as a possible duplicate | Compared by the split's total and by UPI reference (8) |
| 5 | Deleting a split's expense left the other people's parts | Deleting asks: only this one, or all parts (4.4) |
| 6 | A search could keep filtering with its box hidden | The box stays while it has text (4.2, 4.7) |
| 7 | A double space in a name made a second person | Names are saved with single spaces (4.3) |
| 8 | Restoring a backup older than schema version 4 lost the Loans category | Built-in categories are added on restore (4.11) |
| 9 | If Add all failed partway, there was no Undo | Undo is offered for what was added (4.10) |

A second round the same day fixed what was listed here as possible: Review details can no longer turn a bank payment around, Undo keeps an edited entry, the backup screen no longer claims a backup was saved, and shop accounts cannot go below zero.

**Checked on a phone (2026-11-15):** the build with the crash fix opens and runs. Features added after it (Day by day in Reports, the Source field, schema 8) pass automated tests and bundle, but need the next build to be checked on the phone. The automated tests do not cover how screens look or behave.

Other limits:
- Bank sender IDs and formats for most of the 39 banks follow common published formats and are **not verified** with real messages. Kotak debit and BoB messages still need real samples.
- Parsing is regex based and will miss new formats (kept as "unrecognized").
- Android battery management can still stop the listener despite the reconnect logic.
- A typo in a name creates a separate person (the "Same person as...?" hint and Rename help).
- The backup file has no password. Categories and templates cannot be renamed, merged or removed. Return by dates do not send a reminder notification.
- The nightly automatic backup runs when Android allows it, not at an exact minute; opening the app catches up.
- No dark mode, no crash reporting (by design, no network). Accessibility labels exist on main controls but are not audited.
- `LICENSE` is still the Expo template's file and needs a decision.

## 14. Decisions

| Decision | Detail |
| --- | --- |
| Android only, JavaScript only | Required by the owner |
| Money given and taken is never spending or income | Kept in its own tab, with its own totals |
| Shop payments are not spending | The items already counted on the day taken; otherwise they would count twice |
| Each purchase stays one transaction | Grouping repeat purchases is display only, so duplicate checks, edit and Undo keep working |
| Small spends feature removed | Grouping small purchases across shops, quick-add tiles and automatic adding of small UPI payments were built and then removed at the owner's request on 2026-11-11 |
| Import and export of statements (CSV) postponed | By the owner |
| Changes to look and wording are shown first | The owner picks from options before anything is applied |
| Nothing is committed for the owner | The owner decides when and where to commit |
| A delete or edit cannot make a person inconsistent | Money received back or returned may never be more than what there was to receive or return at that time. A person who was already inconsistent can still be edited, so old data is never locked |
| Deleting a bank payment un-adds it | The payment returns to Review payments instead of staying marked as added |
| Budgets and repeating entries picked from a preview | Budgets: "Rings" plus the setup screen. Repeating: "Month card" plus setup and the Review note. The temporary preview screen was removed after the picks |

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

1. **Money handling:** paise conversion, totals that exclude given or taken, shop payments and split parts where they should.
2. **Deleting and editing rules** (`useDeleteTransaction`, `checkPeopleChange`, `deleteTransactions`): could a valid change be refused, or a bad one slip through?
3. **Parser robustness** (`paymentParser.js`, `banks.js`): false positives (OTP, offers, balance alerts) and misses.
4. **Duplicate logic** (`src/db/detectedCapture.js`): could a real payment be marked duplicate, or a duplicate slip through?
5. **Native service** (`PaymentNotificationListenerService.kt`, `CapturedNotificationStore.kt`): thread safety, the fingerprint design, behavior when the app is killed.
6. **Migrations and backup restore:** safety of upgrades and restores on a phone with existing data.
7. **Privacy:** logs, shared text, backup file handling, notifications on the lock screen.
8. **Code quality:** the folder split (section 7) and whether any screen still repeats a shared piece.
