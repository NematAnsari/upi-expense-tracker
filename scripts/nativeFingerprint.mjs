// Guards over-the-air updates. A phone takes the updates made for its app
// version (app.json "version", runtimeVersion policy "appVersion"), so the
// native code (Android code, native packages, config plugins) must not change
// while the version stays the same.
//   node scripts/nativeFingerprint.mjs save    after a successful build (npm run build)
//   node scripts/nativeFingerprint.mjs check   before an update (npm run update): stops if it changed

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';
import { nativeCheckProblem } from './nativeCheck.mjs';

const require = createRequire(import.meta.url);
// Comes with Expo (the same tool EAS uses for the "fingerprint" policy).
const { createFingerprintAsync } = require('@expo/fingerprint');

const SAVED_FILE = 'native-fingerprint.json';

async function main(command) {
  const version = JSON.parse(readFileSync('app.json', 'utf8')).expo.version;
  const { hash } = await createFingerprintAsync(process.cwd());
  if (command === 'save') {
    writeFileSync(SAVED_FILE, `${JSON.stringify({ version, hash }, null, 2)}\n`);
    console.log(`Remembered the native code of the version ${version} build.`);
    return 0;
  }
  if (command === 'check') {
    const saved = existsSync(SAVED_FILE) ? JSON.parse(readFileSync(SAVED_FILE, 'utf8')) : null;
    const problem = nativeCheckProblem(saved, { version, hash });
    if (problem) {
      console.error(problem);
      return 1;
    }
    console.log(`Native code unchanged since the version ${version} build: safe to publish an update.`);
    return 0;
  }
  console.error('Use: node scripts/nativeFingerprint.mjs save | check');
  return 1;
}

main(process.argv[2]).then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
