/** UX-27 gives wide web a contained, scrollable story/action stack without shrinking its photo backdrop.
 * UX-13 readable shared type preserves every action and required notice.
 * UX-25 shares the same decorative photo story with explicit Sign in; hidden/admin visits no longer run its loops.
 * First fan visit introduces the gift mission on the Lovable welcome layout (2026-11 standard): a slowly
 * drifting wall of highlight photos behind a night gradient, the brand mark, one big headline and two
 * actions (Watch highlights, Sign in). Admin routes keep their own entry flow and leave the fan welcome
 * unseen for a later fan visit. Photos are local sample art in `assets/welcome/`; swap them there.
 */
import { GUEST_PREVIEW_HIGHLIGHTS } from '@tapuai/shared-types';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { WEB_DESKTOP_TABLET, WEB_DESKTOP_THREE } from '@/hooks/useAppViewport';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WelcomeBackdrop } from '@/components/Onboarding/WelcomeBackdrop';

import { BrandMark } from '@/components/UI/BrandMark';
import { KitButton } from '@/components/UI/Kit';
import { colors } from '@/constants/theme';
import { useOptionalSoftWall } from '@/context/SoftWallContext';
import { DONATION_MISSION, TAGLINE_HEADLINE, TAGLINE_LINE } from '@/data/malo';
import { ONBOARDING_SEEN_KEY } from '@/lib/auth';
import { DISPLAY_TEXT, figtree, TYPE } from '@/theme/fonts';

/**
 * @purpose One-time first-open welcome for guests — brand, the Give. Elevate. Celebrate. message and two
 *   actions: Watch highlights explicitly opens guest-friendly Home, or Sign in opens the account sheet.
 * @sideEffects AsyncStorage `tapuai.onboardingSeen`; Sign in opens Soft-Wall `signin`.
 */
export function WelcomeOverlay() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const wideWeb = Platform.OS === 'web' && width >= WEB_DESKTOP_TABLET;
  const desktopGutter = width >= WEB_DESKTOP_THREE ? 48 : 32;
  const softWall = useOptionalSoftWall();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(ONBOARDING_SEEN_KEY)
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

  const dismiss = async () => {
    setVisible(false);
    await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, '1');
  };

  // Admin visits must not obscure controls or consume the welcome reserved for the fan app.
  const adminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  // One shared story subtree preserves the exact copy and handlers across web/native wrappers.
  const storyContent = (
        <View testID="welcome-story" style={[styles.content, wideWeb && styles.desktopContent, { paddingBottom: wideWeb ? 0 : insets.bottom + 32, minHeight: wideWeb ? undefined : height * 0.5 }]}>
          <BrandMark dark size={34} />
          <Text style={styles.title} accessibilityRole="header">
            Give to the athletes you cheer for.
          </Text>
          {/* Owner-approved message (BRAND-01): plain text under the headline so it never competes with it. */}
          <View style={styles.tagline}>
            <Text style={styles.taglineHeadline}>{TAGLINE_HEADLINE}</Text>
            <Text style={styles.taglineLine}>{TAGLINE_LINE}</Text>
          </View>
          <Text style={styles.mission}>{DONATION_MISSION}</Text>
          <View style={styles.actions}>
            <KitButton
              label="Watch highlights"
              variant="light"
              size="lg"
              block
              haptic="medium"
              icon={<Ionicons name="play" size={16} color={colors.night} />}
              onPress={() => {
                router.navigate({ pathname: '/', params: { welcome: 'highlights' } });
                void dismiss();
              }}
            />
            {softWall ? (
              <KitButton
                label="Sign in"
                variant="glass"
                size="lg"
                block
                onPress={() => {
                  void dismiss();
                  softWall.requireAuth({ kind: 'signin', resume: () => undefined });
                }}
              />
            ) : null}
          </View>
          <Text style={styles.foot}>Preview up to {GUEST_PREVIEW_HIGHLIGHTS} public Highlights. Sign in to explore profiles and the rest of Tapua’i.</Text>
        </View>
  );
  return (
    <Modal animationType="fade" visible={visible && !adminRoute} onRequestClose={() => void dismiss()}>
      <View style={styles.screen}>
        {visible && !adminRoute ? <WelcomeBackdrop /> : null}
        {wideWeb ? <ScrollView testID="welcome-desktop-scroll" style={styles.desktopScroll}
          contentContainerStyle={[styles.desktopScrollContent, { paddingHorizontal: desktopGutter, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}>
          {storyContent}
        </ScrollView> : storyContent}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.videoSurface, overflow: 'hidden' },
  content: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 24, gap: 16 },
  desktopScroll: { flex: 1 },
  desktopScrollContent: { flexGrow: 1, justifyContent: 'flex-end', alignItems: 'flex-start' },
  // An automatic flex basis preserves natural story height; flex:0 alone becomes a zero-height basis on RN Web.
  desktopContent: { flex: 0, flexBasis: 'auto', flexShrink: 0, width: '100%', maxWidth: 600, paddingHorizontal: 0 },
  title: { ...DISPLAY_TEXT, ...TYPE.display,  color: colors.onVideo, letterSpacing: -1 },
  tagline: { gap: 2 },
  taglineHeadline: { ...figtree('800'), ...TYPE.body, color: colors.glow },
  taglineLine: { ...figtree('500'), ...TYPE.body,  color: colors.onVideoMuted },
  mission: { ...figtree('500'), ...TYPE.body,  color: colors.onVideoMuted },
  actions: { gap: 12 },
  foot: { ...figtree('500'), ...TYPE.body,  color: colors.onVideoMuted, textAlign: 'center' },
});
