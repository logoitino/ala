/** UX-13 readable shared type preserves every action and required notice.
 * Friend requests waiting for you, on Activity (PRIV-01). Accept or decline; the sender is never told about a decline.
 * A scoped private frame prevents stale callbacks/results; failed reads show safe Retry rather than hiding requests.
 * UX-22 lets the full sender name wrap above the response controls so near-matching names stay distinguishable.
 * @sideEffects `list_my_friends`, `respond_friend` through `lib/privacy`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { useAuth } from '@/context/AuthContext';
import { assertCurrent, createOfflineActorClient, type OfflineActor } from '@/lib/offlineActor';
import { colors, radii } from '@/constants/theme';
import { fetchMyFriends, respondFriend, type FriendRow } from '@/lib/privacy';
import { TYPE, figtree } from '@/theme/fonts';

/** @purpose Incoming friend requests with Accept / Decline, only for a current real account. */
export function FriendRequestsCard() {
  const { user, isGuest, isSessionCurrent } = useAuth();
  const mounted = useRef(true), active = useRef<OfflineActor | null>(null), epoch = useRef(0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const eligible = Boolean(user?.id && !user.is_anonymous && !isGuest && isSessionCurrent);
  const frame = useMemo(() => {
    const actor: OfflineActor = { userId: user?.id ?? '', isCurrent: () => mounted.current && active.current === actor && eligible && Boolean(isSessionCurrent?.()) };
    return { actor, key: ++epoch.current };
  }, [user?.id, eligible, isSessionCurrent]);
  active.current = frame.actor;
  if (!frame.actor.isCurrent()) return null;
  // Guard identity carries Auth's session epoch, including a return to the same UID.
  return <AccountFriendRequests key={frame.key} actor={frame.actor} />;
}

function AccountFriendRequests({ actor }: { actor: OfflineActor }) {
  const [rows, setRows] = useState<FriendRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true), operation = useRef<symbol | null>(null), recoveryRequired = useRef(true), currentRows = useRef(rows);
  currentRows.current = rows;
  const scopedActor = useMemo<OfflineActor>(() => ({ userId: actor.userId, isCurrent: () => mounted.current && actor.isCurrent() }), [actor]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const load = useCallback(async () => {
    if (!scopedActor.isCurrent() || operation.current) return;
    const token = Symbol('friend-read'); operation.current = token; recoveryRequired.current = true;
    setLoading(true); setError(null); setMessage(null);
    try {
      const client = await createOfflineActorClient(scopedActor);
      assertCurrent(scopedActor);
      const next = await fetchMyFriends(client);
      assertCurrent(scopedActor);
      const incoming = next.filter((row) => row.status === 'incoming');
      currentRows.current = incoming; setRows(incoming); recoveryRequired.current = false;
    } catch {
      if (scopedActor.isCurrent()) setError('Could not load friend requests. Retry to refresh them.');
    } finally {
      if (scopedActor.isCurrent() && operation.current === token) { operation.current = null; setLoading(false); }
    }
  }, [scopedActor]);
  useEffect(() => { void load(); }, [load]);

  const respond = async (row: FriendRow, accept: boolean) => {
    if (!scopedActor.isCurrent() || operation.current || recoveryRequired.current || error || loading || !currentRows.current.some((item) => item.requestId === row.requestId)) return;
    const token = Symbol('friend-response'); operation.current = token;
    setBusy(row.requestId); setMessage(null);
    try {
      const client = await createOfflineActorClient(scopedActor);
      assertCurrent(scopedActor);
      await respondFriend(row.requestId, accept, client);
      assertCurrent(scopedActor);
      const remaining = currentRows.current.filter((item) => item.requestId !== row.requestId);
      currentRows.current = remaining; setRows(remaining);
      if (accept) setMessage(`You and ${row.name} are friends.`);
    } catch {
      // A failed response may already have committed; refresh server state before a manual retry.
      if (scopedActor.isCurrent()) { recoveryRequired.current = true; setError('Could not update this request. Retry to refresh its status.'); }
    } finally {
      if (scopedActor.isCurrent() && operation.current === token) { operation.current = null; setBusy(null); }
    }
  };

  if (!scopedActor.isCurrent() || (rows.length === 0 && !message && !error && !loading)) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>Friend requests</Text>
      {loading ? <Text style={styles.message} accessibilityRole="status">Loading friend requests…</Text> : null}
      {rows.map((row) => (
        <View key={row.requestId} style={styles.row}>
          <Text style={styles.name}>{row.name}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Accept ${row.name}`} disabled={busy != null || loading || error != null} haptic="selection"
            onPress={() => void respond(row, true)} style={[styles.button, styles.buttonOn]}>
            <Text style={[styles.label, styles.labelOn]}>Accept</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Decline ${row.name}`} disabled={busy != null || loading || error != null} haptic="selection"
            onPress={() => void respond(row, false)} style={styles.button}>
            <Text style={styles.label}>Decline</Text>
          </Pressable>
        </View>
      ))}
      {message ? <Text style={styles.message} accessibilityRole="alert">{message}</Text> : null}
      {error ? <>
        <Text style={styles.message} accessibilityRole="alert">{error}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Retry friend requests" disabled={loading || busy != null} onPress={() => void load()} style={styles.button}>
          <Text style={styles.label}>Retry</Text>
        </Pressable>
      </> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, marginTop: 8, padding: 12, borderRadius: radii.lg, backgroundColor: colors.surface },
  kicker: { ...TYPE.caption, ...figtree('800'), letterSpacing: 1.2, color: colors.textMuted, textTransform: 'uppercase' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  name: { flexBasis: '100%', minWidth: 0, ...TYPE.body, ...figtree('700'), color: colors.text },
  button: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  buttonOn: { minHeight: 44, backgroundColor: colors.text, borderColor: colors.text },
  label: { ...TYPE.body, ...figtree('700'), color: colors.text },
  labelOn: { color: colors.onAccent },
  message: { ...figtree('400'), ...TYPE.body, color: colors.text },
});
