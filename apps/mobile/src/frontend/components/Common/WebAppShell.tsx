/**
 * GUEST-ACCESS-01 signed-out chrome never mounts discovery data or account navigation.
 * Expo web chrome: at ≥820px, Facebook-style desktop rails (WEB-DESKTOP-01) around the existing
 * Router stack. Native ignores this wrapper. Below 820px the phone layout is unchanged.
 * UX-26 allocates the right column only when existing summaries add context, and reclaims empty rail space.
 * The tablet drawer loads extras only when open and dismisses on navigation. Desktop vs narrow branching waits until after mount so SSR HTML matches the first client paint.
 */
import { type ReactNode, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { usePathname } from 'expo-router';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useAuth } from '@/context/AuthContext';
import { hasAccountSession } from '@tapuai/shared-types';
import { TYPE, figtree } from '@/theme/fonts';
import { colors } from '@/constants/theme';
import {
  WEB_DESKTOP_TABLET,
  WEB_DESKTOP_THREE,
  webDesktopMode,
  type WebDesktopMode,
} from '@/hooks/useAppViewport';
import { FOCAL } from '@/theme/motion';
import { DesktopLeftRail } from '@/components/Common/DesktopLeftRail';
import { DesktopRightRail, desktopExtrasPanels } from '@/components/Common/DesktopRightRail';

export { WEB_DESKTOP_TABLET as WEB_PHONE_BREAKPOINT, WEB_DESKTOP_THREE };

type WebAppShellProps = {
  children: ReactNode;
  backgroundColor?: string;
};

/**
 * @purpose Wrap root app content for Expo web desktop layout without changing native layout.
 * @param children Root stack / providers content.
 * @param backgroundColor Canvas / center column background (runtime theme when provided).
 */
export function WebAppShell({ children, backgroundColor = colors.background }: WebAppShellProps) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const { live } = useAppRuntime();
  const panels = desktopExtrasPanels(pathname, live);
  const hasExtras = panels.matchups || panels.boosters;
  const { accountReady, needsAgeConfirmation, birthPrompt, isGuest, loading, session } = useAuth();
  const [layoutReady, setLayoutReady] = useState(Platform.OS !== 'web');
  const [rightOpen, setRightOpen] = useState<{ path: string; account: string | undefined; mode: WebDesktopMode } | null>(null);

  useEffect(() => {
    setLayoutReady(true);
  }, []);

  const mode: WebDesktopMode = webDesktopMode(width, Platform.OS, layoutReady);
  const chromeEligible = Boolean(accountReady && !needsAgeConfirmation && birthPrompt == null && !loading && !isGuest && hasAccountSession(session));
  const drawerOpen = Boolean(rightOpen && rightOpen.path === pathname && rightOpen.account === session?.user.id && rightOpen.mode === mode && mode === 'tablet' && chromeEligible && hasExtras);
  // Scope in render to prevent a stale first paint, then clear to prevent revival on return.
  useEffect(() => { setRightOpen(null); }, [mode, pathname, hasExtras, chromeEligible, session?.user.id]);

  if (Platform.OS !== 'web') return <>{children}</>;

  if (mode === 'mobile' || !accountReady || needsAgeConfirmation || birthPrompt != null || loading || isGuest || !hasAccountSession(session)) {
    return <View style={[styles.fill, { backgroundColor }]}>{children}</View>;
  }

  const three = mode === 'desktop';

  return (
    <View
      style={[styles.desktopCanvas, { backgroundColor: FOCAL.backgroundBase }]}
      accessibilityLabel="Tapua'i web app"
    >
      <View style={styles.atmosphere} pointerEvents="none" />
      <View style={[styles.shellRow, { backgroundColor }]}>
        <DesktopLeftRail compact={!three} />
        <View style={styles.centerColumn}>{children}</View>
        {three && hasExtras ? <DesktopRightRail /> : null}
      </View>

      {!three && hasExtras ? (
        <>
          <Pressable
            onPress={() => setRightOpen({ path: pathname, account: session?.user.id, mode })}
            accessibilityRole="button"
            accessibilityLabel="Open extras panel"
            style={styles.fab}
          >
            <Ionicons name="albums-outline" size={22} color={colors.surface} />
          </Pressable>
          {drawerOpen ? <Modal
            visible={drawerOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setRightOpen(null)}
          >
            <View style={styles.drawerRoot}>
              <Pressable
                style={styles.drawerScrim}
                onPress={() => setRightOpen(null)}
                accessibilityLabel="Close extras panel"
              />
              <View style={styles.drawerPanel}>
                <View style={styles.drawerHeader}>
                  <Text accessibilityRole="header" style={styles.drawerTitle}>Explore Tapua’i</Text>
                  <Pressable
                    onPress={() => setRightOpen(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Close extras panel"
                    style={styles.drawerClose}
                  >
                    <Ionicons name="close" size={22} color={colors.text} />
                  </Pressable>
                </View>
                <DesktopRightRail drawer onNavigate={() => setRightOpen(null)} />
              </View>
            </View>
          </Modal> : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  desktopCanvas: {
    flex: 1,
  },
  atmosphere: {
    ...StyleSheet.absoluteFill,
    backgroundColor: FOCAL.mistJade,
    opacity: 0.4,
  },
  shellRow: {
    flex: 1,
    flexDirection: 'row',
    maxWidth: 1680,
    width: '100%',
    alignSelf: 'center',
    overflow: 'hidden',
  },
  centerColumn: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  drawerRoot: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  drawerScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(11, 26, 20, 0.4)',
  },
  drawerPanel: {
    width: 420,
    maxWidth: '90%',
    height: '100%',
    backgroundColor: colors.background,
  },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  drawerTitle: { flex: 1, minWidth: 0, ...TYPE.section, ...figtree('800'), color: colors.text },
  drawerClose: {
    alignSelf: 'flex-end',
    padding: 12,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
