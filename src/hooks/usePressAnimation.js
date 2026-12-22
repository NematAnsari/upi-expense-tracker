import { Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { press } from '../constants/motion';
import { opacity } from '../constants/theme';

/** A Pressable that can take an animated style and an `entering` animation. */
export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Press feedback for a button, chip or tile: while held it shrinks a little
 * (springs back on release) and fades. Only the look: what a tap does is unchanged.
 *   dimmed: faded the whole time and no shrink (disabled or busy).
 *   pressedOpacity: how faded while held; opacity.pressedFilled for filled buttons.
 * Use on an AnimatedPressable: add onPressIn / onPressOut and put animatedStyle
 * last in its style.
 */
export function usePressAnimation({ dimmed = false, pressedOpacity = opacity.pressed } = {}) {
  const held = useSharedValue(false);
  const animatedStyle = useAnimatedStyle(() => {
    const isHeld = held.get() && !dimmed;
    return {
      opacity: dimmed ? opacity.disabled : isHeld ? pressedOpacity : 1,
      transform: [{ scale: withSpring(isHeld ? press.scale : 1, press.spring) }],
    };
  });
  return {
    animatedStyle,
    onPressIn: () => held.set(true),
    onPressOut: () => held.set(false),
  };
}
