/** UX-36 names incoming members Crew and outgoing accounts Squad without changing graph/search/paging/privacy directions.
 * Any-account Crew profile navigation and searchable lists use server-filtered identities and account/subject/tab-scoped reads, never raw graph joins. */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { MenuBackdrop } from '@/components/UI/MenuChrome';
import { ProfileAvatarPicker } from '@/components/Profile/ProfileAvatarPicker';
import { colors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { fetchCrewDirectory, CREW_PAGE_SIZE, type CrewDirection, type CrewMember, type CrewSubject } from '@/lib/crewDirectory';
import { createOfflineActorClient } from '@/lib/offlineActor';
import { offlineQueue } from '@/services/OfflineQueue';
import { TYPE, figtree } from '@/theme/fonts';
import { FOCAL } from '@/theme/motion';

type Props = { visible: boolean; subject: CrewSubject; name: string; initialDirection: CrewDirection; community?: boolean; onClose: () => void; onOpenAthlete?: (id: string) => void; onOpenProfile?: (id: string) => void };

/** @purpose Responsive Crew/Squad browser. Reads only while open; searches are ephemeral and each tab retains its own query. */
export function ProfileCrewSheet({ visible, subject, name, initialDirection, community = false, onClose, onOpenAthlete, onOpenProfile }: Props) {
  const { user, isGuest, isSessionCurrent } = useAuth();
  const window = useWindowDimensions(), insets = useSafeAreaInsets();
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const context = useRef({ userId: user?.id, guard: isSessionCurrent, profile: subject.profileId, athlete: subject.athleteId, visible });
  if (context.current.userId !== user?.id || context.current.guard !== isSessionCurrent || context.current.profile !== subject.profileId
    || context.current.athlete !== subject.athleteId || context.current.visible !== visible) {
    context.current = { userId: user?.id, guard: isSessionCurrent, profile: subject.profileId, athlete: subject.athleteId, visible };
  }
  const contextScope = context.current;
  const [controls, setControls] = useState({ scope: contextScope, direction: initialDirection, queries: { followers: '', following: '' } });
  const active = controls.scope === contextScope ? controls : { scope: contextScope, direction: initialDirection, queries: { followers: '', following: '' } };
  const query = active.queries[active.direction];
  const requestScope = useRef({ context: contextScope, direction: active.direction, query });
  if (requestScope.current.context !== contextScope || requestScope.current.direction !== active.direction || requestScope.current.query !== query) {
    requestScope.current = { context: contextScope, direction: active.direction, query };
  }
  const scope = requestScope.current;
  type ViewState = { scope: typeof scope; rows: CrewMember[]; status: 'loading' | 'ready' | 'private' | 'unavailable'; busy: boolean; error: string | null; offset: number; failedOffset: number | null; hasMore: boolean };
  const empty: ViewState = { scope, rows: [], status: 'loading', busy: true, error: null, offset: 0, failedOffset: null, hasMore: false };
  const [result, setResult] = useState<ViewState>(empty);
  const admitted = Boolean(visible && user?.id && !user.is_anonymous && !isGuest && (isSessionCurrent?.() ?? true));
  const shown = admitted && result.scope === scope ? result : empty;
  const latest = useRef(shown); latest.current = shown;
  const inFlight = useRef<{ scope: typeof scope; id: number } | null>(null), serial = useRef(0);
  const current = () => mounted.current && requestScope.current === scope && admitted && (isSessionCurrent?.() ?? true);

  const read = async (offset = 0, append = false) => {
    if (!current() || inFlight.current?.scope === scope || !user?.id) return;
    const id = ++serial.current, previous = latest.current;
    inFlight.current = { scope, id };
    const actor = offlineQueue.captureActor(user.id);
    const valid = () => {
      if (!current() || serial.current !== id) return false;
      if (!actor?.isCurrent()) throw new Error('Account changed');
      return true;
    };
    setResult({ ...(append ? previous : empty), scope, busy: true, error: null, failedOffset: null });
    try {
      if (!actor) throw new Error('Account changed');
      const client = await createOfflineActorClient(actor);
      if (!valid()) return;
      const page = await fetchCrewDirectory(subject, scope.direction, scope.query, offset, client);
      if (!valid()) return;
      const rows = append && page.status === 'ready' ? [...previous.rows, ...page.rows] : page.rows;
      const unique = Array.from(new Map(rows.map(row => [`${row.profileId ?? ''}/${row.playerId ?? ''}`, row])).values());
      setResult({ scope, rows: unique, status: page.status, offset, failedOffset: null, hasMore: page.hasMore, busy: false, error: null });
    } catch (caught) {
      if (!current() || serial.current !== id) return;
      const unavailable = typeof caught === 'object' && caught !== null && 'code' in caught && caught.code === 'crew.directory_unavailable';
      setResult({ ...(append ? previous : empty), scope, status: 'unavailable', busy: false, error: unavailable
        ? 'Crew lists are not available yet. Try again later.' : 'Could not load Crew. Check your connection and retry.', failedOffset: offset });
    } finally { if (inFlight.current?.id === id) inFlight.current = null; }
  };
  useEffect(() => {
    if (!admitted) return;
    // Debounce typing; render-scoped masking removes old matches immediately rather than after this timer.
    const timer = setTimeout(() => { void read(); }, query ? 180 : 0);
    return () => clearTimeout(timer);
  }, [scope, admitted]);

  if (!admitted) return null;
  const cap = Math.max(0, Math.min(680, window.height - insets.top - insets.bottom - 24));
  const panelHeight = Math.min(cap, 280 * Math.max(1, window.fontScale || 1) + Math.min(shown.rows.length, 7) * 58 + (shown.hasMore ? 44 : 0));
  const listLabel = scope.direction === 'followers' ? 'Crew' : 'Squad';
  const message = shown.status === 'private' ? 'This Crew list is private' : shown.status === 'unavailable' ? 'Crew is unavailable'
    : query.trim() ? 'No matching accounts' : community && scope.direction === 'followers' ? 'Crew member lists are available on athlete profiles'
      : `No shared accounts in this ${listLabel} list yet`;
  const changeQuery = (value: string) => { if (current()) setControls({ ...active, queries: { ...active.queries, [active.direction]: value } }); };
  return <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.overlay, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss Crew" style={[StyleSheet.absoluteFill, styles.dim]} onPress={onClose} />
      <View testID="profile-crew-panel" accessibilityViewIsModal style={[styles.panel, { height: panelHeight, maxHeight: cap, maxWidth: Platform.OS === 'web' && window.width >= 820 ? 640 : 440 }]}>
        <MenuBackdrop accent="jade" />
        <View style={styles.header}>
          <View style={styles.heading}><Text accessibilityRole="header" numberOfLines={2} style={styles.title}>{name}’s Crew</Text><Text style={styles.hint}>Only accounts shared with you appear.</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close Crew" style={styles.close} onPress={onClose}><Ionicons name="close" size={20} color={colors.text} /></Pressable>
        </View>
        <View accessibilityRole="tablist" accessibilityLabel="Crew lists" style={styles.tabs}>
          {(['followers', 'following'] as const).map(direction => <Pressable key={direction} accessibilityRole="tab"
            accessibilityLabel={direction === 'followers' ? 'Crew' : 'Squad'} accessibilityState={{ selected: direction === active.direction }}
            onPress={() => { if (current()) setControls({ ...active, direction }); }} style={[styles.tab, direction === active.direction && styles.tabOn]}>
            <Text style={[styles.tabLabel, direction === active.direction && styles.tabLabelOn]}>{direction === 'followers' ? 'Crew' : 'Squad'}</Text>
          </Pressable>)}
        </View>
        <View style={styles.search}>
          <Ionicons name="search" size={17} color={colors.textMuted} />
          <TextInput accessibilityLabel={`Search ${listLabel}`} placeholder={`Search ${listLabel}`} placeholderTextColor={colors.textMuted}
            value={query} onChangeText={changeQuery} autoCapitalize="none" autoCorrect={false} maxLength={64} returnKeyType="search" style={styles.input} />
          {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear Crew search" style={styles.close} onPress={() => changeQuery('')}><Ionicons name="close-circle" size={18} color={colors.textMuted} /></Pressable> : null}
        </View>
        {shown.error ? <View style={styles.recovery} accessibilityLiveRegion="polite"><Text style={styles.hint}>{shown.error}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Retry Crew list" style={styles.retry} onPress={() => void read(shown.failedOffset ?? 0, shown.rows.length > 0)}><Text style={styles.tabLabelOn}>Retry</Text></Pressable></View> : null}
        {shown.status === 'loading' ? <View style={styles.empty}><ActivityIndicator color={FOCAL.jadeInk} accessibilityLabel="Loading Crew" /><Text style={styles.hint}>Loading Crew…</Text></View>
          : <FlatList style={styles.list} data={shown.rows} keyExtractor={row => `${row.profileId ?? ''}/${row.playerId ?? ''}`}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={12}
            renderItem={({ item }) => <View style={styles.member}>
              <ProfileAvatarPicker uri={item.avatarUrl} previewName={item.name} size={44}><Text style={styles.initials}>{item.name.trim().slice(0, 2).toUpperCase()}</Text></ProfileAvatarPicker>
              {((item.profileId && onOpenProfile) || (item.playerId && onOpenAthlete)) ? <Pressable accessibilityRole="button" accessibilityLabel={`View ${item.name}’s profile`} style={styles.identity}
                onPress={() => { if (current()) { onClose(); if (item.profileId && onOpenProfile) onOpenProfile(item.profileId); else if (item.playerId && onOpenAthlete) onOpenAthlete(item.playerId); } }}><Text style={styles.memberName}>{item.name}</Text>{item.username ? <Text style={styles.hint}>@{item.username}</Text> : null}</Pressable>
                : <View style={styles.identity}><Text style={styles.memberName}>{item.name}</Text>{item.username ? <Text style={styles.hint}>@{item.username}</Text> : null}</View>}
            </View>}
            ListEmptyComponent={!shown.error ? <View style={styles.empty}><Text style={styles.message}>{message}</Text>{community && scope.direction === 'followers' ? <Text style={styles.hint}>Connect with accounts to build your Squad.</Text> : null}</View> : undefined}
            ListFooterComponent={shown.hasMore ? <Pressable accessibilityRole="button" accessibilityLabel="Load more Crew members" disabled={shown.busy} accessibilityState={{ disabled: shown.busy, busy: shown.busy }}
              onPress={() => void read(shown.offset + CREW_PAGE_SIZE, true)} style={styles.more}><Text style={styles.tabLabelOn}>{shown.busy ? 'Loading…' : 'Load more'}</Text></Pressable> : undefined} />}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, paddingHorizontal: 12, justifyContent: Platform.OS === 'web' ? 'center' : 'flex-end', alignItems: 'center' },
  dim: { backgroundColor: 'rgba(13, 31, 26, 0.58)' },
  panel: { width: '100%', borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  heading: { flex: 1, minWidth: 0, gap: 3 },
  title: { ...TYPE.section, ...figtree('800'), color: colors.text },
  hint: { ...TYPE.caption, ...figtree('500'), color: colors.textMuted, flexShrink: 1 },
  close: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: FOCAL.mistSlate, padding: 3, borderRadius: 12, marginBottom: 10, gap: 4 },
  tab: { flex: 1, minHeight: 44, paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  tabOn: { backgroundColor: FOCAL.mistJade },
  tabLabel: { ...TYPE.button, ...figtree('700'), color: colors.textMuted, textAlign: 'center' },
  tabLabelOn: { ...TYPE.button, ...figtree('700'), color: FOCAL.jadeInk, textAlign: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 2, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.background, marginBottom: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 10, ...TYPE.body, ...figtree('500'), color: colors.text },
  list: { flex: 1, minHeight: 0 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  identity: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', gap: 2 },
  memberName: { ...TYPE.body, ...figtree('700'), color: colors.text },
  initials: { ...TYPE.caption, ...figtree('700'), color: FOCAL.jadeInk },
  empty: { paddingHorizontal: 8, paddingVertical: 24, gap: 8, alignItems: 'center' },
  message: { ...TYPE.body, ...figtree('600'), color: colors.text, textAlign: 'center' },
  recovery: { paddingVertical: 8, gap: 4 },
  retry: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', alignSelf: 'flex-start' },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
});
