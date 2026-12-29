package expo.modules.upinotificationlistener

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The bridge JavaScript uses to check settings and read captured notifications. */
class UpiNotificationListenerModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** Opens a settings screen. False when the phone has no screen for it. */
  private fun startIfPossible(intent: Intent): Boolean =
    try {
      context.startActivity(intent)
      true
    } catch (error: ActivityNotFoundException) {
      false
    }

  override fun definition() = ModuleDefinition {
    Name("UpiNotificationListener")

    /** True when the user has switched on Notification access for this app. */
    Function("isPermissionGranted") {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners").orEmpty()
      val component = ComponentName(context, PaymentNotificationListenerService::class.java)
      enabled.split(":").any { entry ->
        ComponentName.unflattenFromString(entry) == component
      }
    }

    /**
     * Asks Android to (re)connect the listener. Safe to call often. Fixes
     * detection silently stopping after an app update or battery saving.
     */
    Function("reconnectListener") {
      val component = ComponentName(context, PaymentNotificationListenerService::class.java)
      android.service.notification.NotificationListenerService.requestRebind(component)
    }

    /**
     * True when battery saving will not stop the app in the background
     * (OnePlus: Battery set to "Unrestricted").
     */
    Function("isBatteryUnrestricted") {
      val powerManager = context.getSystemService(PowerManager::class.java)
      powerManager?.isIgnoringBatteryOptimizations(context.packageName) ?: false
    }

    /**
     * Opens Android's Notification access screen. False when this phone has
     * none (some Android Go phones do not let apps read notifications).
     */
    Function("openPermissionSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      startIfPossible(intent)
    }

    /** Opens this app's info page (battery, notifications, "Allow restricted settings"). False if it cannot. */
    Function("openAppSettings") {
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
        .setData(Uri.fromParts("package", context.packageName, null))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      startIfPossible(intent)
    }

    /** Whether "Payment detected" alerts are switched on in the app. */
    Function("areRemindersEnabled") {
      ReviewReminder.isEnabled(context)
    }

    Function("setRemindersEnabled") { enabled: Boolean ->
      ReviewReminder.setEnabled(context, enabled)
    }

    /** Whether Android allows this app to show notifications at all. */
    Function("canShowReminders") {
      ReviewReminder.canPostNotifications(context)
    }

    AsyncFunction("getCapturedNotifications") {
      CapturedNotificationStore.getAll(context)
    }

    AsyncFunction("removeCapturedNotifications") { ids: List<String> ->
      CapturedNotificationStore.remove(context, ids)
      // The app has now picked these up (they show in Review Payments), so the
      // "Payment detected" alert is no longer needed.
      if (CapturedNotificationStore.getAll(context).isEmpty()) {
        ReviewReminder.clear(context)
      }
    }

    AsyncFunction("clearCapturedNotifications") {
      CapturedNotificationStore.clear(context)
    }
  }
}
