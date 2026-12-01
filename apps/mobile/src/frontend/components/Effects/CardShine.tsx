/**
 * UX-38 keeps the original foil role and normal sweep, but hides/cancels decorative movement with live Reduce Motion and on unmount.
 * Foil-card light sweep: a soft diagonal streak that glides across the surface it is placed in
 * (the parent needs `overflow: hidden`). Used on the Aura card and Spotlight portraits. Runs on Reanimated, not Skia.
 */

import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';

export type CardShineProps = {
  /** Streak tilt, degrees. */
  angle?: number;
  /** One full pass end-to-end-and-reset, ms. Most of this is the streak sitting off-screen — that gap reads as the "pause" between sweeps. */
  loopMs?: number;
  /** Bright core tint (a near-white highlight). */
  color?: string;
  /** Wider tinted glow around the core — pass the tier/brand color so the sweep has contrast on light card faces, not just on dark ones. */
  tint?: string;
  /** Core streak width in px before feathering. */
  width?: number;
};

/**
 * @purpose Reusable "foil card" light sweep — a soft diagonal streak that glides across
 * whatever it is absolutely positioned inside (parent needs `overflow: 'hidden'`).
 * Combines a bright white core with a wider tier-colored glow so it reads on both the
 * dark Highlights ⚡ chrome and the pale Daylight card faces. Gives flat / low-tier
 * surfaces (Aura card at Tier 1, Spotlight portraits) a premium, alive feel on first
 * run, without depending on Skia or a gradient library.
 * @sideEffects A single continuous Reanimated `withRepeat(withTiming(...))` loop — most
 * of the travel distance is off-screen, so the streak only crosses the visible box for a
 * fraction of each loop, reading as a periodic sweep rather than a constant scroll.
 * Measures its own box via `onLayout`. `pointerEvents="none"` throughout.
 */
export function CardShine({
  angle = 18,
  loopMs = 3400,
  color = 'rgba(255,255,255,0.95)',
  tint = 'rgba(255,255,255,0.5)',
  width = 46,
}: CardShineProps) {
  const [box, setBox] = useState({ width: 240, height: 160 });
  const progress = useSharedValue(0);
  const reduced = useReduceMotion();

  useEffect(() => {
    cancelAnimation(progress);
    progress.value = 0;
    if (!reduced) progress.value = withRepeat(withTiming(1, { duration: loopMs, easing: Easing.linear }), -1, false);
    return () => { cancelAnimation(progress); };
  }, [loopMs, progress, reduced]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    setBox((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
  }, []);

  // Off-screen padding on each side makes the streak spend most of the loop hidden,
  // which reads as a pause between sweeps without any extra timing logic.
  const pad = Math.max(box.width * 2.2, 260);
  const groupWidth = width * 2.4;
  const travelStart = -groupWidth - pad;
  const travelEnd = box.width + pad;
  const groupStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0 : 1,
    transform: [
      { translateX: interpolate(progress.value, [0, 1], [travelStart, travelEnd]) },
      { rotate: `${angle}deg` },
    ],
  }));

  const groupHeight = box.height * 1.8;

  return (
    <View testID="card-shine" pointerEvents="none" accessible={false} aria-hidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      <Animated.View testID="card-shine-sweep"
        style={[styles.group, { width: groupWidth, height: groupHeight, top: -box.height * 0.4 }, groupStyle]}
      >
        <View style={[styles.layer, { left: 0, width: groupWidth, backgroundColor: tint, opacity: 0.55 }]} />
        <View
          style={[
            styles.layer,
            { left: (groupWidth - width * 1.3) / 2, width: width * 1.3, backgroundColor: color, opacity: 0.65 },
          ]}
        />
        <View
          style={[
            styles.layer,
            { left: (groupWidth - width * 0.45) / 2, width: width * 0.45, backgroundColor: color, opacity: 0.95 },
          ]}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    position: 'absolute',
  },
  layer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
});

export default CardShine;
