// When the splash animation plays (components/wrappers/SplashIntro.js).

/**
 * True when the splash animation plays: the app opened on its first screen
 * (Expenses, "/"), not on another one from a link such as the "Payment detected"
 * alert (then Review opens straight away), and the phone's "Remove animations"
 * setting is off (reduceMotion false).
 */
export function playsSplashIntro(pathname, reduceMotion) {
  return pathname === '/' && !reduceMotion;
}
