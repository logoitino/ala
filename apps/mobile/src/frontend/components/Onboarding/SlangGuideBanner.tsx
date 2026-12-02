/** UX-13 readable shared type preserves every action and required notice. Existing athlete support screen/helper: visible money copy names personal gifts; identifiers and financial behavior stay unchanged.
 * Home density: one compact tip chip (not a card stack); dismiss stays local — this is not an Activity inbox row.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatedButton } from '@/components/UI/AnimatedButton';
import { colors, radii } from '@/constants/theme';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { telemetry } from '@/services/TelemetryManager';
import { FOCAL } from '@/theme/motion';
import { TYPE, figtree } from '@/theme/fonts';

const STORAGE_KEY = 'tapuai.slangGuideDismissed';

type SlangGuideBannerProps = {
  overlay?: boolean;
  /** When true, hide so live score / rivalry are not stacked with this tip. */
  suppressed?: boolean;
};

/**
 * @purpose Home Mālo / Seki explainer. Copy and visibility come from Look / Features (`copy.slangLine`, `layouts.slangGuide`).
 * @param overlay When true, sits over Highlights chrome instead of in the feed header.
 * @param suppressed Parent hides the tip while a live scoreboard already owns the top chrome.
 * @sideEffects AsyncStorage dismiss key; `feature_tap` slang.
 */
export function SlangGuideBanner({ overlay = false, suppressed = false }: SlangGuideBannerProps) {
  const insets = useSafeAreaInsets();
  const { live } = useAppRuntime();
  const [visible, setVisible] = useState(false);
  const copy = live.copy.slangLine.trim() || 'Gifts go to the athlete’s family • Seki = Awesome Play';

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (active && value !== '1') setVisible(true);
      })
      .catch(() => {
        if (active) setVisible(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    telemetry.trackFeature('slang', 'home');
    void AsyncStorage.setItem(STORAGE_KEY, '1');
  };

  if (suppressed || !visible || !live.layouts.slangGuide) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        overlay ? styles.overlay : styles.inline,
        overlay && { paddingTop: insets.top + 8 },
      ]}
    >
      <View style={styles.banner} accessibilityRole="summary" accessibilityLabel={copy}>
        <Text style={styles.copy} numberOfLines={2}>
          {copy}
        </Text>
        <AnimatedButton
          haptic="selection"
          accessibilityLabel="Dismiss slang guide"
          onPress={dismiss}
          contentStyle={styles.dismiss}
        >
          <Text style={styles.dismissLabel}>OK</Text>
        </AnimatedButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    paddingHorizontal: 12,
  },
  inline: {
    paddingHorizontal: 0,
    paddingTop: 4,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 248, 225, 0.92)',
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: FOCAL.electricGold,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  copy: {
    flex: 1,
    color: colors.text,
    ...TYPE.caption,
    ...figtree('700'),
  },
  dismiss: {
    minHeight: 32,
    minWidth: 44,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: FOCAL.goldInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissLabel: {
    color: colors.onAccent,
    ...TYPE.caption,
    ...figtree('800'),
  },
});
