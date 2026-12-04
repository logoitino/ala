/** UX-13 readable shared type preserves every action and required notice.
 * Crew alerts on Activity (DATA-01 F2). When an athlete a fan follows opens a Flash unlock, the server
 * queues a Crew alert for that fan; nothing used to read or clear that queue. This card shows the
 * signed-in fan's alerts and clears them, so the queue cannot grow without end. Push delivery is not
 * built; this is the in-app channel. Current account frames bind private requests and expose safe load/action Retry; confirmed empty inboxes stay hidden.
 * @sideEffects `crew_push_queue` SELECT on focus; `clear_my_crew_alerts` RPC on Clear.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { useAuth } from '@/context/AuthContext';
import { assertCurrent, createOfflineActorClient, type OfflineActor } from '@/lib/offlineActor';
import { colors, radii } from '@/constants/theme';
import { clearMyCrewAlerts, fetchMyCrewAlerts, type CrewAlert } from '@/lib/crew';
import { userProfileHref } from '@/lib/navigation';
import { TYPE, figtree } from '@/theme/fonts';

/** @purpose The current real account's Crew alerts with a Clear action. */
export function CrewAlertsCard() {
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
  return <AccountCrewAlerts key={frame.key} actor={frame.actor} />;
}

function AccountCrewAlerts({ actor }: { actor: OfflineActor }) {
  const router = useRouter();
  const [alerts, setAlerts] = useState<CrewAlert[]>([]);
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true), focused = useRef(false), readRevision = useRef(0), operation = useRef<symbol | null>(null), reading = useRef<symbol | null>(null), recoveryRequired = useRef(true), currentAlerts = useRef(alerts);
  currentAlerts.current = alerts;
  const scopedActor = useMemo<OfflineActor>(() => ({ userId: actor.userId, isCurrent: () => mounted.current && actor.isCurrent() }), [actor]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const load = useCallback(async () => {
    if (!scopedActor.isCurrent() || !focused.current || operation.current) return;
    const token = Symbol('crew-read'), revision = ++readRevision.current; operation.current = token; reading.current = token; recoveryRequired.current = true;
    const readActor: OfflineActor = { userId: scopedActor.userId, isCurrent: () => scopedActor.isCurrent() && focused.current && revision === readRevision.current };
    setLoading(true); setError(null);
    try {
      const client = await createOfflineActorClient(readActor);
      assertCurrent(readActor);
      const next = await fetchMyCrewAlerts(20, client);
      assertCurrent(readActor);
      if (focused.current && revision === readRevision.current) { currentAlerts.current = next; setAlerts(next); recoveryRequired.current = false; }
    } catch {
      if (scopedActor.isCurrent() && focused.current && revision === readRevision.current) setError('Could not load Crew alerts. Retry to refresh them.');
    } finally {
      if (reading.current === token) reading.current = null;
      if (scopedActor.isCurrent() && operation.current === token) { operation.current = null; if (focused.current && revision === readRevision.current) setLoading(false); }
    }
  }, [scopedActor]);
  useFocusEffect(useCallback(() => {
    focused.current = true; void load();
    return () => {
      focused.current = false; ++readRevision.current;
      // A departed read cannot lock the next focus or issue a delayed transport there.
      if (operation.current === reading.current) operation.current = null;
      reading.current = null;
    };
  }, [load]));

  const onClear = async () => {
    if (!scopedActor.isCurrent() || !focused.current || operation.current || recoveryRequired.current || loading || error || !currentAlerts.current.length) return;
    const token = Symbol('crew-clear'); operation.current = token; setBusy(true); setError(null);
    try {
      const client = await createOfflineActorClient(scopedActor);
      assertCurrent(scopedActor);
      await clearMyCrewAlerts(client);
      assertCurrent(scopedActor);
      currentAlerts.current = []; setAlerts([]);
    } catch {
      if (scopedActor.isCurrent()) { recoveryRequired.current = true; setError('Could not clear Crew alerts. Retry to refresh their status.'); }
    } finally {
      if (scopedActor.isCurrent() && operation.current === token) { operation.current = null; setBusy(false); }
    }
  };

  if (!scopedActor.isCurrent() || (!alerts.length && !error && !loading)) return null;
  return (
    <View style={styles.card} accessibilityRole="summary">
      <Text style={styles.kicker}>Crew alerts</Text>
      {loading ? <Text style={styles.body} accessibilityRole="status">Loading Crew alerts…</Text> : null}
      {alerts.slice(0, 5).map((alert) => (
        <Pressable key={alert.id} accessibilityRole="button" accessibilityLabel={alert.title || 'Open athlete'} disabled={!alert.athleteId}
          onPress={() => { if (scopedActor.isCurrent() && focused.current && currentAlerts.current.some((item) => item.id === alert.id) && alert.athleteId) router.push(userProfileHref(alert.athleteId)); }} style={styles.row}>
          <Text style={styles.title}>{alert.title || 'New from your Crew'}</Text>
          {alert.body ? <Text style={styles.body}>{alert.body}</Text> : null}
          <Text style={styles.body}>{new Date(alert.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>
        </Pressable>
      ))}
      {alerts.length > 5 ? <Text style={styles.body}>{`+${alerts.length - 5} more`}</Text> : null}
      {error ? <>
        <Text style={styles.error} accessibilityRole="alert">{error}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Retry Crew alerts" disabled={loading || busy} onPress={() => void load()} style={styles.clear}>
          <Text style={styles.clearText}>Retry</Text>
        </Pressable>
      </> : null}
      {alerts.length ? <Pressable accessibilityRole="button" accessibilityLabel="Clear Crew alerts" disabled={busy || loading || error != null} onPress={() => { void onClear(); }} style={styles.clear}>
        <Text style={styles.clearText}>{busy ? 'Clearing…' : 'Clear'}</Text>
      </Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 10 },
  kicker: { color: colors.textMuted, ...TYPE.caption, ...figtree('800'), letterSpacing: 0.6, textTransform: 'uppercase' },
  row: { minHeight: 44, justifyContent: 'center', gap: 2 },
  title: { color: colors.text, ...TYPE.body, ...figtree('700') },
  body: { ...figtree('400'), color: colors.textMuted, ...TYPE.body },
  error: { ...figtree('400'), color: colors.danger, ...TYPE.body },
  clear: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 12 },
  clearText: { color: colors.text, ...TYPE.body, ...figtree('800') },
});
