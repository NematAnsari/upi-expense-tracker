// Reads a bank or UPI payment notification and pulls out what it can.
// Banks word their messages differently and change them over time, so this
// is best-effort: any field may be missing, and unknown formats return null
// (the message is then kept as "unrecognized" for you to check).
//
// Only money that actually moved is a payment. Bank messages often add lines
// that are not about the payment ("earn 5% cashback", "total due on 15 Jan",
// "never share your OTP"), so a rule that only matches such a line must not
// throw the payment away. Rules are therefore in two kinds:
//   always not a payment: OTP codes, scams, requests, pre-debit notices,
//     failed payments, a mandate being set up, order updates, wallet top-ups;
//   not a payment unless money clearly moved: "will be debited", pending,
//     "due on", reminders (unless a word like "debited" says it happened), and
//     offers, loans and cashback (unless the message also shows an account,
//     a reference or a UPI app's "You paid ₹X to NAME").

import { parseAmountToPaise } from '../utils/money.js';
import { isAmazonApp, isSmsApp } from '../utils/sourceApps.js';
import { INVISIBLE_SOURCE } from '../utils/text.js';
import { findBank } from './banks.js';

// Text longer than this is cut before reading: bank messages are far shorter,
// and very long text would only make the patterns slow.
const MAX_TEXT_LENGTH = 1500;

// The rules below marked "Shared" are the same, word for word, as the patterns
// of the same name in PaymentNotificationListenerService.kt, which decides
// on the phone what is kept and what gets a "Payment detected" alert
// (tests/fakeMessages.test.js checks). Change both together.

// Shared. Invisible marks some apps put around numbers and names (zero-width
// spaces, direction marks), removed before reading. Kept in utils/text.js, which
// also takes them out of names typed by hand.
export { INVISIBLE_SOURCE };

// Shared. A code to confirm a payment, not the payment: "OTP is 123456",
// "Use OTP: 482913", "123456 is your OTP".
export const OTP_CODE_SOURCE =
  String.raw`\b(?:otp|one[- ]time password|verification code)\b\s*(?:is\s*)?[:-]?\s*\d{4,8}\b|` +
  String.raw`\b\d{4,8}\s+is\s+(?:your|the)\s+(?:otp|one[- ]time password|verification code)\b`;
// Shared. Any mention of an OTP ("OTP to authorise debit of Rs 500 ... is 482913")
// once the warnings below are taken out.
export const OTP_WORD_SOURCE = String.raw`\b(?:otp|one[- ]time password|verification code)\b`;
// Shared. A warning on a real payment message, not a code: "Never share your OTP",
// "Do not share OTP/PIN", "Bank never asks for OTP".
export const OTP_WARNING_SOURCE =
  String.raw`\b(?:never|don'?t|do not|not to|will not|won'?t)\b[^.]{0,40}?\b(?:share|disclose|tell|give|ask|asks|call)\b` +
  String.raw`[^.]{0,40}?\b(?:otp|one[- ]time password|verification code)\b`;
// Shared. The Hindi words for an OTP, "ओटीपी" and "वन टाइम पासवर्ड",
export const HINDI_OTP_SOURCE = String.raw`ओटीपी|वन\s*टाइम\s*पासवर्ड`;
// Shared. except in a warning clause: "ओटीपी किसी से साझा न करें", "बैंक कभी ओटीपी नहीं मांगता".
// (\b does not work next to Hindi letters, so clauses end at "।" or ".")
export const HINDI_OTP_WARNING_SOURCE = String.raw`[^।.]*(?:ओटीपी|पासवर्ड|पिन)[^।.]*(?:साझा|शेयर|बताएं|बताये|बताएँ|मांग|माँग|पूछ)[^।.]*`;
const HINDI_OTP = new RegExp(HINDI_OTP_SOURCE);
const HINDI_OTP_WARNING = new RegExp(HINDI_OTP_WARNING_SOURCE, 'g');

// Shared. Scams and prizes, never a payment: "Congratulations! You have won ₹5,000",
// "Claim now", "Update KYC or your account will be blocked".
export const SCAM_SOURCE =
  String.raw`\b(?:congratulations|congrats|lottery|lucky draw|jackpot|` +
  String.raw`you(?:'ve| have)? won\s+(?:(?:a|an|the)\s+)?(?:₹|rs\.?|inr|cash\b|prize|money|amount|gift)|` +
  String.raw`you(?:'re| are)\s+(?:a|the)\s+winner|prize (?:money|amount|of)|` +
  String.raw`claim (?:now|here|it|your|before|today)|update (?:your )?(?:kyc|pan)|kyc (?:update|pending|expired|expiring)|` +
  String.raw`(?:account|a/c) (?:will be |has been |is )?(?:blocked|suspended))`;

// Shared. Offers, loans and cashback: "Loan of up to ₹2,00,000", "Get flat ₹100 off",
// "Use code X". Often a line added under a real payment, so they count only when
// the message shows no sign of a real payment (see parsePaymentNotification).
export const PROMO_SOURCE =
  String.raw`\b(?:you(?:'ve| have)? won|pre-?approved|instant loan|loan (?:of )?up ?to|` +
  String.raw`loan\b[^.]{0,40}\b(?:approved|sanctioned)|(?:you are|you're) eligible|apply now|cashback|scratch card|` +
  String.raw`(?:use|promo|coupon) code|\d+ ?% off|(?:get|earn|flat) (?:up ?to |flat )?(?:₹|rs\.?|inr) ?\d)`;

// Shared. Never a payment: a request for money ("NAME requested ₹200", "collect
// request"), a pre-debit notice, an AutoPay or mandate being set up or changed,
// an order update from a shopping app, and money added to a wallet (your own
// money moving, like a move between your own accounts; spends from the wallet
// are counted instead).
export const NOT_A_PAYMENT_SOURCE =
  String.raw`\b(?:requested\b|request of\b|(?:collect|payment|money) request\b|pre-?\s?debit\b|` +
  String.raw`(?:auto ?pay|e-?mandate|mandate|standing instruction)\b.{0,60}?\b(?:created|registered|set ?up|activated|approved|modified|updated|revoked|cancell?ed|paused|resumed)\b|` +
  String.raw`(?:your|the)\s+(?:order|item|package|shipment)\b.{0,60}?\b(?:placed|delivered|shipped|dispatched|arriving|out for delivery)\b|delivered\s*:|` +
  String.raw`added to (?:your )?(?:[\w-]+ ){0,3}(?:wallet|pay balance)\b|wallet\b.{0,20}?\b(?:top-?up|topped up|loaded|recharged)\b)`;

// Shared. Money that has not moved (yet): "will be debited", "pending",
// "initiated", "is due on", "reminder". A real payment can mention these in
// an extra line ("Rs 50 cashback will be credited in 2 days"), so they count
// only when no word says money moved.
export const NOT_MOVED_YET_SOURCE =
  String.raw`\b(?:(?:will|shall|would|to|may)\s+be\s+(?:\w+\s+)?(?:debited|credited|refunded|reversed|executed|deducted|charged|processed|paid|transferred)|` +
  String.raw`pending|initiated|processing|scheduled|upcoming|is due|due on|payment due|reminder)\b`;

// Shared. A payment that did not go through. Money coming back for one
// ("reversal of failed UPI txn") is still read (see FAILED_BUT_RETURNED).
export const FAILED_SOURCE = String.raw`\b(?:failed|declined|unsuccessful|rejected)\b`;

// Shared. A credit card bill paid ("We have received payment of Rs 5,000 for your
// Credit Card", "Payment of INR 5000 credited to your Credit Card"): the money
// that left your bank account for it was already counted. Read only for money
// received, and a refund to the card still counts.
export const CARD_BILL_PAID_SOURCE =
  String.raw`\b(?:received|credited)\b.{0,60}?\bcredit\s*card\b|` +
  String.raw`\bcredit\s*card\b.{0,40}?\b(?:payment|bill)\b.{0,40}?\b(?:received|credited|successful)\b`;

// Shared. Which way money moved. "Dr" / "Cr" are short for debit / credit (Bank of
// Baroda and others); "executed" is an AutoPay that ran; "used for" / "charged" a card.
export const DEBIT_WORDS_SOURCE = String.raw`\b(debited|debit|dr|deducted|sent|paid|spent|withdrawn|withdrawal|wdl|transferred|trf|purchase|executed|charged|used (?:for|at))\b`;
export const CREDIT_WORDS_SOURCE = String.raw`\b(credited|cr|received|deposited|refund(?:ed)?|reversed|reversal)\b`;
// Shared. A payment with no money word: "Your payment of ₹500 to NAME was
// successful", "UPI txn of Rs 500 to NAME done" ("done" but not "if not done by you").
export const SUCCESS_SOURCE = String.raw`\b(?:payment|txn|transaction|transfer|imps|neft|rtgs|upi)\b.{0,80}?\b(?:successful(?:ly)?|success|completed|done(?!\s+by))\b`;

const INVISIBLE = new RegExp(INVISIBLE_SOURCE, 'g');
const OTP_CODE = new RegExp(OTP_CODE_SOURCE, 'i');
const OTP_WORD = new RegExp(OTP_WORD_SOURCE, 'i');
const OTP_WARNING = new RegExp(OTP_WARNING_SOURCE, 'gi');
const SCAM = new RegExp(SCAM_SOURCE, 'i');
const PROMO = new RegExp(PROMO_SOURCE, 'i');
const NOT_A_PAYMENT = new RegExp(NOT_A_PAYMENT_SOURCE, 'i');
const NOT_MOVED_YET = new RegExp(NOT_MOVED_YET_SOURCE, 'i');
const FAILED = new RegExp(FAILED_SOURCE, 'i');
const CARD_BILL_PAID = new RegExp(CARD_BILL_PAID_SOURCE, 'i');
const DEBIT_WORDS = new RegExp(DEBIT_WORDS_SOURCE, 'i');
const CREDIT_WORDS = new RegExp(CREDIT_WORDS_SOURCE, 'i');
const SUCCESS = new RegExp(SUCCESS_SOURCE, 'i');

// Words that say money moved. Read after taking out future phrases ("will be
// credited") and "ignore if already paid", which say the opposite.
const MOVED_WORDS =
  /\b(?:debited|credited|deducted|withdrawn|paid|sent|received|spent|transferred|deposited|refunded|reversed|charged|executed|dr|cr)\b/i;
const FUTURE_MONEY = /\b(?:will|shall|would|to|may)\s+be\s+(?:\w+\s+)?\w+/gi;
const IF_PAID =
  /\b(?:if|in case)\s+(?:you\s+have\s+)?(?:already\s+)?(?:been\s+)?(?:paid|debited|deducted)\b|\bnot\s+(?:yet\s+)?paid\b|\balready\s+paid\b/gi;
// Money back for a payment that failed ("reversal of failed UPI txn", "failed txn ... reversed").
const FAILED_BUT_RETURNED =
  /\b(?:reversal|reversed|refund(?:ed)?|credited back)\b.{0,60}\bfailed\b|\bfailed\b.{0,60}\b(?:reversed|refunded|credited back)\b/i;
// Cashback as the money received ("₹15 cashback received"), not a payment.
const CASHBACK_RECEIVED =
  /\bcashback\b.{0,30}?\b(?:credited|received|added)\b|\b(?:credited|received|added)\b.{0,20}?\bcashback\b/i;
// A refund or reversal that happened: money back, whatever other words say.
const REFUND_DONE =
  /\b(?:refunded|reversed|reversal)\b|\bcredited\b.{0,40}\brefund\b|\brefund\b.{0,40}\bcredited\b|\bcredited back\b/i;
// "Debit Card" and "Credit Card" name a card, not which way the money went.
const CARD_NAMES = /\b(?:debit|credit)\s*card\b/gi;
// "from your A/c" is money paid, "to / in your A/c" money received.
const FROM_YOUR_ACCOUNT = /\bfrom\s+your\s+(?:[\w-]+\s+){0,3}?(?:a\/c|ac|acct|account)\b/i;
const INTO_YOUR_ACCOUNT = /\b(?:to|in|into)\s+your\s+(?:[\w-]+\s+){0,3}?(?:a\/c|ac|acct|account)\b/i;

// "Rs:500.00" too (Union Bank), and Hindi "रु.500", "रुपये 500". Global (g) so a balance
// before the amount can be passed over.
const AMOUNT = /(?:₹|\bRs[.:]?|\bINR[.:]?|(?:रु|रू)\.?|रुपये|रुपए)\s*([\d,]+(?:\.\d{1,2})?)/gi;
// Hindi with the word after the number: "500 रुपये". Read only when no amount
// comes before its currency, so an account number is never taken for it.
const AMOUNT_BEFORE_RUPEES = /([\d,]+(?:\.\d{1,2})?)\s*(?:रुपये|रुपए)/g;
// Some banks write no currency: "A/C X1234 debited by 20.0", "Dr. 500.00".
const AMOUNT_AFTER_MONEY_WORD =
  /\b(?:debited|credited|deducted|withdrawn|paid|sent|received|spent|transferred|dr|cr)\.?\s+(?:by|for|of|with)?\s*([\d,]+(?:\.\d{1,2})?)\b/i;
// An amount right after these words is a balance or a limit, not the payment:
// "Avl Bal Rs 5000", "AvlBal:Rs1200", "Credit limit available Rs 49,000".
// Hindi: "शेष", "बैलेंस", "उपलब्ध" (balance, available), "शेष राशि" (balance amount).
const BALANCE_BEFORE =
  /(?:bal(?:ance)?|\bavl|\bavbl|\bavailable|\blimit|\blmt|\boutstanding|\bdue|(?:शेष|बैलेंस|उपलब्ध)(?:\s*राशि)?)[\s:.-]*(?:(?:is|of|was)\s*)?[\s:.-]*$/i;
// A balance or limit with its amount ("Bal Rs 5000 Cr."), taken out before
// reading which way the money went, so its "Cr" is not read as money received.
const BALANCE_CLAUSE =
  /(?:bal(?:ance)?|\blimit|\blmt)(?:\s+available)?[\s:.-]*(?:(?:is|of)\s+)?(?:₹|rs\.?|inr)?[\s:.]*[\d,]+(?:\.\d+)?(?:\s*\(?\s*(?:cr|dr)\b\.?\)?)?/gi;

/**
 * True when the sender is a phone number ("+91 90000 00000"): a person, never a
 * bank. Banks send from names like "VM-HDFCBK-S", so "₹25,000 credited" from a
 * number is a scam. Same rule as isPhoneNumber in PaymentNotificationListenerService.kt.
 */
export function isPhoneNumber(sender) {
  const value = String(sender ?? '')
    .replace(INVISIBLE, '')
    .trim();
  const digits = value.replace(/\D/g, '').length;
  return /^[\d\s()+-]+$/.test(value) && digits >= 10 && digits <= 13;
}

// A bank SMS sender ID ("VM-HDFCBK-S", "AX-SBIUPI"), not a saved contact's name.
const BANK_SENDER = /^[A-Z]{2}-[A-Z0-9]{3,9}(?:-[A-Z])?$/i;

// Your account: "A/c XX1234", "AC 1111", "A/c ending in 1234", "account number XXXX1234",
// "A/C 1234XXXX5678". Global (g) so a loan or the other person's account can be passed over.
const ACCOUNT =
  /(?:\bAccount|\bAcct|A\/c|\bAC)\.?\s*(?:No\.?|Number)?\s*(?:ending\s*(?:with|in)?\s*)?([\dXx*.]*\d{3,6})\b/gi;
// A card when no account is named: "Card 1234", "Card XX1234", "card ending in 1234",
// "card no. XXXX XXXX XXXX 1234".
const CARD_NUMBER = /\bcard\s*(?:no\.?|number)?\s*(?:ending\s*(?:with|in)?\s*)?(?:[Xx*.]+\s+)*[Xx*.]*(\d{4})\b/i;
// Cash taken out at an ATM ("Rs.2000 withdrawn at ATM", "ATM WDL", "cash withdrawal"). Both
// words must be close, so a "never share your ATM PIN" footer on a UPI payment does not count.
const ATM_WITHDRAWAL =
  /\b(?:atm|cash)\b.{0,40}\b(?:withdrawn|withdrawal|wdl)\b|\b(?:withdrawn|withdrawal|wdl)\b.{0,40}\b(?:atm|cash)\b/i;
// The name an ATM withdrawal gets, since the message has no shop (the owner picked it).
export const ATM_NAME = 'ATM withdrawal';
const REFERENCE =
  /\b(?:UPI\s*Ref(?:erence)?|Ref(?:erence)?|RRN|UTR|Txn\s*ID)\s*(?:No\.?|Number|#)?\s*[:.-]?\s*([A-Za-z0-9]{6,22})/i;
// The UPI number written after "UPI": "thru UPI/612345678901" (Bank of Baroda and others),
// "UPI/P2M/612345678901/SHOP" (Axis), "UPI:612345678901" (ICICI), "(UPI 612345678901)" (HDFC).
const UPI_NUMBER_REFERENCE = /\bUPI(?:\s*:\s*|\s+|\/(?:[A-Z0-9]{2,4}\/)?)(\d{9,16})\b/i;
// The end of an email address: ".in", ".com", ".bank.in" (banks' new addresses), ".info".
const EMAIL_END = String.raw`(?:[a-z0-9-]+\.)*(?:com|in|co|net|org|edu|gov|io|info|bank)\b`;
// A UPI ID ("shop@ybl", "name@okhdfc.Bal INR"), never an email address
// ("support@testbank.in", "care@sbi.bank.in").
const UPI_ID = new RegExp(String.raw`[\w.-]+@[a-z][a-z0-9]*\b(?!\.${EMAIL_END})`, 'i');
// Email addresses, which are never the other person's name: "Write to care@sbi.bank.in"
// is read as "Write to us" before looking for names.
const EMAIL = new RegExp(String.raw`[\w.+-]+@[a-z][a-z0-9-]*\.${EMAIL_END}`, 'gi');
// A 12-digit UPI reference ("Ref 412345678901"): HDFC's UPI messages show only this.
const UPI_REFERENCE = /\b(?:ref(?:erence)?|rrn|utr)\s*(?:no\.?|number|#)?\s*[:.-]?\s*\d{12}\b/i;
// Messages from the Amazon app about an order or a refund ("Your refund of ₹500 has been
// processed"): the bank SMS brings the real money back, so these are not listed unless
// they show an account, a card or a UPI ID (the owner's pick, 2026-12-29).
// Shared: the phone gives these no "Payment detected" alert either.
export const AMAZON_ORDER_OR_REFUND_SOURCE = String.raw`\b(?:refund(?:ed)?|order)\b`;
const AMAZON_ORDER_OR_REFUND = new RegExp(AMAZON_ORDER_OR_REFUND_SOURCE, 'i');
// Hindi bank SMS (made-up samples only, no real ones yet): which way money went when no
// English word says it. "डेबिट" (debit), "निकासी" / "निकाले" (withdrawal) and "कटौती"
// (deducted) are money paid; "क्रेडिट", "जमा किए" (deposited) and "प्राप्त" (received)
// money received. "डेबिट कार्ड" and "क्रेडिट कार्ड" name a card. No \b next to Hindi letters.
const HINDI_CARD_NAMES = /(?:डेबिट|क्रेडिट)\s*कार्ड/g;
const HINDI_DEBIT = /डेबिट|निकासी|निकाले|कटौती/;
const HINDI_CREDIT = /क्रेडिट|जमा\s*(?:किए|किये|किया|हुए|हुआ|हो)|प्राप्त/;
// Not done yet: "डेबिट किए जाएंगे" (will be debited). A polite "अनुरोध" (request) is
// left alone: footers use it ("we request you not to share your OTP").
const HINDI_NOT_YET =
  /(?:डेबिट|क्रेडिट|जमा|कटौती|भुगतान)[^।.]{0,30}(?:जाएगा|जाएगी|जाएंगे|जायेगा|जायेंगे|होगा|होगी|होंगे)/;
// Failed: "विफल" / "असफल", unless the money came back ("... जमा किए गए").
const HINDI_FAILED = /विफल|असफल/;
// Your account or card in Hindi: "खाता संख्या XX1234", "खाते XX1234", "ए/सी XX1234", "कार्ड XX5678".
const HINDI_ACCOUNT = /(?:खाते|खाता|ए\/सी|कार्ड)\s*(?:सं\.?|संख्या|नं\.?)?\s*([\dXx*.]*\d{3,6})/;
// A UPI app's own way of saying it: "You paid ₹500 to NAME", "Paid ₹500 to NAME", "₹500 sent to NAME".
const APP_STYLE =
  /^(?:you\s+(?:have\s+)?)?(?:paid|sent|received)\s+(?:₹|rs\.?|inr)|^(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+(?:paid|sent|received)\b/i;
// Where a name or UPI ID ends: before words like "on"/"via"/"credited", a comma, a full
// stop at the end of a sentence, or one run into the next word ("name@okhdfc.Bal INR").
const NAME_END = String.raw`(?=\s+(?:on|via|ref|refno|upi|at|for|from|if|avl|avlbal|bal|info|txn|utr|rrn|not|credited|debited|was|is|has|successful(?:ly)?|done|completed|in\s+your)\b|[,;(]|\.(?:\s|$|(?:bal|avl|avbl|ref|info|txn|not|call|total)\b)|$)`;
// Global (g) so every candidate can be tried until one is a real name.
const PAID_TO = new RegExp(
  String.raw`\b(?:credited to|paid to|sent to|transferred to|to)\s+(?:VPA\s+)?(.+?)${NAME_END}`,
  'gi',
);
const RECEIVED_FROM = new RegExp(String.raw`\b(?:from|by)\s+(?:VPA\s+)?(.+?)${NAME_END}`, 'gi');
// A card spend's shop: "At AMAZON On 2026-12-25" (HDFC), never "at ATM" or a time ("at 10:30"),
const AT_SHOP = new RegExp(String.raw`\bat\s+(?!atm\b)(?!\d)(.+?)${NAME_END}`, 'gi');
// "on 25-Dec-26 on AMAZON." (ICICI), "10:30:00 IST AMAZON Avl Limit" (Axis),
const ON_DATE_SHOP = new RegExp(String.raw`\bon\s+\d[\w/:-]*\s+on\s+(.+?)${NAME_END}`, 'i');
const AFTER_TIME_SHOP = new RegExp(String.raw`\b\d{1,2}:\d{2}(?::\d{2})?\s*IST\s+(.+?)${NAME_END}`, 'i');
// and what an AutoPay or mandate paid for: "AutoPay of Rs.199.00 for NETFLIX has been executed".
const AUTOPAY_FOR = new RegExp(
  String.raw`\b(?:auto ?pay|e-?mandate|mandate|standing instruction)\b.{0,60}?\bfor\s+(.+?)(?:(?=\s+(?:has|have|is|was|executed|successfully)\b)|${NAME_END})`,
  'i',
);
// UPI apps word incoming money as "NAME paid you ₹1.00" (Google Pay, PhonePe).
const PAID_YOU = /^(.+?)\s+(?:has\s+)?(?:paid|sent)\s+you\b/i;
// Names some banks write in their own place, tried when "to" / "from" found none:
// the name after the UPI number ("UPI/P2M/612345678901/TEST SHOP", Axis), which can
// run into the bank's own name at the end ("...TEST SHOP Axis Bank"),
const UPI_SLASH_NAME = new RegExp(
  String.raw`\bUPI\/(?:[A-Z0-9]{2,4}\/)?\d{9,16}\/([^/]+?)(?:${NAME_END}|(?=\/)|(?=\s+(?:-\s*)?(?:\w+\s+)?Bank\b))`,
  'i',
);
// "...; TEST SHOP credited." on money paid (ICICI),
const NAME_CREDITED = /;\s*([^;]+?)\s+credited\b/i;
// and "by A/c linked to VPA test@okaxis" on money received (HDFC),
const LINKED_VPA = /\blinked\s+to\s+VPA\s+([\w.-]+@[\w.-]+)/i;
// or "by a/c linked to mobile 9XXXXXX123-TEST PERSON (IMPS Ref no ...)" (IMPS).
const LINKED_MOBILE = /\blinked\s+to\s+mobile\s+[\dXx*]+\s*-\s*([^()]+?)(?=\s*\(|[,;]|\.(?:\s|$)|$)/i;
// Things that follow "to"/"from"/"by" but are not a name: your own account,
// a reference or channel ("by UPI ref No...", "by (Ref no ...)", "by Mob Bk"), an amount
// ("credited by Rs.500"), the other person's account ("to Beneficiary A/c XX9999"), or
// the reader ("if not done by you", "report to us").
const NOT_A_NAME =
  /^(\(|your|a\/c|ac\b|account|upi\b|ref\b|neft|imps|rtgs|transfer|rs(?:\b|[.:\d])|inr(?:\b|\d)|₹|\d|(?:you|us|me)\b|mob\.?\s*bk\b|(?:beneficiary|payee)\s+(?:a\/c|ac\b|account))/i;
// How the money moved, for the entry's payment mode. "SMS BLOCK UPI to ..." is a footer.
const UPI_WORD = /\bupi\b|\bvpa\b/i;
const BLOCK_UPI = /\bblock\s*upi\b/gi;
const CARD_SIGN = /\bcard\b/i;
const BANK_TRANSFER_SIGN = /\b(?:neft|imps|rtgs|nach|ecs)\b/i;
const CASH_DEPOSIT = /\bcash\b.{0,20}\bdeposit|\bdeposit\w*\s+(?:in\s+|by\s+|of\s+)?cash\b/i;

// Raise this by one whenever this file learns new message formats. Messages
// it could not read before are then read again once (see detectedCapture.js).
// 2: "Rs:" amounts, UPI numbers and names in more bank formats (2026-12-26).
// 3: offers, prizes, loans, cashback, scams and messages from a phone number are
//    not payments (2026-12-26).
// 4: card spends (shop and card digits), AutoPay, ATM withdrawals, IMPS names,
//    the right account next to a loan account (2026-12-28).
// 5: refunds and reversals, balances, card bills, money not moved yet, requests,
//    more OTP wordings, extra lines no longer hide a payment, more account and
//    name formats, personal SMS (2026-12-28).
// 6: Hindi OTP messages, email addresses never a UPI ID or a name, Amazon refund
//    notices (2026-12-29).
// 7: Hindi bank SMS: amounts (रु., रुपये), money paid or received, balances, the
//    account, money not moved yet or failed (2026-12-29, made-up samples only).
export const PARSER_VERSION = 7;

/** The text tidied: invisible marks out, spaces joined, cut to MAX_TEXT_LENGTH. */
function tidy(value) {
  return String(value ?? '')
    .replace(INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
}

/** True when the text is about an OTP code (warnings like "never share your OTP" do not count). */
function isOtpText(body) {
  return (
    OTP_CODE.test(body) ||
    OTP_WORD.test(body.replace(OTP_WARNING, ' ')) ||
    HINDI_OTP.test(body.replace(HINDI_OTP_WARNING, ' '))
  );
}

/** True for a message about an OTP code. Such messages are never kept (see detectedCapture.js). */
export function isOtpMessage({ title = '', text = '' }) {
  return isOtpText(`${tidy(title)} ${tidy(text)}`);
}

/** The text without future phrases, "ignore if already paid" and balances: what is left says what happened. */
function settledText(body) {
  return body.replace(FUTURE_MONEY, ' ').replace(IF_PAID, ' ').replace(BALANCE_CLAUSE, ' ');
}

/** The payment's amount: the first one that is not a balance or a limit, else one written without a currency. */
function findAmount(body) {
  for (const match of body.matchAll(AMOUNT)) {
    if (!BALANCE_BEFORE.test(body.slice(Math.max(0, match.index - 30), match.index))) {
      return parseAmountToPaise(match[1].replace(/,/g, ''));
    }
  }
  for (const match of body.matchAll(AMOUNT_BEFORE_RUPEES)) {
    if (!BALANCE_BEFORE.test(body.slice(Math.max(0, match.index - 30), match.index))) {
      return parseAmountToPaise(match[1].replace(/,/g, ''));
    }
  }
  const bare = body.replace(BALANCE_CLAUSE, ' ').match(AMOUNT_AFTER_MONEY_WORD);
  return bare ? parseAmountToPaise(bare[1].replace(/,/g, '')) : null;
}

/**
 * Which way the money went, from the settled text. A refund or reversal is
 * money back. Otherwise "from your A/c" / "to your A/c" decide when the words
 * disagree, else the first money word wins ("debited A/c ... and credited to
 * NAME"). With no money word, "payment ... to NAME successful" is money paid.
 */
function findDirection(settled) {
  if (REFUND_DONE.test(settled)) {
    return 'credit';
  }
  const text = settled.replace(CARD_NAMES, 'card');
  const debit = text.search(DEBIT_WORDS);
  const credit = text.search(CREDIT_WORDS);
  const fromYours = FROM_YOUR_ACCOUNT.test(text);
  const intoYours = INTO_YOUR_ACCOUNT.test(text);
  if (debit === -1 && credit === -1) {
    const hindi = hindiDirection(text);
    if (hindi) {
      return hindi;
    }
    if (!SUCCESS.test(text)) {
      return null;
    }
    return /\bfrom\b/i.test(text) && !/\bto\b/i.test(text) ? 'credit' : 'debit';
  }
  if (credit === -1) {
    return 'debit';
  }
  // "Beneficiary NAME credited with Rs 500 from your A/c" is money paid.
  if (debit === -1) {
    return fromYours && !intoYours ? 'debit' : 'credit';
  }
  if (fromYours !== intoYours) {
    return fromYours ? 'debit' : 'credit';
  }
  return debit < credit ? 'debit' : 'credit';
}

/** Which way money went in a Hindi bank SMS (see HINDI_DEBIT), or null when it does not say. */
function hindiDirection(text) {
  const words = text.replace(HINDI_CARD_NAMES, ' ');
  const debit = words.search(HINDI_DEBIT);
  const credit = words.search(HINDI_CREDIT);
  if (debit === -1 && credit === -1) {
    return null;
  }
  if (credit === -1 || debit === -1) {
    return credit === -1 ? 'debit' : 'credit';
  }
  return debit < credit ? 'debit' : 'credit';
}

/** The name tidied, or null when it is empty or not a name. */
function readName(value) {
  const name = value?.trim().replace(/\s+/g, ' ');
  if (!name || NOT_A_NAME.test(name)) {
    return null;
  }
  return name.slice(0, 60);
}

/** The first match of a global pattern that is a real name, or null. */
function findName(pattern, text) {
  for (const match of text.matchAll(pattern)) {
    const name = readName(match[1]);
    if (name) {
      return name;
    }
  }
  return null;
}

/**
 * Your own account's last digits, else the card's. Passed over: a loan account
 * ("EMI for Loan A/c XX9876"), a beneficiary's or payee's account, and when two
 * accounts are named, the other person's: "to A/c" on money paid, "from A/c"
 * on money received ("Rs 500 transferred to A/c XX5678 from A/c XX1234").
 */
function findAccountDigits(message, direction) {
  const otherSide = direction === 'debit' ? /\bto\s+$/i : /\bfrom\s+$/i;
  const accounts = [];
  for (const match of message.matchAll(ACCOUNT)) {
    const before = message.slice(Math.max(0, match.index - 20), match.index);
    if (!/loan\s*$/i.test(before)) {
      accounts.push({ digits: match[1].match(/\d+$/)[0], before });
    }
  }
  if (accounts.length === 0) {
    return message.match(CARD_NUMBER)?.[1] ?? message.match(HINDI_ACCOUNT)?.[1].match(/\d+$/)[0] ?? null;
  }
  const notPayee = accounts.filter(({ before }) => !/\b(?:beneficiary|benef|payee)\b[\s.:]*$/i.test(before));
  // Only a beneficiary's account was named: none of yours is known.
  const yours = notPayee.length > 1 ? notPayee.filter(({ before }) => !otherSide.test(before)) : notPayee;
  return (yours[0] ?? notPayee[0])?.digits ?? null;
}

/**
 * The payment mode a message shows: 'Cash' for an ATM withdrawal or a cash deposit, 'UPI' when
 * it names UPI or a UPI ID, 'Card' for a card, 'Other' for NEFT, IMPS, RTGS,
 * NACH or ECS. Otherwise a bank SMS (packageName an SMS app) is 'UPI' only with
 * a 12-digit UPI reference and 'Other' without one (interest, charges, cheques;
 * the owner's pick, 2026-12-29), and a UPI app's alert is 'UPI' (they rarely say so).
 */
export function findPaymentMethod({ title = '', text = '', packageName = null }) {
  const body = `${title ?? ''} ${text ?? ''}`.replace(/\s+/g, ' ').replace(BLOCK_UPI, ' ');
  if (ATM_WITHDRAWAL.test(body) || CASH_DEPOSIT.test(body)) {
    return 'Cash';
  }
  if (UPI_WORD.test(body) || UPI_ID.test(body)) {
    return 'UPI';
  }
  if (CARD_SIGN.test(body)) {
    return 'Card';
  }
  if (BANK_TRANSFER_SIGN.test(body)) {
    return 'Other';
  }
  return isSmsApp(packageName) && !UPI_REFERENCE.test(body) ? 'Other' : 'UPI';
}

/** The other party's name: after "to" (money paid) or "from" / "by" (received), else where some banks put it. Email addresses are never a name. */
function findCounterparty(direction, text) {
  const message = text.replace(EMAIL, 'us');
  if (direction !== 'debit') {
    return (
      findName(RECEIVED_FROM, message) ??
      readName(message.match(UPI_SLASH_NAME)?.[1]) ??
      readName(message.match(LINKED_VPA)?.[1]) ??
      readName(message.match(LINKED_MOBILE)?.[1])
    );
  }
  return (
    findName(PAID_TO, message) ??
    readName(message.match(AUTOPAY_FOR)?.[1]) ??
    findName(AT_SHOP, message) ??
    readName(message.match(ON_DATE_SHOP)?.[1]) ??
    readName(message.match(AFTER_TIME_SHOP)?.[1]) ??
    readName(message.match(UPI_SLASH_NAME)?.[1]) ??
    readName(message.match(NAME_CREDITED)?.[1]) ??
    (ATM_WITHDRAWAL.test(message) ? ATM_NAME : null)
  );
}

/**
 * Returns { direction, amountPaise, bankName, bankShort, accountLast4,
 * counterparty, reference }, or null if this is not a completed payment.
 * packageName: the app the notification came from (an SMS from a saved
 * contact must show a sign of a real bank message).
 */
export function parsePaymentNotification({ title = '', text = '', packageName = null }) {
  const heading = tidy(title);
  const message = tidy(text);
  // UPI apps often put the amount in the title ("NAME paid you ₹1.00"), so read both.
  const body = [heading, message].filter(Boolean).join(' ');
  if (!message || isPhoneNumber(heading) || isOtpText(body) || SCAM.test(body) || NOT_A_PAYMENT.test(body)) {
    return null;
  }
  const settled = settledText(body);
  if (
    (FAILED.test(body) && !FAILED_BUT_RETURNED.test(settled)) ||
    HINDI_NOT_YET.test(body) ||
    (HINDI_FAILED.test(body) && !HINDI_CREDIT.test(body))
  ) {
    return null;
  }
  const moved = MOVED_WORDS.test(settled) || SUCCESS.test(settled);
  if ((NOT_MOVED_YET.test(body) && !moved) || CASHBACK_RECEIVED.test(settled)) {
    return null;
  }

  const amount = findAmount(body);
  // "NAME paid you" starts the title or the text, so each is read on its own
  // (the app's name in the title must not become part of the name).
  const paidYou = heading.match(PAID_YOU) ?? message.match(PAID_YOU);
  const direction = paidYou ? 'credit' : findDirection(settled);
  if (!amount?.paise || !direction) {
    return null;
  }
  if (direction === 'credit' && CARD_BILL_PAID.test(body) && !REFUND_DONE.test(settled)) {
    return null;
  }

  const accountDigits = findAccountDigits(message, direction);
  const reference = message.match(REFERENCE)?.[1] ?? message.match(UPI_NUMBER_REFERENCE)?.[1];
  const hasReference = Boolean(reference && /\d/.test(reference));
  // Signs of a real bank or UPI app message, which offers and scams do not have.
  const fromBank = Boolean(accountDigits) || hasReference || UPI_ID.test(message);
  const appStyle = Boolean(paidYou) || APP_STYLE.test(heading) || APP_STYLE.test(message);
  if (PROMO.test(body) && !(moved && (fromBank || appStyle))) {
    return null;
  }
  // An SMS from a saved contact ("Sent Rs 2000 to your account, please check").
  if (isSmsApp(packageName) && !fromBank && !BANK_SENDER.test(heading) && !findBank(heading, '')) {
    return null;
  }
  if (
    isAmazonApp(packageName) &&
    direction === 'credit' &&
    AMAZON_ORDER_OR_REFUND.test(body) &&
    !accountDigits &&
    !UPI_ID.test(message)
  ) {
    return null;
  }

  const bank = findBank(heading, message);
  const counterparty = paidYou ? readName(paidYou[1]) : findCounterparty(direction, message);

  return {
    direction,
    amountPaise: amount.paise,
    bankName: bank?.name ?? null,
    bankShort: bank?.short ?? null,
    accountLast4: accountDigits ? accountDigits.slice(-4) : null,
    counterparty,
    reference: hasReference ? reference : null,
  };
}
