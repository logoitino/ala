/**
 * The empty Home feed message and, on the Beyond switch, its Share a clip / Open Beyond the Game actions
 * (split out of app/(tabs)/index.tsx for R4-03; behaviour unchanged). The route still owns the copy choice,
 * the centred `boot` wrapper and the upload sheet; this file only renders what it is handed.
 * UX-24 bounds recovery controls and wraps complete action labels without changing route/upload behavior.
 * UX-13 aligns existing readable type and wrapping without changing any action or notice.
 */
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { useRouter } from 'expo-router';

import { AnimatedButton } from '@/components/UI/AnimatedButton';
import { colors } from '@/constants/theme';
import type { HighlightFeedFilter } from '@/data/highlights';
import type { AppRuntimeConfig } from '@/lib/runtime';
import { FOCAL } from '@/theme/motion';
import { TYPE, figtree } from '@/theme/fonts';

/**
 * @purpose Tell the fan why the Home / Beyond feed is empty and, on Beyond, offer the two ways forward.
 * @param emptyCopy Message chosen by the route for the current pill.
 * @param feedFilter Current pill; only `beyond` shows the actions.
 * @param runtime Published runtime (Share a clip shows only while the Upload tab is on).
 * @param openUpload Opens the shared upload sheet.
 * @param router Route's router, used for `/beyond`.
 */
export function HomeFeedEmpty({
  emptyCopy,
  feedFilter,
  runtime,
  openUpload,
  router,
}: {
  emptyCopy: string;
  feedFilter: HighlightFeedFilter;
  runtime: AppRuntimeConfig;
  openUpload: () => void;
  router: ReturnType<typeof useRouter>;
}) {
  return (
    <>
      <Text accessibilityRole="header" style={styles.empty}>{emptyCopy}</Text>
      {feedFilter === 'beyond' ? (
        <View style={styles.emptyActions}>
          {runtime.tabs.upload ? (
            <AnimatedButton haptic="light" accessibilityRole="button" accessibilityLabel="Share a clip" style={styles.actionHit} contentStyle={styles.emptyPrimary} onPress={openUpload}>
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text style={styles.emptyPrimaryLabel}>Share a clip</Text>
            </AnimatedButton>
          ) : null}
          <AnimatedButton haptic="selection" accessibilityRole="link" accessibilityLabel="Open Beyond the Game" style={styles.actionHit} contentStyle={styles.emptySecondary} onPress={() => router.push('/beyond')}>
            <Text style={styles.emptySecondaryLabel}>Open Beyond the Game</Text>
          </AnimatedButton>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  empty: {
    color: colors.onVideo,
    ...TYPE.body,

    ...figtree('700'),
    textAlign: 'center',
  },
  actionHit: { minHeight: 44, minWidth: 44, maxWidth: '100%' },
  emptyActions: {
    maxWidth: '100%',
    marginTop: 12,
    gap: 8,
    alignItems: 'center',
  },
  emptyPrimary: {
    minHeight: 44,
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: FOCAL.jadeInk,
  },
  emptyPrimaryLabel: {
    maxWidth: '100%',
    flexShrink: 1,
    textAlign: 'center',
    color: '#FFFFFF',
    ...TYPE.button,
    ...figtree('800'),
  },
  emptySecondary: {
    minHeight: 44,
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 999,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.onVideoMuted,
  },
  emptySecondaryLabel: {
    maxWidth: '100%',
    flexShrink: 1,
    textAlign: 'center',
    color: colors.onVideo,
    ...TYPE.button,
    ...figtree('700'),
  },
});
