package expo.modules.upinotificationlistener

import android.app.Notification
import android.content.ComponentName
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Receives every notification Android shows, but looks only at SMS and UPI apps
 * (SOURCE_APPS), and keeps only the ones that look like a payment message (an
 * amount plus a word like debited, credited, Dr, Cr, paid, sent or received, or
 * their Hindi words). OTP codes (English or Hindi) and messages from a phone
 * number are never kept. Everything else is ignored immediately and never
 * stored. Nothing is sent off the phone. The JavaScript side does the detailed reading; this filter only has to avoid
 * throwing payment messages away. The "Payment detected" alert is stricter
 * (isWorthAlert): it needs a money word and none of the "not a payment"
 * rules, so a kept message the app might not list gets no alert.
 */
class PaymentNotificationListenerService : NotificationListenerService() {
  companion object {
    // Text kept per message. Bank messages are far shorter.
    private const val MAX_TEXT_LENGTH = 1000

    // An amount: "₹250", "Rs.250", "Rs:250" (Union Bank), "INR 250", or a number right after a
    // money word ("debited by 20.0", "credited with 500") because some banks write no currency.
    private val AMOUNT_PATTERN = Regex(
      """(₹|\brs[.:]?|\binr[.:]?)\s*[0-9]|\b(debited|credited|deducted|withdrawn|paid|sent|received|spent|transferred|dr|cr)\.?\s+(by|for|of|with)?\s*[0-9]""",
      RegexOption.IGNORE_CASE
    )
    // "executed" (an AutoPay or mandate that ran), "used" / "charged" (a card) and "withdrawal" (ATM)
    // match the debit words in src/domain/paymentParser.js; "successful" payments name a channel
    // (payment, txn, IMPS, NEFT, UPI).
    private val PAYMENT_WORD_PATTERN = Regex(
      """\b(debit(ed)?|credit(ed)?|dr|cr|deducted|paid|sent|received|spent|withdrawn|withdrawal|wdl|transferred|trf|deposited|refund(ed)?|reversed|reversal|payment|txn|transaction|transfer|imps|neft|rtgs|upi|purchase|executed|charged|used|autopay|mandate)\b""",
      RegexOption.IGNORE_CASE
    )
    // The only apps read: SMS apps (bank messages) and UPI apps. Chats, email and
    // every other app are never looked at, so a "Sent Rs 200" in a chat is not kept.
    // Same lists as SMS_APPS and UPI_APPS in src/utils/sourceApps.js.
    private val SMS_APPS = setOf(
      "com.google.android.apps.messaging",
      "com.android.mms",
      "com.oneplus.mms",
      "com.samsung.android.messaging"
    )
    private const val AMAZON_APP = "in.amazon.mShop.android.shopping"
    private val UPI_APPS = setOf(
      "com.google.android.apps.nbu.paisa.user",
      "com.phonepe.app",
      "net.one97.paytm",
      "in.org.npci.upiapp",
      AMAZON_APP
    )
    private val SOURCE_APPS = SMS_APPS + UPI_APPS

    // Hindi bank SMS ("रु.500.00 डेबिट", "500 रुपये जमा"): kept for the app to read. Only
    // on the phone, not checked with real messages yet. No \b or \d next to Hindi letters:
    // Android reads them by Unicode rules, unlike JavaScript.
    private val HINDI_AMOUNT_PATTERN = Regex(
      """(?:रु|रू)\.?\s*[0-9]|(?:रुपये|रुपए)\s*[0-9]|[0-9]\s*(?:रुपये|रुपए)""",
      RegexOption.IGNORE_CASE
    )
    private val HINDI_PAYMENT_WORD_PATTERN = Regex(
      """डेबिट|क्रेडिट|जमा|निकासी|निकाले|भुगतान|प्राप्त|कटौती""",
      RegexOption.IGNORE_CASE
    )

    // A line in a list of lines (InboxStyle) seen again within this time is the same
    // line shown again, not a new payment (see readMessages). Lines are forgotten
    // sooner when you dismiss or tap the list (onNotificationRemoved); this is for
    // when Android does not say (Android 7, or while the listener was off).
    private const val LINE_REPEAT_WINDOW_MS = 7L * 24 * 60 * 60 * 1000

    // You dismissed the notification (one, or Clear all) or tapped it. Not when the
    // app replaced it, snoozed or timed out: then its lines will be shown again.
    private val FORGET_REASONS = setOf(
      NotificationListenerService.REASON_CLICK,
      NotificationListenerService.REASON_CANCEL,
      NotificationListenerService.REASON_CANCEL_ALL
    )

    // Long texts remembered at most (one per SMS notification on screen).
    private const val MAX_LONG_TEXTS = 50

    // The rules below are the same, word for word, as the *_SOURCE rule of the same
    // name in src/domain/paymentParser.js (tests/fakeMessages.test.js checks). Change
    // both together.

    // Invisible marks around numbers and names: INVISIBLE_SOURCE.
    private val INVISIBLE_PATTERN = Regex(
      """[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]""",
      RegexOption.IGNORE_CASE
    )
    // OTP codes: OTP_CODE_SOURCE, OTP_WORD_SOURCE, and the warnings that do not count
    // ("Never share your OTP"): OTP_WARNING_SOURCE.
    private val OTP_CODE_PATTERN = Regex(
      """\b(?:otp|one[- ]time password|verification code)\b\s*(?:is\s*)?[:-]?\s*\d{4,8}\b|""" +
        """\b\d{4,8}\s+is\s+(?:your|the)\s+(?:otp|one[- ]time password|verification code)\b""",
      RegexOption.IGNORE_CASE
    )
    private val OTP_WORD_PATTERN = Regex(
      """\b(?:otp|one[- ]time password|verification code)\b""",
      RegexOption.IGNORE_CASE
    )
    private val OTP_WARNING_PATTERN = Regex(
      """\b(?:never|don'?t|do not|not to|will not|won'?t)\b[^.]{0,40}?\b(?:share|disclose|tell|give|ask|asks|call)\b""" +
        """[^.]{0,40}?\b(?:otp|one[- ]time password|verification code)\b""",
      RegexOption.IGNORE_CASE
    )
    // Hindi OTPs ("ओटीपी", "वन टाइम पासवर्ड"): HINDI_OTP_SOURCE, except in a warning
    // clause ("ओटीपी किसी से साझा न करें"): HINDI_OTP_WARNING_SOURCE.
    private val HINDI_OTP_PATTERN = Regex(
      """ओटीपी|वन\s*टाइम\s*पासवर्ड""",
      RegexOption.IGNORE_CASE
    )
    private val HINDI_OTP_WARNING_PATTERN = Regex(
      """[^।.]*(?:ओटीपी|पासवर्ड|पिन)[^।.]*(?:साझा|शेयर|बताएं|बताये|बताएँ|मांग|माँग|पूछ)[^।.]*""",
      RegexOption.IGNORE_CASE
    )
    // An Amazon order or refund notice: AMAZON_ORDER_OR_REFUND_SOURCE. The app does not
    // list it (the bank SMS brings the money) unless it shows an account, a card or a UPI ID.
    private val AMAZON_ORDER_OR_REFUND_PATTERN = Regex(
      """\b(?:refund(?:ed)?|order)\b""",
      RegexOption.IGNORE_CASE
    )
    private val ACCOUNT_CARD_OR_UPI_ID = Regex("""\b(?:a/c|acct|account|card)\b|@""", RegexOption.IGNORE_CASE)
    // Scams and prizes: SCAM_SOURCE.
    private val SCAM_PATTERN = Regex(
      """\b(?:congratulations|congrats|lottery|lucky draw|jackpot|""" +
        """you(?:'ve| have)? won\s+(?:(?:a|an|the)\s+)?(?:₹|rs\.?|inr|cash\b|prize|money|amount|gift)|""" +
        """you(?:'re| are)\s+(?:a|the)\s+winner|prize (?:money|amount|of)|""" +
        """claim (?:now|here|it|your|before|today)|update (?:your )?(?:kyc|pan)|kyc (?:update|pending|expired|expiring)|""" +
        """(?:account|a/c) (?:will be |has been |is )?(?:blocked|suspended))""",
      RegexOption.IGNORE_CASE
    )
    // Offers, loans and cashback: PROMO_SOURCE.
    private val PROMO_PATTERN = Regex(
      """\b(?:you(?:'ve| have)? won|pre-?approved|instant loan|loan (?:of )?up ?to|""" +
        """loan\b[^.]{0,40}\b(?:approved|sanctioned)|(?:you are|you're) eligible|apply now|cashback|scratch card|""" +
        """(?:use|promo|coupon) code|\d+ ?% off|(?:get|earn|flat) (?:up ?to |flat )?(?:₹|rs\.?|inr) ?\d)""",
      RegexOption.IGNORE_CASE
    )
    // Requests, pre-debit notices, mandates set up, order updates, wallet top-ups: NOT_A_PAYMENT_SOURCE.
    private val NOT_A_PAYMENT_PATTERN = Regex(
      """\b(?:requested\b|request of\b|(?:collect|payment|money) request\b|pre-?\s?debit\b|""" +
        """(?:auto ?pay|e-?mandate|mandate|standing instruction)\b.{0,60}?\b(?:created|registered|set ?up|activated|approved|modified|updated|revoked|cancell?ed|paused|resumed)\b|""" +
        """(?:your|the)\s+(?:order|item|package|shipment)\b.{0,60}?\b(?:placed|delivered|shipped|dispatched|arriving|out for delivery)\b|delivered\s*:|""" +
        """added to (?:your )?(?:[\w-]+ ){0,3}(?:wallet|pay balance)\b|wallet\b.{0,20}?\b(?:top-?up|topped up|loaded|recharged)\b)""",
      RegexOption.IGNORE_CASE
    )
    // Money not moved yet ("will be debited", "due on"): NOT_MOVED_YET_SOURCE.
    private val NOT_MOVED_YET_PATTERN = Regex(
      """\b(?:(?:will|shall|would|to|may)\s+be\s+(?:\w+\s+)?(?:debited|credited|refunded|reversed|executed|deducted|charged|processed|paid|transferred)|""" +
        """pending|initiated|processing|scheduled|upcoming|is due|due on|payment due|reminder)\b""",
      RegexOption.IGNORE_CASE
    )
    // Failed payments: FAILED_SOURCE.
    private val FAILED_PATTERN = Regex(
      """\b(?:failed|declined|unsuccessful|rejected)\b""",
      RegexOption.IGNORE_CASE
    )
    // A credit card bill paid: CARD_BILL_PAID_SOURCE.
    private val CARD_BILL_PAID_PATTERN = Regex(
      """\b(?:received|credited)\b.{0,60}?\bcredit\s*card\b|""" +
        """\bcredit\s*card\b.{0,40}?\b(?:payment|bill)\b.{0,40}?\b(?:received|credited|successful)\b""",
      RegexOption.IGNORE_CASE
    )
    // Which way money moved: DEBIT_WORDS_SOURCE, CREDIT_WORDS_SOURCE, SUCCESS_SOURCE.
    private val DEBIT_WORDS_PATTERN = Regex(
      """\b(debited|debit|dr|deducted|sent|paid|spent|withdrawn|withdrawal|wdl|transferred|trf|purchase|executed|charged|used (?:for|at))\b""",
      RegexOption.IGNORE_CASE
    )
    private val CREDIT_WORDS_PATTERN = Regex(
      """\b(credited|cr|received|deposited|refund(?:ed)?|reversed|reversal)\b""",
      RegexOption.IGNORE_CASE
    )
    private val SUCCESS_PATTERN = Regex(
      """\b(?:payment|txn|transaction|transfer|imps|neft|rtgs|upi)\b.{0,80}?\b(?:successful(?:ly)?|success|completed|done(?!\s+by))\b""",
      RegexOption.IGNORE_CASE
    )

    // A kept message matching any of these might not be listed, so it gets no alert.
    private val NOT_LISTED_PATTERNS = listOf(
      FAILED_PATTERN,
      NOT_A_PAYMENT_PATTERN,
      NOT_MOVED_YET_PATTERN,
      CARD_BILL_PAID_PATTERN,
      SCAM_PATTERN,
      PROMO_PATTERN
    )
    private val PHONE_NUMBER = Regex("""[\d\s()+-]+""")
    private val SPACES = Regex("""\s+""")

    /** The text as the app reads it: invisible marks out, spaces joined. */
    private fun tidy(value: String): String =
      value.replace(INVISIBLE_PATTERN, "").replace(SPACES, " ").trim()

    /**
     * True when the sender is a phone number ("+91 90000 00000"): a person, never a
     * bank (banks send from names like "VM-HDFCBK-S"). Same as isPhoneNumber in
     * src/domain/paymentParser.js.
     */
    fun isPhoneNumber(sender: String): Boolean {
      val value = sender.replace(INVISIBLE_PATTERN, "").trim()
      val digits = value.count { it in '0'..'9' }
      return PHONE_NUMBER.matches(value) && digits in 10..13
    }

    /**
     * True when the text is about an OTP code. A warning like "Never share OTP for
     * any reason" on a real payment does not count. Same as isOtpText in
     * src/domain/paymentParser.js.
     */
    fun isOtp(content: String): Boolean =
      OTP_CODE_PATTERN.containsMatchIn(content) ||
        OTP_WORD_PATTERN.containsMatchIn(content.replace(OTP_WARNING_PATTERN, " ")) ||
        HINDI_OTP_PATTERN.containsMatchIn(content.replace(HINDI_OTP_WARNING_PATTERN, " "))

    fun looksLikePayment(content: String): Boolean =
      (AMOUNT_PATTERN.containsMatchIn(content) || HINDI_AMOUNT_PATTERN.containsMatchIn(content)) &&
        (PAYMENT_WORD_PATTERN.containsMatchIn(content) || HINDI_PAYMENT_WORD_PATTERN.containsMatchIn(content)) &&
        !isOtp(tidy(content))

    /**
     * True for an Amazon app notice about an order or a refund that shows no account,
     * card or UPI ID. The app does not list it (the bank SMS brings the money), so it
     * gets no alert. Still kept: the app decides.
     */
    fun isAmazonNotice(packageName: String, title: String, text: String): Boolean {
      val content = tidy("$title $text")
      return packageName == AMAZON_APP &&
        AMAZON_ORDER_OR_REFUND_PATTERN.containsMatchIn(content) &&
        !ACCOUNT_CARD_OR_UPI_ID.containsMatchIn(content)
    }

    /**
     * True when a kept message is worth a "Payment detected" alert: it says which
     * way money moved and matches none of the "not a payment" rules. Stricter than
     * the app (which reads past an offer line under a real payment), so the alert
     * never leads to an empty Review.
     */
    fun isWorthAlert(title: String, text: String): Boolean {
      val content = tidy("$title $text")
      val saysDirection = DEBIT_WORDS_PATTERN.containsMatchIn(content) ||
        CREDIT_WORDS_PATTERN.containsMatchIn(content) ||
        SUCCESS_PATTERN.containsMatchIn(content)
      return !isPhoneNumber(title) &&
        !isOtp(content) &&
        saysDirection &&
        NOT_LISTED_PATTERNS.none { it.containsMatchIn(content) }
    }
  }

  /**
   * One message inside a notification. `id` tells messages apart: a message in a
   * conversation is identified by its own time and text (stable when the
   * conversation is shown again), a line in a list by its text, and anything else
   * by the notification and its time. With `repeatWindowMs`, the same id seen
   * again after that long counts as a new message.
   */
  private data class Message(
    val text: String,
    val postedAt: Long,
    val id: String,
    val kind: Kind,
    val repeatWindowMs: Long? = null
  )

  /** Where a message came from in the notification (see readMessages). */
  private enum class Kind { CONVERSATION, LONG_TEXT, LIST_LINE, TEXT }

  /**
   * The last long text of each SMS notification, by notification key. Some SMS apps
   * add each new message under the old ones in one long text, so only the new part
   * is read (newLongText). Memory only: forgotten when Android stops the app.
   * Android calls the listener on one thread, so no lock is needed.
   */
  private val lastLongTexts = mutableMapOf<String, String>()

  /**
   * All messages in a notification, read in full.
   *
   * SMS apps such as Google Messages put a whole conversation in one
   * notification (MessagingStyle). Its short text only shows the newest message,
   * so each message is read from the conversation itself. Other apps use the
   * expanded text (BIG_TEXT), a list of lines (InboxStyle) or the normal text.
   */
  private fun readMessages(extras: Bundle, sbn: StatusBarNotification): List<Message> {
    val postTime = sbn.postTime
    @Suppress("DEPRECATION")
    val conversation = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
    if (!conversation.isNullOrEmpty()) {
      val messages = conversation.mapNotNull { item ->
        val bundle = item as? Bundle ?: return@mapNotNull null
        val text = bundle.getCharSequence("text")?.toString()?.trim().orEmpty()
        if (text.isEmpty()) {
          return@mapNotNull null
        }
        val time = bundle.getLong("time", 0L).takeIf { it > 0 } ?: postTime
        Message(text, time, "message|$time|$text", Kind.CONVERSATION)
      }
      if (messages.isNotEmpty()) {
        return messages
      }
    }

    // Includes the post time: a UPI app may reuse one notification for two equal
    // payments from the same person. Missing a payment is worse than a possible
    // duplicate, which the review screen flags.
    val notificationId = "notification|${sbn.key}|$postTime"
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    if (bigText.isNotEmpty()) {
      return listOf(Message(bigText, postTime, "$notificationId|$bigText", Kind.LONG_TEXT))
    }
    // A list of lines is posted again, old lines included, each time a line is added.
    // So a line is told apart by its text, not the post time, or every old line would
    // be captured again. The same text twice in one list is two payments, so each
    // copy is numbered. The title is left out of its fingerprint (fingerprintOf):
    // it often counts the lines ("3 new messages") and changes with each one.
    val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
    if (!lines.isNullOrEmpty()) {
      val copies = mutableMapOf<String, Int>()
      return lines.map { it.toString().trim() }
        .filter { it.isNotEmpty() }
        .map { line ->
          val copy = (copies[line] ?: 0) + 1
          copies[line] = copy
          Message(line, postTime, "lines|${sbn.key}|$copy|$line", Kind.LIST_LINE, LINE_REPEAT_WINDOW_MS)
        }
    }
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    return if (text.isEmpty()) emptyList() else listOf(Message(text, postTime, "$notificationId|$text", Kind.TEXT))
  }

  /** What tells one kept message apart in CapturedNotificationStore. */
  private fun fingerprintOf(sbn: StatusBarNotification, title: String, message: Message): String =
    if (message.kind == Kind.LIST_LINE) {
      "${sbn.packageName}|${message.id}"
    } else {
      "${sbn.packageName}|$title|${message.id}"
    }

  /**
   * The part of an SMS app's long text not read yet: null when the text is the same
   * as last time (shown again), only the new lines when the app added them under the
   * old ones, otherwise the whole text.
   */
  private fun newLongText(key: String, text: String): String? {
    val previous = lastLongTexts.remove(key)
    lastLongTexts[key] = text
    if (lastLongTexts.size > MAX_LONG_TEXTS) {
      lastLongTexts.remove(lastLongTexts.keys.first())
    }
    return when {
      previous == null -> text
      text == previous -> null
      text.startsWith("$previous\n") -> text.substring(previous.length + 1).trim().ifEmpty { null }
      else -> text
    }
  }

  /**
   * Keeps the payment messages in one notification. Returns true when a newly
   * kept one is worth a "Payment detected" alert.
   */
  private fun readNotification(sbn: StatusBarNotification): Boolean {
    // Also leaves out this app's own notifications and SMS copies such as Truecaller's.
    if (sbn.packageName !in SOURCE_APPS) {
      return false
    }
    val notification = sbn.notification ?: return false
    // Group summaries repeat their children's text, which would create duplicates.
    if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) {
      return false
    }

    val extras = notification.extras ?: return false
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
    // A message from a phone number is a person, never a bank: not kept at all.
    if (isPhoneNumber(title)) {
      return false
    }

    var alertNeeded = false
    for (message in readMessages(extras, sbn)) {
      val unread = if (message.kind == Kind.LONG_TEXT && sbn.packageName in SMS_APPS) {
        newLongText(sbn.key, message.text) ?: continue
      } else {
        message.text
      }
      val text = unread.take(MAX_TEXT_LENGTH)
      if (!looksLikePayment("$title $text")) {
        continue
      }
      val isNew = CapturedNotificationStore.add(
        context = applicationContext,
        fingerprint = fingerprintOf(sbn, title, message),
        packageName = sbn.packageName,
        notificationKey = sbn.key,
        title = title,
        text = text,
        postedAt = message.postedAt,
        repeatWindowMs = message.repeatWindowMs
      )
      alertNeeded = alertNeeded || (isNew && isWorthAlert(title, text) && !isAmazonNotice(sbn.packageName, title, text))
    }
    return alertNeeded
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    try {
      if (sbn != null && readNotification(sbn)) {
        ReviewReminder.show(applicationContext)
      }
    } catch (error: Exception) {
      // Never crash the listener because of one unusual notification.
      android.util.Log.w("UpiNotificationListener", "Could not read a notification", error)
    }
  }

  /**
   * A notification went away. When you dismissed or tapped a list of lines, the SMS
   * app starts a new list for the next message, so its lines are forgotten as seen:
   * the same text in the new list is a new payment. (Android 8 and later; Android 7
   * never calls this, and the 7-day window in LINE_REPEAT_WINDOW_MS covers it.)
   */
  override fun onNotificationRemoved(
    sbn: StatusBarNotification?,
    rankingMap: NotificationListenerService.RankingMap?,
    reason: Int
  ) {
    try {
      if (sbn == null) {
        return
      }
      lastLongTexts.remove(sbn.key)
      if (reason !in FORGET_REASONS || sbn.packageName !in SOURCE_APPS) {
        return
      }
      val extras = sbn.notification?.extras ?: return
      val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
      val lines = readMessages(extras, sbn).filter { it.kind == Kind.LIST_LINE }
      CapturedNotificationStore.forget(applicationContext, lines.map { fingerprintOf(sbn, title, it) })
    } catch (error: Exception) {
      android.util.Log.w("UpiNotificationListener", "Could not forget a removed notification", error)
    }
  }

  /**
   * Connected again (after a reboot, an app update, or Android stopping the
   * listener to save battery): payments that arrived meanwhile and are still in
   * the notification shade are read now. Ones already kept are skipped (the
   * seen list in CapturedNotificationStore).
   */
  override fun onListenerConnected() {
    super.onListenerConnected()
    try {
      // Notifications may have changed or gone while disconnected.
      lastLongTexts.clear()
      var alertNeeded = false
      for (sbn in activeNotifications.orEmpty()) {
        alertNeeded = readNotification(sbn) || alertNeeded
      }
      if (alertNeeded) {
        ReviewReminder.show(applicationContext)
      }
    } catch (error: Exception) {
      android.util.Log.w("UpiNotificationListener", "Could not read notifications on connect", error)
    }
  }

  /**
   * Android can disconnect the listener (after an app update, or when the phone
   * saves battery). Ask to be connected again straight away.
   */
  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    requestRebind(ComponentName(this, PaymentNotificationListenerService::class.java))
  }
}
