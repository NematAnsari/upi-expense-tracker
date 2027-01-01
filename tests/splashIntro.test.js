// The splash animation ("Draw", picked by the owner on 2027-01-01): when it plays,
// and that it lines up with the system splash and can never stay over the app.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { colors } from '../src/constants/theme.js';
import { playsSplashIntro } from '../src/domain/splashIntro.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the splash animation plays on a normal open only', () => {
  assert.equal(playsSplashIntro('/', false), true, 'opened on Expenses');
  assert.equal(playsSplashIntro('/review-payments', false), false, 'the "Payment detected" alert opens Review at once');
  assert.equal(playsSplashIntro('/person/Test', false), false, 'any other screen from a link');
  assert.equal(playsSplashIntro('/', true), false, '"Remove animations" is on');
  assert.equal(playsSplashIntro(undefined, false), false);
});

test('it starts from the same picture as the system splash', () => {
  const app = JSON.parse(read('app.json'));
  const [, splash] = app.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen');
  const intro = read('src/components/wrappers/SplashIntro.js');
  assert.equal(splash.backgroundColor, colors.primary, 'the same green');
  assert.ok(intro.includes('backgroundColor: colors.primary'));
  assert.ok(intro.includes(`const BOX = ${splash.imageWidth};`), 'the wallet the same size');
  assert.equal(splash.image, './assets/splash-icon.png');
  assert.ok(intro.includes("import walletImage from '../../../assets/splash-icon.png';"), 'the same picture');
});

test('it always ends: on time, on a tap, and only once the database is open', () => {
  const intro = read('src/components/wrappers/SplashIntro.js');
  assert.ok(intro.includes('setTimeout(onDone, TOTAL + 50)'));
  assert.ok(intro.includes('onPress={onDone}'));
  const layout = read('src/app/_layout.js');
  assert.ok(layout.includes('playsSplashIntro(pathname, reduceMotion)'));
  // Inside the database provider, after the screens: the database error screen shows without it.
  const inside = layout.slice(layout.indexOf('<SQLiteProvider'), layout.indexOf('</SQLiteProvider>'));
  assert.ok(inside.indexOf('<SplashIntroOnOpen />') > inside.indexOf('</AppErrorBoundary>'));
});

test('it covers the whole screen, not a strip under the app', () => {
  const intro = read('src/components/wrappers/SplashIntro.js');
  const screen = intro.slice(intro.indexOf('  screen: {'), intro.indexOf('},', intro.indexOf('  screen: {')));
  for (const part of ["position: 'absolute'", 'top: 0', 'right: 0', 'bottom: 0', 'left: 0']) {
    assert.ok(screen.includes(part), part);
  }
  // React Native 0.88 dropped StyleSheet.absoluteFillObject: spreading it adds nothing,
  // which put the first splash under the screen where nobody saw it.
  const files = readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter((name) =>
    name.endsWith('.js'),
  );
  const users = files.filter((name) => read(`src/${name.replaceAll('\\', '/')}`).includes('absoluteFillObject'));
  assert.deepEqual(users, []);
});

test('the splash practice screen is gone', () => {
  assert.equal(existsSync(new URL('../src/app/splash-preview.js', import.meta.url)), false);
  assert.equal(existsSync(new URL('../src/components/splashPreview', import.meta.url)), false);
  assert.ok(!read('src/app/(tabs)/more.js').includes('splash-preview'));
  assert.ok(!read('src/app/_layout.js').includes('splash-preview'));
});
