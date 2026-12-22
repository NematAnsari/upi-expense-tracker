// One place for how things move, so every screen moves the same calm way.
// Every animation follows the phone's "Remove animations" setting
// (ReduceMotion.System): with it on, things just appear.

import { FadeInDown, ReduceMotion, SlideInDown } from 'react-native-reanimated';

const ENTER_MS = 250;

/** A card appearing on a screen: fades in while rising 8px. */
export const cardEnter = FadeInDown.duration(ENTER_MS)
  .withInitialValues({ opacity: 0, translateY: 8 })
  .reduceMotion(ReduceMotion.System);

/** A bottom sheet appearing: slides up from below the screen. */
export const sheetEnter = SlideInDown.duration(ENTER_MS).reduceMotion(ReduceMotion.System);

/** Press feedback: shrink a little, then spring back. */
export const press = {
  scale: 0.97,
  spring: { damping: 20, stiffness: 300, reduceMotion: ReduceMotion.System },
};
