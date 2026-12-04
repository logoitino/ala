/** UX-13 readable shared type preserves every action and required notice.
 * UX-37 uses a pale selected-link face so the existing jade label/icon stay readable; route and role gates are unchanged.
 * Expo web left navigation for the three-panel desktop shell (WEB-DESKTOP-01).
 * Replaces the bottom FanTabBar at ≥820px; collapses labels below 1280 (icons only).
 * UX-26 makes the left rail the one navigation home, including the existing qualified Booster route.
 * The web-only rail carries the welcome brand and exposes existing account settings; Crew stays on profiles.
 * RELEASE-AUDIT-01 marks the current destination explicitly for web assistive technology, including role homes.
 */
import { Fragment, useId, useState } from 'react';
import { type Href, usePathname, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useAuth } from '@/context/AuthContext';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { colors, space } from '@/constants/theme';
import { FONT, TYPE } from '@/theme/fonts';
import { ROLE_HOME } from '@/lib/roles';
import { useWebDesktopMode } from '@/hooks/useAppViewport';
import { BrandMark } from '@/components/UI/BrandMark';
import { DesktopAccountSettings } from '@/components/Common/DesktopAccountSettings';
import type { UserRole } from '@/types/database';

type NavItem = {
  key: string;
  label: string;
  href: Href;
  icon: keyof typeof Ionicons.glyphMap;
  iconOn: keyof typeof Ionicons.glyphMap;
  accessibilityLabel?: string;
  hint?: string;
};

const FAN_NAV: NavItem[] = [
  { key: 'home', label: 'Highlights', href: '/', icon: 'flash-outline', iconOn: 'flash' },
  { key: 'local', label: 'Local', href: '/local', icon: 'location-outline', iconOn: 'location' },
  // UX-17 school catalog — desktop Home omits the phone Local pill, so this rail is the web entry.
  {
    key: 'schools',
    label: 'Schools',
    href: '/local/directory',
    icon: 'school-outline',
    iconOn: 'school',
  },
  { key: 'spotlight', label: 'Spotlight', href: '/spotlight', icon: 'star-outline', iconOn: 'star' },
  { key: 'drip', label: 'Drip', href: '/drip', icon: 'shirt-outline', iconOn: 'shirt' },
  { key: 'activity', label: 'Activity', href: '/activity', icon: 'notifications-outline', iconOn: 'notifications' },
  { key: 'receipts', label: 'Receipts', href: '/receipts', icon: 'receipt-outline', iconOn: 'receipt' },
  { key: 'profile', label: 'Profile', href: '/profile', icon: 'person-outline', iconOn: 'person' },
  { key: 'booster', label: 'Booster program', href: '/booster', icon: 'business-outline', iconOn: 'business', accessibilityLabel: 'Open Booster HQ', hint: 'Program donations are web checkout only.' },
];

const ROLE_NAV: { role: UserRole; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { role: 'athlete', label: 'Athlete HQ', icon: 'trophy-outline' },
  { role: 'parent', label: 'Parent HQ', icon: 'people-outline' },
  { role: 'booster', label: 'Booster', icon: 'business-outline' },
  { role: 'admin', label: 'Admin', icon: 'settings-outline' },
];

function pathMatches(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/' || pathname === '' || pathname === '/index';
  // Keep Local selected on hub + game detail only — not on Schools (`/local/directory`).
  if (href === '/local') {
    return pathname === '/local' || pathname.startsWith('/local/game');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** A real web description, with a touch/keyboard/hover disclosure when navigation is icon-only. */
function BoosterNote({ id, compact = false }: { id: string; compact?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  return <>
    {compact ? <Pressable accessibilityRole="button" accessibilityLabel="Booster checkout information"
      accessibilityState={{ expanded }} aria-describedby={id}
      onPress={() => setExpanded(value => !value)} onHoverIn={() => setExpanded(true)} onBlur={() => setExpanded(false)}
      style={styles.infoButton}>
      <Ionicons name="information-circle-outline" size={18} color={colors.textMuted} accessible={false} />
    </Pressable> : null}
    <Text nativeID={id} style={[styles.navHint, compact && styles.compactNote, compact && !expanded && styles.hiddenNote]}>Program donations are web checkout only.</Text>
  </>;
}

/**
 * @purpose Left rail links for Expo web desktop / tablet (WEB-DESKTOP-01), including Schools (`/local/directory`) and account settings.
 * @param compact When true (tablet), show icons only.
 */
export function DesktopLeftRail({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const mode = useWebDesktopMode();
  const iconsOnly = compact ?? mode !== 'desktop';
  const { roles, isAdmin } = useAuth();
  const { live } = useAppRuntime();
  const boosterDescriptionId = `booster-checkout-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const fanItems = FAN_NAV.filter((item) => {
    // The existing role slot already opens this destination; never show it twice in navigation.
    if (item.key === 'booster' && roles.includes('booster')) return false;
    if (item.key === 'drip' && live.tabs.drip === false) return false;
    if (item.key === 'activity' && live.tabs.activity === false) return false;
    if (item.key === 'spotlight' && live.tabs.spotlight === false) return false;
    if (item.key === 'home' && live.tabs.home === false) return false;
    if (item.key === 'profile' && live.tabs.profile === false) return false;
    // Schools rides the Local surface flag — same pause as /local and /local/directory.
    if ((item.key === 'local' || item.key === 'schools') && live.tabs.local === false) return false;
    return true;
  });

  const roleItems = ROLE_NAV.filter((row) => {
    if (row.role === 'admin') return isAdmin;
    return roles.includes(row.role);
  });

  return (
    <View
      style={[styles.root, iconsOnly && styles.rootCompact]}
      accessibilityRole="navigation"
      accessibilityLabel="Main"
    >
      <Pressable
        onPress={() => router.push('/')}
        accessibilityRole="link"
        accessibilityLabel="Tapua'i Home"
        style={[styles.brand, iconsOnly && styles.brandCompact]}
      >
        <BrandMark dark size={iconsOnly ? 28 : 30} showWordmark={!iconsOnly} />
        {!iconsOnly ? <Text style={styles.brandCaption}>Athletes worth cheering for.</Text> : null}
      </Pressable>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {fanItems.map((item) => {
          const on = pathMatches(pathname, String(item.href));
          return (
            <Fragment key={item.key}>
              <Pressable
                onPress={() => router.push(item.href)}
                accessibilityRole="link"
                accessibilityState={{ selected: on }}
                aria-current={on ? 'page' : undefined}
                accessibilityLabel={item.accessibilityLabel ?? item.label}
                accessibilityHint={item.hint}
                aria-describedby={item.hint ? boosterDescriptionId : undefined}
                style={[styles.item, on && styles.itemOn, iconsOnly && styles.itemCompact]}
              >
                <Ionicons name={on ? item.iconOn : item.icon} size={22} color={on ? colors.primary : colors.text} />
                {!iconsOnly ? <View style={styles.itemCopy}>
                  <Text style={[styles.label, on && styles.labelOn]}>{item.label}</Text>
                  {item.hint ? <BoosterNote id={boosterDescriptionId} /> : null}
                </View> : null}
              </Pressable>
              {iconsOnly && item.hint ? <BoosterNote id={boosterDescriptionId} compact /> : null}
            </Fragment>
          );
        })}

        {roleItems.length > 0 ? (
          <View style={styles.section}>
            {!iconsOnly ? <Text style={styles.sectionTitle}>Roles</Text> : null}
            {roleItems.map((row) => (
              <Fragment key={row.role}>
                <Pressable
                  onPress={() => router.push(ROLE_HOME[row.role] as Href)}
                  accessibilityRole="link"
                  accessibilityLabel={row.label}
                  aria-current={pathMatches(pathname, String(ROLE_HOME[row.role])) ? 'page' : undefined}
                  accessibilityHint={row.role === 'booster' ? 'Program donations are web checkout only.' : undefined}
                  aria-describedby={row.role === 'booster' ? boosterDescriptionId : undefined}
                  style={[styles.item, iconsOnly && styles.itemCompact]}
                >
                  <Ionicons name={row.icon} size={22} color={colors.text} />
                  {!iconsOnly ? <View style={styles.itemCopy}>
                    <Text style={styles.label}>{row.label}</Text>
                    {row.role === 'booster' ? <BoosterNote id={boosterDescriptionId} /> : null}
                  </View> : null}
                </Pressable>
                {iconsOnly && row.role === 'booster' ? <BoosterNote id={boosterDescriptionId} compact /> : null}
              </Fragment>
            ))}
          </View>
        ) : null}

        {live.tabs.profile !== false ? <DesktopAccountSettings compact={iconsOnly} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: 240,
    flexShrink: 0,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.border,
    backgroundColor: colors.surface,
  },
  rootCompact: {
    width: 72,
  },
  brand: {
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.sm,
    minHeight: 52,
    justifyContent: 'center',
    backgroundColor: colors.videoSurface,
    gap: 8,
  },
  brandCompact: { minHeight: 44,
    alignItems: 'center',
    paddingHorizontal: 0,
  },
  brandCaption: { ...TYPE.caption, color: colors.onVideoMuted, fontFamily: FONT.regular },
  scroll: {
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    gap: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: 10,
    paddingHorizontal: space.sm,
    borderRadius: 10,
    minHeight: 44,
  },
  itemCompact: { minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  itemOn: { minHeight: 44,
    backgroundColor: colors.accentSoft,
  },
  itemCopy: { flex: 1, minWidth: 0, gap: 3 },
  infoButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  compactNote: { paddingHorizontal: 4, paddingBottom: 8 },
  hiddenNote: { display: 'none' },
  navHint: { fontFamily: FONT.regular, ...TYPE.caption, color: colors.textMuted },
  label: {
    flex: 1,
    fontFamily: FONT.semibold,
    ...TYPE.body,
    color: colors.text,
  },
  labelOn: {
    color: colors.primary,
  },
  section: {
    marginTop: space.md,
    gap: 2,
  },
  sectionTitle: {
    fontFamily: FONT.bold,
    ...TYPE.caption,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.textMuted,
    paddingHorizontal: space.sm,
    marginBottom: 4,
  },
});
