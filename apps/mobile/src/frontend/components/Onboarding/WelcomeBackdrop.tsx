/** The existing welcome photo story, shared by first-open landing and explicit Sign in.
 * Decorative local artwork only: never intercepts input or exposes account data. Live Reduce Motion
 * stops the two original40s loops; unmounting a hidden presentation cancels its animations.
 */
import { useEffect, useId } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { figtree, TYPE } from '@/theme/fonts';

const TILES: { sport: string; image: ImageSourcePropType }[] = [
  { sport: 'Football', image: require('../../../../assets/welcome/welcome-football.jpg') },
  { sport: 'Basketball', image: require('../../../../assets/welcome/welcome-basketball.jpg') },
  { sport: 'Rugby', image: require('../../../../assets/welcome/welcome-rugby.jpg') },
  { sport: 'Volleyball', image: require('../../../../assets/welcome/welcome-volleyball.jpg') },
];
const TILE_HEIGHT = 256, TILE_GAP = 12;
const LOOP = (TILE_HEIGHT + TILE_GAP) * TILES.length;
const DRIFT_MS = 40000;

/** Keep the two original column orders and opposite trajectories; each mounted instance owns its player-free art. */
function DriftColumn({ offset, reverse, still, gradientId }: { offset: number; reverse: boolean; still: boolean; gradientId: string }) {
  const y = useSharedValue(reverse ? -LOOP : 0);
  useEffect(() => {
    if (still) { cancelAnimation(y); return; }
    y.value = withRepeat(withTiming(reverse ? 0 : -LOOP, { duration: DRIFT_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(y);
  }, [reverse, still, y]);
  const drift = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const ordered = [...TILES.slice(offset), ...TILES.slice(0, offset)];
  return <Animated.View style={[styles.column, drift]}>
    {[...ordered, ...ordered].map((tile, i) => <View key={`${tile.sport}-${i}`} style={styles.tile}>
      <Image source={tile.image} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 1 1">
        <Defs><LinearGradient id={`${gradientId}-${i}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.35" stopColor="#0E1315" stopOpacity="0" />
          <Stop offset="1" stopColor="#0E1315" stopOpacity="0.92" />
        </LinearGradient></Defs>
        <Rect x="0" y="0" width="1" height="1" fill={`url(#${gradientId}-${i})`} />
      </Svg>
      <Text style={styles.tileLabel}>{tile.sport}</Text>
    </View>)}
  </Animated.View>;
}

/** @purpose Preserve the landing artwork through an explicit account presentation; mount only while that presentation is shown. */
export function WelcomeBackdrop() {
  const still = useReduceMotion();
  const id = `welcome-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return <View testID="welcome-story-backdrop" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={styles.root}>
    <View style={styles.wall}>
      <DriftColumn offset={0} reverse={false} still={still} gradientId={`${id}-left`} />
      <DriftColumn offset={2} reverse still={still} gradientId={`${id}-right`} />
    </View>
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 1 1" pointerEvents="none">
      <Defs><LinearGradient id={`${id}-hero`} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#0E1315" stopOpacity="0.2" />
        <Stop offset="0.55" stopColor="#0E1315" stopOpacity="0.85" />
        <Stop offset="1" stopColor="#0E1315" stopOpacity="1" />
      </LinearGradient></Defs>
      <Rect x="0" y="0" width="1" height="1" fill={`url(#${id}-hero)`} />
    </Svg>
  </View>;
}
const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: colors.videoSurface, overflow: 'hidden' },
  wall: { position: 'absolute', top: -40, left: -40, right: -40, bottom: -40, flexDirection: 'row', gap: TILE_GAP, padding: TILE_GAP, opacity: 0.8, transform: [{ rotate: '-6deg' }, { scale: 1.15 }] },
  column: { flex: 1, gap: TILE_GAP },
  tile: { height: TILE_HEIGHT, borderRadius: 20, overflow: 'hidden', backgroundColor: '#1A2124' },
  tileLabel: { ...figtree('700'), position: 'absolute', left: 10, bottom: 8, ...TYPE.caption, color: colors.onVideo },
});
