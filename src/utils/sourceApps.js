// The apps payment notifications come from, with friendly names. Payment
// detection reads only these: the same lists are SMS_APPS and UPI_APPS in
// PaymentNotificationListenerService.kt, so change both together.

const SMS_APPS = [
  'com.google.android.apps.messaging',
  'com.android.mms',
  'com.oneplus.mms',
  'com.samsung.android.messaging',
];

const AMAZON_APP = 'in.amazon.mShop.android.shopping';

const UPI_APPS = {
  'com.google.android.apps.nbu.paisa.user': 'Google Pay',
  'com.phonepe.app': 'PhonePe',
  'net.one97.paytm': 'Paytm',
  'in.org.npci.upiapp': 'BHIM',
  [AMAZON_APP]: 'Amazon Pay',
};

/** True for an app payment detection reads (an SMS app or a UPI app). */
export function isPaymentSourceApp(packageName) {
  return isSmsApp(packageName) || Object.hasOwn(UPI_APPS, packageName ?? '');
}

/** True for an SMS app (bank messages), as opposed to a UPI app. */
export function isSmsApp(packageName) {
  return SMS_APPS.includes(packageName);
}

/** True for the Amazon app (Amazon Pay and order updates). */
export function isAmazonApp(packageName) {
  return packageName === AMAZON_APP;
}

/**
 * The Source an entry gets from a detected payment: the app the notification
 * came from and the bank, "SMS · Kotak Mahindra Bank" or "Google Pay".
 */
export function paymentSourceText(packageName, bankName) {
  return [sourceAppName(packageName) ?? 'Notification', bankName].filter(Boolean).join(' · ');
}

export function sourceAppName(packageName) {
  if (!packageName) {
    return null;
  }
  if (SMS_APPS.includes(packageName)) {
    return 'SMS';
  }
  return UPI_APPS[packageName] ?? 'App notification';
}
