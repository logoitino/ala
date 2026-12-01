/** Shared popup entrance keeps its children and actions stable. Live reduced motion cancels movement immediately.
 * A preference resolving after opening never rewinds visible content; only an active opening edge runs the lift.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { SPRING_SHEET } from '@/theme/motion';

type SheetRiseProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Animation input only; the owning Modal retains visibility and dismissal authority. */
  active?: boolean;
};

export function SheetRise({ children, style, active = true }: SheetRiseProps) {
  const reduce = useReduceMotion();
  const y = useSharedValue(0), opacity = useSharedValue(1);
  const wasActive = useRef(false);
  useEffect(() => {
    let frame: number | null = null;
    const stop = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      cancelAnimation(y); cancelAnimation(opacity);
    };
    const opening = active && !wasActive.current;
    wasActive.current = active;
    stop();
    if (!active) {
      y.value = reduce ? 0 : 28; opacity.value = reduce ? 1 : 0;
      return stop;
    }
    // Unknown/reduced preference and interrupted Strict Mode setup both leave an active sheet usable and settled.
    if (reduce || !opening) {
      y.value = 0; opacity.value = 1;
      return stop;
    }
    y.value = 28; opacity.value = 0;
    frame = requestAnimationFrame(() => {
      frame = null;
      y.value = withSpring(0, SPRING_SHEET);
      opacity.value = withTiming(1, { duration: 180 });
    });
    return stop;
  }, [active, reduce, y, opacity]);
  const anim = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
