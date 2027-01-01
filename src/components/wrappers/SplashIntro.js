// The splash animation when RozPay opens (the owner picked "Draw" on a practice
// screen, 2027-01-01). The system splash (forest green with the white wallet 200
// wide, app.json) hands over to this same picture; then the wallet draws itself
// line by line, "RozPay" comes under it, and the app fades in. About 1.7 seconds,
// and a tap skips it. _layout leaves it out when the app opens on another screen
// (the "Payment detected" alert) or with "Remove animations" on (playsSplashIntro).

import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import walletImage from '../../../assets/splash-icon.png';
import { colors, fontSize } from '../../constants/theme';

// The system splash draws the 1024 px wallet image 200 wide in the middle of the
// screen (app.json imageWidth); the wallet itself ends 148 from the top of that box.
const BOX = 200;
const NAME_TOP = 164;

// When each part runs, in ms after the app is ready: the picture of the wallet
// fades, its lines draw, the clasp's dot, the name, then the fade into the app.
const WALLET_OUT = [0, 150];
const DRAW = [100, 900];
const DOT = [750, 950];
const NAME = [900, 1200];
const EXIT = [1400, 1650];
const TOTAL = EXIT[1];

const linear = Easing.linear;
const easeOut = Easing.out(Easing.cubic);
const easeInOut = Easing.inOut(Easing.cubic);

// The wallet as lines, on the image's 1024 grid: the outline (back pocket, body,
// top edge), the clasp, then the ₹. `length` is a little more than each line's length.
const WALLET_LINES = [
  {
    d: 'M634 416 L634 332 L316 332 Q266 332 266 382 L266 689 Q266 739 316 739 L708 739 Q758 739 758 689 L758 466 Q758 416 708 416 L312 416',
    length: 2100,
    width: 42,
  },
  { d: 'M738 511 L647 511 A48 48 0 0 0 647 607 L738 607', length: 400, width: 42 },
  {
    d: 'M400 497 L510 497 M400 537 L510 537 M445 497 Q485 497 485 536 Q485 575 445 575 L410 575 L482 645',
    length: 700,
    width: 22,
  },
];

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** 0 before `range` starts, 1 after it ends, eased in between. */
function step(t, range, easing) {
  'worklet';
  if (t <= range[0]) {
    return 0;
  }
  if (t >= range[1]) {
    return 1;
  }
  return easing((t - range[0]) / (range[1] - range[0]));
}

function DrawnLine({ t, d, length, width }) {
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - step(t.get(), DRAW, easeInOut)) }));
  return (
    <AnimatedPath
      d={d}
      fill="none"
      stroke={colors.onPrimary}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={[length, length]}
      animatedProps={props}
    />
  );
}

/** Plays once over the app, then calls onDone (also on a tap, and always after TOTAL). */
export function SplashIntro({ onDone }) {
  const t = useSharedValue(0);
  useEffect(() => {
    // Only shown with animations allowed (playsSplashIntro), so it always moves.
    t.set(withTiming(TOTAL, { duration: TOTAL, easing: linear, reduceMotion: ReduceMotion.Never }));
    // Ends on time even if the animation is held up, so it can never cover the app.
    const timer = setTimeout(onDone, TOTAL + 50);
    return () => clearTimeout(timer);
  }, [t, onDone]);

  const screen = useAnimatedStyle(() => ({ opacity: 1 - step(t.get(), EXIT, linear) }));
  const picture = useAnimatedStyle(() => ({ opacity: 1 - step(t.get(), WALLET_OUT, linear) }));
  const dot = useAnimatedProps(() => ({ opacity: step(t.get(), DOT, easeOut) }));
  const name = useAnimatedStyle(() => {
    const p = step(t.get(), NAME, easeOut);
    return { opacity: p, transform: [{ translateY: 10 * (1 - p) }] };
  });

  return (
    <Animated.View
      style={[styles.screen, screen]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {/* White status bar icons on the green; the app's dark ones come back when this closes. */}
      <StatusBar style="light" />
      <Pressable style={styles.fill} onPress={onDone} accessible={false}>
        <View style={styles.box}>
          <Animated.Image source={walletImage} resizeMode="contain" style={[styles.wallet, picture]} />
          <Svg width={BOX} height={BOX} viewBox="0 0 1024 1024" style={styles.wallet}>
            {WALLET_LINES.map((item) => (
              <DrawnLine key={item.d} t={t} d={item.d} length={item.length} width={item.width} />
            ))}
            <AnimatedCircle cx={650} cy={559} r={22} fill={colors.onPrimary} animatedProps={dot} />
          </Svg>
          <Animated.Text style={[styles.name, name]}>RozPay</Animated.Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Over every screen; the same green as the system splash. Written out, since
  // React Native 0.88 removed the old StyleSheet shortcut for it.
  screen: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.primary,
    zIndex: 1000,
    elevation: 1000,
  },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  box: { width: BOX, height: BOX, overflow: 'visible' },
  wallet: { position: 'absolute', left: 0, top: 0, width: BOX, height: BOX },
  name: {
    position: 'absolute',
    top: NAME_TOP,
    left: -80,
    right: -80,
    textAlign: 'center',
    fontSize: fontSize.xxl,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: colors.onPrimary,
  },
});
