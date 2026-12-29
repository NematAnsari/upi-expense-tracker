// The rule behind `npm run update` (see scripts/nativeFingerprint.mjs), kept
// apart so it can be tested without computing a fingerprint.

/**
 * Why an over-the-air update must not be published now, or null when it is
 * safe. saved: { version, hash } remembered after the last successful build,
 * or null. current: { version, hash } of the project now.
 */
export function nativeCheckProblem(saved, current) {
  if (!saved) {
    return 'No build has been remembered yet. Make a build first (npm run build), then publish updates for it.';
  }
  if (saved.version !== current.version) {
    return `The last build was version ${saved.version}, but app.json says ${current.version}. Make a build of ${current.version} first (npm run build).`;
  }
  if (saved.hash !== current.hash) {
    return `The native code changed since the version ${current.version} build. An update would reach phones without it. Raise "version" in app.json and make a new build (npm run build).`;
  }
  return null;
}
