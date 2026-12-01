/** Shared presentation for an already-authorized profile photo. The caller owns the URI, modal lifetime and editing.
 * A calm entrance and two halo breaths frame the image; live Reduce Motion and hiding cancel all decorative work.
 * Long names scroll in their own bounded header, keeping Close and the uncropped photo available on short screens.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { colors } from '@/constants/theme';
import { AVATAR_PICKER_LABEL } from '@/data/media';
import { FOCAL, SPRING_SHEET } from '@/theme/motion';
import { TYPE, figtree } from '@/theme/fonts';

type ProfilePhotoViewerProps = {
  uri: string;
  name: string;
  visible: boolean;
  /** The persistent avatar reads the live preference before opening; unknown is treated as reduced. */
  reduceMotion?: boolean;
  onClose: () => void;
  onError: () => void;
  /** Only the existing editable-owner path supplies this; viewing never requests photo-library access. */
  onChange?: () => void;
};

export function ProfilePhotoViewer({ uri, name, visible, reduceMotion: reduced = true, onClose, onError, onChange }: ProfilePhotoViewerProps) {
  const wasOpen = useRef(false);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const opacity = useSharedValue(1), scale = useSharedValue(1), lift = useSharedValue(0), halo = useSharedValue(0.45);
  const id = `profile-photo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  useEffect(() => {
    const stop = () => { cancelAnimation(opacity); cancelAnimation(scale); cancelAnimation(lift); cancelAnimation(halo); };
    const opening = visible && !wasOpen.current;
    wasOpen.current = visible;
    stop();
    if (!visible || reduced) {
      opacity.value = 1; scale.value = 1; lift.value = 0; halo.value = 0.45;
      return stop;
    }
    // A live preference resolving to motion-allowed must never rewind a photo already on screen.
    if (!opening) {
      opacity.value = 1; scale.value = 1; lift.value = 0; halo.value = 0.45;
      return stop;
    }
    opacity.value = 0; scale.value = 0.96; lift.value = 12; halo.value = 0.45;
    opacity.value = withTiming(1, { duration: 220 });
    scale.value = withSpring(1, SPRING_SHEET);
    lift.value = withSpring(0, SPRING_SHEET);
    // Two gentle breaths, then rest. Never spin, crop or continuously animate the person's photograph.
    halo.value = withRepeat(withTiming(0.7, { duration: 2400 }), 2, true);
    return stop;
  }, [visible, reduced, opacity, scale, lift, halo]);
  const entrance = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }, { translateY: lift.value }] }));
  const ambience = useAnimatedStyle(() => ({ opacity: halo.value }));
  const side = Math.max(0, Math.min(560, stage.width - 32, stage.height - 32));
  return <SafeAreaView style={styles.root} accessibilityViewIsModal accessibilityElementsHidden={!visible}
    importantForAccessibility={visible ? 'yes' : 'no-hide-descendants'}>
    <Animated.View testID="profile-photo-ambience" pointerEvents="none" accessible={false} accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants" aria-hidden style={[StyleSheet.absoluteFill, ambience]}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox="0 0 1 1" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`${id}-jade`} cx="0.18" cy="0.28" rx="0.65" ry="0.5" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={FOCAL.neonJade} stopOpacity="0.24" /><Stop offset="1" stopColor={FOCAL.neonJade} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}-cyan`} cx="0.85" cy="0.72" rx="0.6" ry="0.5" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={FOCAL.islandCyan} stopOpacity="0.18" /><Stop offset="1" stopColor={FOCAL.islandCyan} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="1" height="1" fill={`url(#${id}-jade)`} /><Rect width="1" height="1" fill={`url(#${id}-cyan)`} />
      </Svg>
    </Animated.View>
    <View style={styles.toolbar}>
      <ScrollView testID="profile-photo-name" style={styles.nameScroll} contentContainerStyle={styles.nameContent} showsVerticalScrollIndicator>
        <Text style={styles.kicker}>Profile photo</Text>
        <Text accessibilityRole="header" style={styles.name}>{name}</Text>
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Close profile photo" onPress={onClose} haptic="selection" style={styles.close}>
        <Ionicons name="close" color={colors.onVideo} size={20} /><Text style={styles.closeText}>Close</Text>
      </Pressable>
    </View>
    <View testID="profile-photo-stage" style={styles.stage} onLayout={({ nativeEvent: { layout } }) => {
      setStage(current => current.width === layout.width && current.height === layout.height ? current : { width: layout.width, height: layout.height });
    }}>
      <Animated.View testID="profile-photo-frame" style={[styles.frame, { width: side, height: side }, entrance]}>
        <Image accessible accessibilityRole="image" accessibilityLabel={`${name}’s profile photo`} source={{ uri }}
          resizeMode="contain" style={styles.photo} onError={onError} />
      </Animated.View>
    </View>
    {onChange ? <View style={styles.footer}>
      <Pressable accessibilityRole="button" accessibilityLabel={AVATAR_PICKER_LABEL} onPress={onChange} haptic="selection" style={styles.change}>
        <Ionicons name="camera-outline" size={18} color={colors.onVideo} /><Text style={styles.changeText}>Change photo</Text>
      </Pressable>
    </View> : null}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: FOCAL.videoBase, paddingHorizontal: 16 },
  toolbar: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  nameScroll: { flex: 1, minWidth: 0, maxHeight: 96 },
  nameContent: { gap: 4, paddingBottom: 4 },
  kicker: { ...TYPE.caption, ...figtree('800'), color: FOCAL.islandCyan, letterSpacing: 1.1, textTransform: 'uppercase' },
  name: { ...TYPE.section, ...figtree('700'), color: colors.onVideo },
  close: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6,
    maxWidth: '50%', borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  closeText: { ...TYPE.button, ...figtree('700'), color: colors.onVideo, flexShrink: 1 },
  stage: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' },
  frame: { borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', padding: 8,
    backgroundColor: FOCAL.ink, shadowColor: FOCAL.neonJade, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 28, elevation: 4 },
  photo: { width: '100%', height: '100%', borderRadius: 18 },
  footer: { alignItems: 'center', paddingVertical: 12 },
  change: { minHeight: 44, maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14, backgroundColor: FOCAL.jadeInk },
  changeText: { ...TYPE.button, ...figtree('700'), color: colors.onVideo, flexShrink: 1, textAlign: 'center' },
});
