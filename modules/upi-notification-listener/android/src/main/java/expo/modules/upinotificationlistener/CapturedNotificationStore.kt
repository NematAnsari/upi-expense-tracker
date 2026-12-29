package expo.modules.upinotificationlistener

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.util.UUID

/**
 * A small on-device queue of captured payment notifications.
 *
 * The listener service can run while the app's JavaScript is not running, so it
 * saves matches here. When the app opens, JavaScript reads them, stores what it
 * needs in its own database, and removes them from this queue.
 * Stored in private app storage: other apps cannot read it.
 */
object CapturedNotificationStore {
  private const val PREFS_NAME = "upi_notification_listener"
  private const val KEY_ITEMS = "captured"
  private const val KEY_SEEN = "seen_fingerprints"
  private const val MAX_ITEMS = 500
  private const val MAX_SEEN = 1000

  private val lock = Any()

  private fun prefs(context: Context) =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  private fun readArray(context: Context, key: String): JSONArray {
    val raw = prefs(context).getString(key, null) ?: return JSONArray()
    return try {
      JSONArray(raw)
    } catch (error: Exception) {
      JSONArray()
    }
  }

  private fun writeArray(context: Context, key: String, array: JSONArray) {
    prefs(context).edit().putString(key, array.toString()).apply()
  }

  /** Keeps only the last `max` entries so storage cannot grow without limit. */
  private fun keepNewest(array: JSONArray, max: Int): JSONArray {
    val trimmed = JSONArray()
    val start = maxOf(0, array.length() - max)
    for (index in start until array.length()) {
      trimmed.put(array.get(index))
    }
    return trimmed
  }

  private val SHORT_CODE = Regex("^[0-9a-f]{32}\$")

  /**
   * A short one-way code for a fingerprint (the first half of its SHA-256), so
   * the seen list can tell messages apart without holding their text.
   */
  private fun shortCode(fingerprint: String): String =
    MessageDigest.getInstance("SHA-256")
      .digest(fingerprint.toByteArray(Charsets.UTF_8))
      .take(16)
      .joinToString("") { "%02x".format(it.toInt() and 0xff) }

  /**
   * The seen list: { f: short code, at: when last seen }. Older versions kept the
   * whole fingerprint, message text included; those entries become codes here,
   * once, so messages seen before still count as seen.
   */
  private fun readSeen(context: Context): JSONArray {
    val stored = readArray(context, KEY_SEEN)
    val seen = JSONArray()
    var changed = false
    for (index in 0 until stored.length()) {
      val entry = stored.opt(index)
      val code = if (entry is JSONObject) entry.optString("f") else entry?.toString().orEmpty()
      if (entry is JSONObject && SHORT_CODE.matches(code)) {
        seen.put(entry)
      } else {
        val at = (entry as? JSONObject)?.optLong("at", 0L) ?: 0L
        seen.put(JSONObject().put("f", shortCode(code)).put("at", at))
        changed = true
      }
    }
    if (changed) {
      writeArray(context, KEY_SEEN, seen)
    }
    return seen
  }

  /** Where `code` is in the seen list, or -1. */
  private fun indexOfSeen(seen: JSONArray, code: String): Int {
    for (index in 0 until seen.length()) {
      if ((seen.opt(index) as? JSONObject)?.optString("f") == code) {
        return index
      }
    }
    return -1
  }

  /**
   * Adds a message unless it was seen before. A conversation notification (for
   * example Google Messages) keeps showing older messages, so "seen" is
   * remembered even after the app has picked an item up from the queue.
   * `fingerprint` identifies one message (see PaymentNotificationListenerService);
   * only its short code is remembered.
   * With `repeatWindowMs`, a message counts as seen only if it was last seen
   * within that time; without it, once seen is seen for good.
   * Returns true if something new was stored.
   */
  fun add(
    context: Context,
    fingerprint: String,
    packageName: String,
    notificationKey: String,
    title: String,
    text: String,
    postedAt: Long,
    repeatWindowMs: Long? = null
  ): Boolean {
    synchronized(lock) {
      val now = System.currentTimeMillis()
      val code = shortCode(fingerprint)
      val seen = readSeen(context)
      val seenAt = indexOfSeen(seen, code)
      if (seenAt >= 0) {
        if (repeatWindowMs == null) {
          return false
        }
        val entry = seen.opt(seenAt)
        val lastSeen = (entry as? JSONObject)?.optLong("at", 0L) ?: 0L
        seen.remove(seenAt)
        if (now - lastSeen < repeatWindowMs) {
          // Still being shown: remember it as seen now (moved to the newest end, so
          // it is not trimmed), and the wait starts again.
          seen.put(JSONObject().put("f", code).put("at", now))
          writeArray(context, KEY_SEEN, keepNewest(seen, MAX_SEEN))
          return false
        }
        // Not seen for that long: the same text again is a new payment (added below).
      }

      val items = readArray(context, KEY_ITEMS)
      items.put(
        JSONObject()
          .put("id", UUID.randomUUID().toString())
          .put("packageName", packageName)
          .put("notificationKey", notificationKey)
          .put("title", title)
          .put("text", text)
          .put("postedAt", postedAt)
          .put("capturedAt", now)
      )
      seen.put(JSONObject().put("f", code).put("at", now))

      writeArray(context, KEY_ITEMS, keepNewest(items, MAX_ITEMS))
      writeArray(context, KEY_SEEN, keepNewest(seen, MAX_SEEN))
      return true
    }
  }

  /**
   * Forgets messages as seen, so the same text shown again later counts as a new
   * message. Used for the lines of a list you dismissed or tapped: the SMS app then
   * starts a new list, and a line in it is a new payment.
   */
  fun forget(context: Context, fingerprints: List<String>) {
    if (fingerprints.isEmpty()) {
      return
    }
    synchronized(lock) {
      val codes = fingerprints.map { shortCode(it) }.toSet()
      val seen = readSeen(context)
      val kept = JSONArray()
      for (index in 0 until seen.length()) {
        val entry = seen.opt(index)
        val code = (entry as? JSONObject)?.optString("f").orEmpty()
        if (code !in codes) {
          kept.put(entry)
        }
      }
      if (kept.length() != seen.length()) {
        writeArray(context, KEY_SEEN, kept)
      }
    }
  }

  fun getAll(context: Context): List<Map<String, Any>> {
    synchronized(lock) {
      val items = readArray(context, KEY_ITEMS)
      return (0 until items.length()).map { index ->
        val item = items.getJSONObject(index)
        mapOf(
          "id" to item.optString("id"),
          "packageName" to item.optString("packageName"),
          "notificationKey" to item.optString("notificationKey"),
          "title" to item.optString("title"),
          "text" to item.optString("text"),
          "postedAt" to item.optLong("postedAt").toDouble(),
          "capturedAt" to item.optLong("capturedAt").toDouble()
        )
      }
    }
  }

  fun remove(context: Context, ids: List<String>) {
    synchronized(lock) {
      val idSet = ids.toSet()
      val items = readArray(context, KEY_ITEMS)
      val kept = JSONArray()
      for (index in 0 until items.length()) {
        val item = items.getJSONObject(index)
        if (!idSet.contains(item.optString("id"))) {
          kept.put(item)
        }
      }
      writeArray(context, KEY_ITEMS, kept)
    }
  }

  fun clear(context: Context) {
    synchronized(lock) {
      writeArray(context, KEY_ITEMS, JSONArray())
    }
  }
}
