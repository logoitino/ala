/** Any-account Crew counts open the existing searchable popup; following never grants private profile access. */
import { useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { ProfileCrewSheet } from '@/components/Profile/ProfileCrewSheet';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { useAuth } from '@/context/AuthContext';
import { useProfileFollow } from '@/hooks/useProfileFollow';
import { formatCompactCount } from '@/lib/hype';
import { userProfileHref } from '@/lib/navigation';
import type { CrewDirection } from '@/lib/crewDirectory';
import { colors } from '@/constants/theme';
import { TYPE, figtree } from '@/theme/fonts';
/**
 * @purpose Actual account Followers/Following counts plus explicit Follow/Unfollow, reused on own and public profiles.
 * @sideEffects `useProfileFollow` reads/toggles; list opens ProfileCrewSheet. Counts respect `profile.showCrew` (parent); Follow action respects `buttons.crew`.
 */
export function ProfileAccountCrewControls({ profileId, name }: {
    profileId: string;
    name: string;
}) {
    const { user, profile, isGuest, isSessionCurrent } = useAuth(), router = useRouter();
    const { live } = useAppRuntime();
    const graph = useProfileFollow(profileId);
    const scopeRef = useRef({ profileId, userId: user?.id, guard: isSessionCurrent });
    if (scopeRef.current.profileId !== profileId || scopeRef.current.userId !== user?.id || scopeRef.current.guard !== isSessionCurrent)
        scopeRef.current = { profileId, userId: user?.id, guard: isSessionCurrent };
    const scope = scopeRef.current;
    const [open, setOpen] = useState<{
        scope: typeof scope;
        direction: CrewDirection;
    } | null>(null);
    const admitted = Boolean(user?.id && !isGuest && !user.is_anonymous && (isSessionCurrent?.() ?? true));
    const current = () => scopeRef.current === scope && admitted && (isSessionCurrent?.() ?? true);
    const count = (value: number | null, capped: boolean) => value === null ? '—' : capped ? '5K+' : formatCompactCount(value);
    // Counts/lists stay on profile.showCrew (parent); Follow/Unfollow still honor the Join Crew action switch.
    const showFollowAction = live.buttons.crew && profile?.id !== profileId && admitted && graph.following !== null;
    return <>
  <Pressable accessibilityRole="button" accessibilityLabel={`View ${name}’s followers`} accessibilityHint="Opens searchable Followers and Following" style={styles.count} onPress={() => { if (current())
        setOpen({ scope, direction: 'followers' }); }}><Text style={styles.value}>{count(graph.followersCount, graph.followersCapped)}</Text><Text style={styles.label}>Crew</Text></Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={`View ${name}’s following`} accessibilityHint="Opens searchable Following" style={styles.count} onPress={() => { if (current())
        setOpen({ scope, direction: 'following' }); }}><Text style={styles.value}>{count(graph.followingCount, graph.followingCapped)}</Text><Text style={styles.label}>Following</Text></Pressable>
  {graph.error ? <Pressable accessibilityRole="button" accessibilityLabel="Retry Crew" onPress={() => void graph.refresh()} style={styles.action}><Text style={styles.label}>Retry Crew</Text></Pressable>
            : showFollowAction ? <Pressable accessibilityRole="button" accessibilityLabel={`${graph.following ? 'Unfollow' : 'Follow'} ${name}`} disabled={graph.loading || graph.busy} accessibilityState={{ disabled: graph.loading || graph.busy, busy: graph.busy, selected: graph.following === true }} onPress={() => void graph.toggle()} style={styles.action}><Text style={styles.label}>{graph.busy ? 'Saving…' : graph.following ? 'Following' : 'Follow'}</Text></Pressable> : null}
  <ProfileCrewSheet visible={Boolean(current() && open?.scope === scope)} subject={{ profileId }} name={name} initialDirection={open?.direction ?? 'followers'} onClose={() => { if (scopeRef.current === scope)
        setOpen(null); }} onOpenProfile={id => { if (current())
        router.push({ pathname: '/user/[id]', params: { id, kind: 'profile' } }); }} onOpenAthlete={id => { if (current())
        router.push(userProfileHref(id)); }}/>
 </>;
}
const styles = StyleSheet.create({ count: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }, value: { ...TYPE.body, ...figtree('700'), color: colors.text }, label: { ...TYPE.caption, ...figtree('600'), color: colors.textMuted }, action: { minWidth: 44, minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 12, backgroundColor: colors.surface } });
