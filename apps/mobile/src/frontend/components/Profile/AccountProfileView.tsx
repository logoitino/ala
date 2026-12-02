/** A Crew account destination uses only the exact public projection; no favorite athlete identity or hidden-photo fallback. */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { TabScreen } from '@/components/TabScreen';
import { ProfileAvatarPicker } from '@/components/Profile/ProfileAvatarPicker';
import { ProfileAccountCrewControls } from '@/components/Profile/ProfileAccountCrewControls';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { useAuth } from '@/context/AuthContext';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { fetchCrewProfile, type CrewProfile } from '@/lib/profileFollow';
import { createOfflineActorClient } from '@/lib/offlineActor';
import { userProfileHref } from '@/lib/navigation';
import { offlineQueue } from '@/services/OfflineQueue';
import { colors } from '@/constants/theme';
import { TYPE, figtree } from '@/theme/fonts';
/** @purpose Open a fan or claimed account from Crew; claimed athletes retain their existing full sports profile. */
export function AccountProfileView({ profileId }: {
    profileId: string;
}) {
    const router = useRouter(), { user, profile: me, isGuest, isSessionCurrent } = useAuth(), { live } = useAppRuntime();
    const scopeRef = useRef({ profileId, userId: user?.id, guard: isSessionCurrent });
    if (scopeRef.current.profileId !== profileId || scopeRef.current.userId !== user?.id || scopeRef.current.guard !== isSessionCurrent)
        scopeRef.current = { profileId, userId: user?.id, guard: isSessionCurrent };
    const scope = scopeRef.current, mounted = useRef(true);
    const [attempt, setAttempt] = useState(0), [result, setResult] = useState({ scope, profile: null as CrewProfile | null, error: false, loaded: false });
    const admitted = Boolean(user?.id && !isGuest && !user.is_anonymous && (isSessionCurrent?.() ?? true));
    // UX-43: your own exact hydrated account opens My Profile exclusively; no other-profile read runs or navigates.
    const own = admitted && Boolean(me?.id && me.id === profileId && me.user_id === user?.id);
    const ownRef = useRef(own); ownRef.current = own;
    // One redirect per exact admitted self presentation; a reused route for a new owner redirects again.
    const redirectedFor = useRef<object | null>(null);
    useEffect(() => {
        if (!own || redirectedFor.current === scope || !(isSessionCurrent?.() ?? true)) return;
        redirectedFor.current = scope;
        router.replace('/profile');
    }, [own, scope, router, isSessionCurrent]);
    const current = () => mounted.current && !ownRef.current && scopeRef.current === scope && admitted && (isSessionCurrent?.() ?? true);
    const shown = admitted && result.scope === scope ? result : { scope, profile: null, error: false, loaded: false };
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    useEffect(() => {
        let active = true;
        if (!admitted || !user?.id || own)
            return;
        const actor = offlineQueue.captureActor(user.id);
        setResult({ scope, profile: null, error: false, loaded: false });
        void (async () => {
            try {
                if (!actor)
                    throw new Error('Account changed');
                const client = await createOfflineActorClient(actor);
                if (!active || !current())
                    return;
                if (!actor.isCurrent())
                    throw new Error('Account changed');
                const profile = await fetchCrewProfile(profileId, client);
                if (!active || !current())
                    return;
                if (!actor.isCurrent())
                    throw new Error('Account changed');
                if (profile?.playerId) {
                    router.replace(userProfileHref(profile.playerId));
                    return;
                }
                setResult({ scope, profile, error: false, loaded: true });
            }
            catch {
                if (active && current())
                    setResult({ scope, profile: null, error: true, loaded: true });
            }
        })();
        return () => { active = false; };
    }, [scope, attempt, admitted, own]);
    return <TabScreen><ScrollView contentContainerStyle={styles.page}>
  <Pressable accessibilityRole="button" accessibilityLabel="Back from profile" onPress={() => router.back()} style={styles.back}><Text style={styles.label}>Back</Text></Pressable>
  {own ? <ActivityIndicator accessibilityLabel="Opening your profile" color={colors.text}/> : !admitted ? <Text style={styles.body}>Sign in to view this profile.</Text> : !shown.loaded ? <ActivityIndicator accessibilityLabel="Loading profile" color={colors.text}/>
            : shown.profile ? <View style={styles.card}>
    <Text style={styles.label}>Community profile</Text>
    <View style={styles.identity}><ProfileAvatarPicker uri={shown.profile.avatarUrl} previewName={shown.profile.name} size={80}><Text style={styles.initials}>{shown.profile.name.slice(0, 2).toUpperCase()}</Text></ProfileAvatarPicker>
     <View style={styles.names}><Text accessibilityRole="header" style={styles.title}>{shown.profile.name}</Text>{shown.profile.username ? <Text style={styles.body}>@{shown.profile.username}</Text> : null}</View></View>
    {shown.profile.bio ? <Text style={styles.body}>{shown.profile.bio}</Text> : null}
    {live.profile.showCrew ? <View style={styles.crew}><ProfileAccountCrewControls profileId={shown.profile.id} name={shown.profile.name}/></View> : null}
   </View> : <View style={styles.card}><Text style={styles.title}>{shown.error ? 'Could not load profile' : 'Profile unavailable'}</Text><Text style={styles.body}>{shown.error ? 'Check your connection and retry.' : 'This account is not shared with you right now.'}</Text>
    {shown.error ? <Pressable accessibilityRole="button" accessibilityLabel="Retry profile" onPress={() => { if (current())
                setAttempt(n => n + 1); }} style={styles.back}><Text style={styles.label}>Retry</Text></Pressable> : null}</View>}
 </ScrollView></TabScreen>;
}
const styles = StyleSheet.create({ page: { padding: 12, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' }, card: { padding: 12, gap: 12, borderRadius: 18, backgroundColor: colors.surface }, identity: { flexDirection: 'row', gap: 12, alignItems: 'center' }, names: { flex: 1, gap: 4 }, initials: { ...TYPE.section, ...figtree('700'), color: colors.text }, title: { ...TYPE.section, ...figtree('700'), color: colors.text }, body: { ...TYPE.body, ...figtree('400'), color: colors.textMuted }, label: { ...TYPE.caption, ...figtree('600'), color: colors.textMuted }, crew: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, back: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 12 } });
