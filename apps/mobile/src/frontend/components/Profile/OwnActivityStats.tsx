/** UX-43 own-profile Stats for accounts without athlete credentials: real loaded post totals only, unknown stays a dash. */
import { StyleSheet, Text, View } from 'react-native';
import type { HighlightClip } from '@/data/highlights';
import type { FilmerStats } from '@/lib/filmers';
import { formatCompactCount } from '@/lib/hype';
import { colors, radii, SCOREBOARD_DIGITS } from '@/constants/theme';
import { TYPE, figtree } from '@/theme/fonts';
import { FOCAL } from '@/theme/motion';

/** Totals come from the owner's already-loaded posts; nothing is estimated or fetched here. */
export function OwnActivityStats({ clips, ownerProfileId, confirmed, filmer, auraPoints }: { clips: HighlightClip[]; ownerProfileId?: string; confirmed: boolean; filmer: FilmerStats | null; auraPoints?: number | null }) {
  // An unstarted, loading or failed gallery read is unknown, never zero.
  const known = Boolean(ownerProfileId && confirmed);
  const posted = known ? clips.filter(clip => clip.uploadedBy === ownerProfileId) : [];
  const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const counted = posted.filter(clip => finite(clip.viewCount));
  const views = posted.length && counted.length === posted.length ? counted.reduce((sum, clip) => sum + (clip.viewCount ?? 0), 0) : null;
  const hypeComplete = posted.every(clip => [clip.sekiCount, clip.auraCount, clip.flexCount].every(finite));
  const hype = hypeComplete ? posted.reduce((sum, clip) => sum + (clip.sekiCount ?? 0) + (clip.auraCount ?? 0) + (clip.flexCount ?? 0), 0) : null;
  const items: Array<[string, number | null]> = [
    [posted.length === 1 ? 'Highlight' : 'Highlights', known ? posted.length : null],
    ['Views', known ? views : null],
    ['Hype', known ? hype : null],
    ['Props', filmer && finite(filmer.props) ? filmer.props : null],
    ['Aura', finite(auraPoints) ? auraPoints as number : null],
  ];
  return <View style={styles.card} accessibilityLabel="Your stats">
    <Text accessibilityRole="header" style={styles.title}>Your stats</Text>
    <View style={styles.grid}>{items.map(([label, value]) => <View key={label} style={styles.stat}>
      <Text style={styles.value}>{value === null ? '—' : formatCompactCount(value)}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>)}</View>
    <Text style={styles.hint}>From your currently loaded Highlights, not lifetime totals. Athlete game stats appear once an athlete profile is claimed.</Text>
  </View>;
}
const styles = StyleSheet.create({
  card: { gap: 8, padding: 12, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { ...TYPE.section, ...figtree('800'), color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexGrow: 1, flexBasis: 88, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 8, borderRadius: radii.md, backgroundColor: FOCAL.mistSlate },
  value: { ...SCOREBOARD_DIGITS, ...TYPE.section, color: colors.text },
  label: { ...TYPE.caption, ...figtree('700'), color: colors.textMuted },
  hint: { ...TYPE.caption, ...figtree('400'), color: colors.textMuted },
});
