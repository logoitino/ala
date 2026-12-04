/** Crew/Squad presentation uses the same verified account graph; failed updates retain known counts and no connection grants access. */
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { ProfileCrewSheet } from '@/components/Profile/ProfileCrewSheet';
import { useAuth } from '@/context/AuthContext';
import { useProfileFollow } from '@/hooks/useProfileFollow';
import { formatCompactCount } from '@/lib/hype';
import { userProfileHref } from '@/lib/navigation';
import type { CrewDirection } from '@/lib/crewDirectory';
import { colors } from '@/constants/theme';
import { FOCAL } from '@/theme/motion';
import { TYPE, figtree } from '@/theme/fonts';

/** Incoming connections are Crew; outgoing connections are Squad. Riding stays the separate Flex reaction. */
export function ProfileAccountCrewControls({ profileId, name }: { profileId: string; name: string }) {
  const { user, profile, isGuest, isSessionCurrent } = useAuth(), router = useRouter();
  const graph = useProfileFollow(profileId);
  const scopeRef = useRef({ profileId, userId: user?.id, guard: isSessionCurrent });
  if (scopeRef.current.profileId !== profileId || scopeRef.current.userId !== user?.id || scopeRef.current.guard !== isSessionCurrent)
    scopeRef.current = { profileId, userId: user?.id, guard: isSessionCurrent };
  const scope = scopeRef.current;
  const [open, setOpen] = useState<{ scope: typeof scope; direction: CrewDirection } | null>(null);
  const admitted = Boolean(user?.id && !isGuest && !user.is_anonymous && (isSessionCurrent?.() ?? true));
  const current = () => scopeRef.current === scope && admitted && (isSessionCurrent?.() ?? true);
  const count = (value: number | null, capped: boolean) => value === null ? '—' : capped ? '5K+' : formatCompactCount(value);
  return <>
    <View testID="profile-account-connections" style={styles.group}>
      <View style={styles.metrics}>
        <Pressable accessibilityRole="button" accessibilityLabel={`View ${name}’s Crew`} accessibilityHint="Opens searchable Crew members"
          style={[styles.count, styles.crew]} onPress={() => { if (current()) setOpen({ scope, direction: 'followers' }); }}>
          <Text style={[styles.value, styles.crewInk]}>{count(graph.followersCount, graph.followersCapped)}</Text>
          <Text style={[styles.label, styles.crewInk]}>Crew</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`View ${name}’s Squad`} accessibilityHint="Opens the accounts this profile follows"
          style={[styles.count, styles.squad]} onPress={() => { if (current()) setOpen({ scope, direction: 'following' }); }}>
          <Text style={styles.value}>{count(graph.followingCount, graph.followingCapped)}</Text>
          <Text style={styles.label}>Squad</Text>
        </Pressable>
      </View>
      {graph.error ? <View style={styles.recovery} accessibilityLiveRegion="polite">
        <Text style={styles.recoveryText}>Couldn’t load or update connections.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Retry Crew" onPress={() => void graph.refresh()} style={styles.retry}>
          <Ionicons name="refresh" size={16} color={FOCAL.jadeInk} /><Text style={styles.actionText}>Retry</Text>
        </Pressable>
      </View> : profile?.id !== profileId && admitted && graph.following !== null ? (
        <Pressable accessibilityRole="button" accessibilityLabel={graph.busy ? 'Saving…' : graph.following ? `In Crew · Leave ${name}’s Crew` : `Join Crew · ${name}`}
          accessibilityHint={graph.following ? 'Stops following this account' : 'Follows this account'}
          disabled={graph.loading || graph.busy} accessibilityState={{ disabled: graph.loading || graph.busy, busy: graph.busy, selected: graph.following }}
          onPress={() => void graph.toggle()} style={[styles.action, graph.following && styles.actionOn]}>
          <Ionicons name={graph.following ? 'checkmark' : 'add'} size={18} color={graph.following ? FOCAL.jadeInk : colors.onAccent} />
          <Text style={[styles.actionText, !graph.following && styles.onAccent]}>{graph.busy ? 'Saving…' : graph.following ? 'In Crew' : 'Join Crew'}</Text>
        </Pressable>
      ) : null}
    </View>
    <ProfileCrewSheet visible={Boolean(current() && open?.scope === scope)} subject={{ profileId }} name={name} initialDirection={open?.direction ?? 'followers'}
      onClose={() => { if (scopeRef.current === scope) setOpen(null); }}
      onOpenProfile={id => { if (current()) router.push({ pathname: '/user/[id]', params: { id, kind: 'profile' } }); }}
      onOpenAthlete={id => { if (current()) router.push(userProfileHref(id)); }} />
  </>;
}
const styles = StyleSheet.create({
  group: { width: '100%', maxWidth: 360, minWidth: 0, gap: 6 },
  metrics: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
  count: { flex: 1, minWidth: 44, minHeight: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 14, borderWidth: 1, borderColor: colors.border, gap: 2 },
  crew: { backgroundColor: FOCAL.mistJade, borderColor: 'rgba(11,110,79,0.16)' },
  squad: { backgroundColor: FOCAL.mistSlate },
  value: { ...TYPE.body, ...figtree('800'), color: colors.text },
  label: { ...TYPE.caption, ...figtree('700'), color: colors.textMuted, textAlign: 'center' },
  crewInk: { color: FOCAL.jadeInk },
  recovery: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, paddingLeft: 4 },
  recoveryText: { ...TYPE.caption, ...figtree('500'), color: colors.textMuted, flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  retry: { minWidth: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  action: { minHeight: 44, maxWidth: '100%', alignSelf: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: FOCAL.jadeInk },
  actionOn: { backgroundColor: FOCAL.mistJade },
  actionText: { ...TYPE.caption, ...figtree('800'), color: FOCAL.jadeInk, flexShrink: 1 },
  onAccent: { color: colors.onAccent },
});
