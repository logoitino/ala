/**
 * UX-37 adds a quiet fan-only mist wash inside the decorative field; runtime colors and role hierarchy stay unchanged.
 * Shared, wrapping page hierarchy keeps published Look-desk copy and colors authoritative.
 * UX-08: the viewer's sport (generic field for non-athletes) fades in behind the right side of every heading.
 * UX-10: compact fan headings use a sport mark and an ink-on-mist kicker; role headings keep their sizing.
 * UX-13 aligns existing readable type and wrapping without changing any action or notice.
 * UX-19: fan headings put the kicker badge on the title row and use a shorter underline, saving about a line of height;
 * role headings keep the stacked kicker so their admin-edited copy and layout stay as published.
 */
import { StyleSheet, Text, View } from 'react-native';
import { usePathname } from 'expo-router';

import { SportField } from '@/components/Effects/SportField';
import { SportIcon } from '@/components/UI/SportIcon';
import { colors } from '@/constants/theme';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { useViewerSport } from '@/hooks/useViewerSport';
import { FOCAL, TAB_ACCENTS } from '@/theme/motion';
import { MoreText } from '@/components/UI/MoreText';
import { DISPLAY_TEXT, TYPE, figtree } from '@/theme/fonts';

type ScreenHeadingProps = {
  kicker?: string;
  title: string;
  lede?: string;
  compact?: boolean;
  /** Override the gold kicker / underline (jade for most tabs; gold for awards). Defaults to Look-desk gold. */
  accent?: string;
};

/**
 * @purpose Shared light-tab hero: gold (or accent) kicker + title + gold underline so every fan tab shares one eye-catching scheme.
 * @param kicker Uppercase eyebrow (Friday Night, Island Drip…).
 * @param title Screen name.
 * @param lede Supporting sentence under the rule.
 * @param compact Tighter Profile / Drip / Local chrome.
 * @param accent Optional ink for kicker + underline (jade primary, gold awards).
 */
export function ScreenHeading({ kicker, title, lede, compact = false, accent }: ScreenHeadingProps) {
  const { live } = useAppRuntime();
  const mark = accent ?? live.theme.gold ?? FOCAL.goldInk;
  const sport = useViewerSport();
  const path = usePathname();
  const fan = !/^\/(operator|parent|athlete|booster|sponsor|admin)(\/|$)/.test(path ?? '');
  const mist = Object.values(TAB_ACCENTS).find(value => value.color === mark)?.mist ?? FOCAL.mistGold;
  const kickerBadge = kicker ? (
    <View style={[styles.kickerRow, fan && styles.fanKickerBadge, fan && styles.fanKickerInRow, fan && { backgroundColor: mist }]}>
      {fan ? <SportIcon sport={sport} color={mark} size={16} /> : <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.accentDot, { backgroundColor: mark }]} />}
      <Text style={[styles.kicker, compact && styles.kickerCompact, { color: mark }]}>{kicker}</Text>
    </View>
  ) : null;
  const titleText = (
    <Text accessibilityRole="header" style={[styles.title, compact && styles.titleCompact, fan && styles.fanTitle, fan && styles.fanTitleFlex, { color: live.theme.text }]}>{title}</Text>
  );
  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, fan && styles.fanWrap]}>
      {/* Field lines stay on the right and fade in, so the title always sits on clear ground. */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={styles.field}>
        {fan ? <View testID="screen-heading-wash" style={styles.wash}>
          <View style={[styles.washNear, { backgroundColor: mist }]} />
          <View style={styles.washFar} />
        </View> : null}
        <SportField sport={sport} fade="left" labels={false} opacity={0.11} />
      </View>
      {fan ? (
        <View style={styles.titleRow}>
          {titleText}
          {kickerBadge}
        </View>
      ) : (
        <>
          {kickerBadge}
          {titleText}
        </>
      )}
      {compact ? null : <View testID="screen-heading-underline" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.underline, fan && styles.fanUnderline, { backgroundColor: mark }]} />}
      {/* Fan ledes may collapse to two lines with More. Role homes (parent, booster, operator…) keep admin-edited
          ledes fully visible: they can mention consent or payouts, which must never sit behind More. */}
      {lede ? (fan
        ? <MoreText style={[styles.lede, compact && styles.ledeCompact, styles.fanLede]} lines={2}>{lede}</MoreText>
        : <Text style={[styles.lede, compact && styles.ledeCompact]}>{lede}</Text>) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fanWrap: { gap: 4, paddingTop: 2, paddingBottom: 2 },
  fanTitle: { ...DISPLAY_TEXT, ...TYPE.display, letterSpacing: -0.6 },
  fanLede: { ...figtree('400'), ...TYPE.body },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  fanTitleFlex: { flexShrink: 1 },
  fanUnderline: { width: 32 },
  // On the shared title row the badge centres on the title line instead of riding its top edge.
  fanKickerInRow: { alignSelf: 'center' },
  fanKickerBadge: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 10, maxWidth: '100%' },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  accentDot: { width: 5, height: 5, borderRadius: 3 },
  wash: { ...StyleSheet.absoluteFill, opacity: 0.35 },
  washNear: { position: 'absolute', width: 180, height: 180, borderRadius: 90, top: -68, right: -28 },
  washFar: { position: 'absolute', width: 110, height: 110, borderRadius: 55, bottom: -70, right: 104, backgroundColor: FOCAL.mistCyan },
  field: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    left: '38%',
    overflow: 'hidden',
    borderRadius: 12,
  },
  wrap: {
    gap: 6,
    paddingTop: 6,
    paddingBottom: 6,
  },
  wrapCompact: {
    gap: 4,
    paddingTop: 4,
  },
  kicker: {
    ...figtree('800'),
    ...TYPE.caption,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.gold,
    flexShrink: 1,
  },
  kickerCompact: { ...figtree('400'),
    ...TYPE.caption,
    letterSpacing: 0.5,
  },
  title: {
    ...DISPLAY_TEXT,
    ...TYPE.display,
    color: colors.text,
    letterSpacing: -0.6,
  },
  titleCompact: { ...figtree('400'),
    ...TYPE.title,

    letterSpacing: -0.3,
  },
  underline: {
    width: 48,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.electricGold,
    marginTop: 2,
  },
  lede: {
    ...TYPE.body,
    ...figtree('600'),
    color: colors.textMuted,
  },
  ledeCompact: { ...figtree('400'),
    ...TYPE.body,
  },
});
