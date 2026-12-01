/** UX-31 uses the same live motion preference as reaction controls; normal feedback/action tuning stays unchanged.
 * UX-22 resets interrupted feedback when an action becomes unavailable.
 */
import { useEffect, type ReactNode } from 'react';
import {
  Pressable,
  type AccessibilityRole,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { impactPress, type PressHaptic } from '@/lib/haptics';
import { SPRING_SHEET } from '@/theme/motion';

type AnimatedButtonProps = {
  children: ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  haptic?: PressHaptic;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean };
};


function fireHaptic(kind: PressHaptic) {
  impactPress(kind);
}

/**
 * @purpose Spring-scale press wrapper with shared `impactPress` haptics for primary chrome (tabs, pills, FAB).
 */
export function AnimatedButton({
  children,
  onPress,
  disabled = false,
  haptic = 'light',
  scaleTo = 0.97,
  style,
  contentStyle,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityState,
}: AnimatedButtonProps) {
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  // A pending action can disable itself before pressOut. Do not leave its label faded or shrunken.
  useEffect(() => {
    if (disabled || reduceMotion) {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      scale.value = 1;
      opacity.value = 1;
    }
  }, [disabled, opacity, reduceMotion, scale]);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...accessibilityState, disabled }}
      aria-selected={accessibilityState?.selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPressIn={() => {
        if (disabled) return;
        scale.value = reduceMotion ? 1 : withSpring(scaleTo, SPRING_SHEET);
        opacity.value = reduceMotion ? 0.82 : withSpring(0.82, SPRING_SHEET);
      }}
      onPressOut={() => {
        if (disabled) { scale.value = 1; opacity.value = 1; return; }
        scale.value = reduceMotion ? 1 : withSpring(1, SPRING_SHEET);
        opacity.value = reduceMotion ? 1 : withSpring(1, SPRING_SHEET);
      }}
      onPress={(event) => {
        if (disabled) return;
        fireHaptic(haptic);
        onPress?.(event);
      }}
      style={style}
    >
      <Animated.View style={[contentStyle, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}
