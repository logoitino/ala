/**
 * FEED-01: signed-in Highlights interest picks + personalization toggle.
 * Guests never load prefs. Registered reads/writes capture actor transport; outgoing replies are masked.
 * Phase 2 on-device signals load only when the counsel flag is on (current registered account keys only).
 * @sideEffects `user_feed_prefs` reads/writes; AsyncStorage first-run + optional Phase 2 touches.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  feedImplicitSignalsEnabled,
  type ImplicitFeedSignals,
  type UserFeedPrefs,
} from '@/data/highlights';
import { useAuth } from '@/context/AuthContext';
import { createOfflineActorClient, type OfflineActor } from '@/lib/offlineActor';
import { offlineQueue } from '@/services/OfflineQueue';
import {
  EMPTY_PREFS,
  fetchFeedPrefs,
  markFeedPicksPrompted,
  notifyFeedPrefsChanged,
  readFeedHideDemotions,
  readFeedPicksPrompted,
  readFeedSaveTouches,
  readFeedViewTouches,
  saveFeedPrefs,
  subscribeFeedPrefs,
} from '@/lib/feedPrefs';

/**
 * @purpose Load / save the viewer's Highlights picks for Home ranking.
 * @returns Prefs, availability, first-run prompt flag, save helpers, optional Phase 2 signals.
 * @sideEffects Supabase `user_feed_prefs`; AsyncStorage prompt + view/hide maps; optional `saved_reels` list when Phase 2 is on.
 */
export function useFeedPrefs() {
  const { user, isGuest, isSessionCurrent } = useAuth();
  const userId = isGuest || user?.is_anonymous ? null : user?.id ?? null;
  const scopeRef = useRef({ userId, guard: isSessionCurrent });
  if (scopeRef.current.userId !== userId || scopeRef.current.guard !== isSessionCurrent)
    scopeRef.current = { userId, guard: isSessionCurrent };
  const scope = scopeRef.current;
  const mounted = useRef(true), serial = useRef(0);
  const flight = useRef<typeof scope | null>(null);
  const empty = { prefs: EMPTY_PREFS, available: false, loading: Boolean(userId), error: null as string | null,
    promptOpen: false, implicit: null as ImplicitFeedSignals | null };
  const [state, setState] = useState({ scope, ...empty });
  // Mask outgoing account values during render, before effects can reset or load the incoming account.
  const shown = userId && state.scope === scope ? state : empty;
  const { prefs, available, loading, error, promptOpen, implicit } = shown;
  const current = () => mounted.current && scopeRef.current === scope;
  const authorized = (actor: OfflineActor | null) => {
    if (!actor || !actor.isCurrent() || !(isSessionCurrent?.() ?? true)) throw new Error('Account changed');
  };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const refresh = useCallback(async () => {
    if (!current() || !userId || flight.current === scope) return;
    const id = ++serial.current, actor = offlineQueue.captureActor(userId);
    setState({ scope, ...empty, loading: true });
    try {
      authorized(actor);
      const client = await createOfflineActorClient(actor!);
      if (!current() || serial.current !== id) return;
      authorized(actor);
      const result = await fetchFeedPrefs(userId, client);
      if (!current() || serial.current !== id) return;
      authorized(actor);
      if (result.error || !result.available) {
        setState({ scope, ...empty, ...result, loading: false });
        return;
      }
      const prompted = await readFeedPicksPrompted();
      if (!current() || serial.current !== id) return;
      authorized(actor);
      let signals: ImplicitFeedSignals | null = null;
      if (feedImplicitSignalsEnabled()) {
        // Optional signals are read only from this captured account; unassigned legacy keys stay unused.
        const signalActor = { userId: actor!.userId, isAnonymous: false,
          isCurrent: () => actor!.isCurrent() && (isSessionCurrent?.() ?? true) };
        const [views, saves, demoted] = await Promise.all([
          readFeedViewTouches(signalActor), readFeedSaveTouches(signalActor), readFeedHideDemotions(signalActor),
        ]);
        if (!current() || serial.current !== id) return;
        authorized(actor);
        const toTouch = (row: { athleteId?: string | null; school?: string | null; sport?: string | null; atMs: number }) => ({
          athleteId: row.athleteId, school: row.school, sport: row.sport, atMs: row.atMs,
        });
        signals = { views: views.map(toTouch), saves: saves.map(toTouch), demotedAthletes: demoted,
          completedClipIds: new Set(views.map(row => row.clipId).filter(Boolean) as string[]) };
      }
      const emptyPicks = result.prefs.sports.length === 0 && result.prefs.schools.length === 0 && result.prefs.categoryPref === 'all';
      setState({ scope, ...result, loading: false, promptOpen: !prompted && emptyPicks, implicit: signals });
    } catch {
      // An expired actor in this same view must settle; only departed views or superseded reads are discarded.
      if (current() && serial.current === id)
        setState({ scope, ...empty, loading: false, error: 'Could not load Highlights picks. Please retry.' });
    }
  }, [scope]);

  useEffect(() => { void refresh(); }, [refresh]);
  // Existing in-memory invalidation broadcasts carry no preferences or identity payload.
  useEffect(() => subscribeFeedPrefs(() => { void refresh(); }), [refresh]);

  const save = useCallback(async (next: UserFeedPrefs) => {
    const failure = { prefs: next, error: 'Could not save Highlights picks. Please retry.' };
    if (!userId) return { prefs: next, error: 'Sign in to save Highlights picks.' };
    if (!current() || flight.current === scope) return failure;
    const actor = offlineQueue.captureActor(userId), id = ++serial.current;
    flight.current = scope;
    const previous = shown;
    try {
      authorized(actor);
      const client = await createOfflineActorClient(actor!);
      if (!current() || serial.current !== id) return failure;
      authorized(actor);
      const result = await saveFeedPrefs(userId, next, client);
      if (!current() || serial.current !== id) return failure;
      authorized(actor);
      if (result.error) {
        setState({ ...previous, scope, loading: false, error: result.error });
        return result;
      }
      setState({ ...previous, scope, prefs: result.prefs, available: true, loading: false, error: null, promptOpen: false });
      notifyFeedPrefsChanged();
      // Device cache cannot revoke a confirmed server write (especially a personalization opt-out).
      // No reply from this best-effort marker may publish into a later account or change the save receipt.
      void markFeedPicksPrompted().catch(() => {});
      return result;
    } catch {
      if (current() && serial.current === id)
        setState({ ...previous, scope, loading: false, error: failure.error });
      return failure;
    } finally {
      if (flight.current === scope) flight.current = null;
    }
  }, [scope, shown]);

  const skipPrompt = useCallback(async () => {
    if (!userId || !current() || flight.current === scope || !(isSessionCurrent?.() ?? true)) return;
    const id = ++serial.current, actor = offlineQueue.captureActor(userId);
    try {
      authorized(actor);
      await markFeedPicksPrompted();
      if (!current() || serial.current !== id) return;
      authorized(actor);
      setState(previous => previous.scope === scope ? { ...previous, promptOpen: false, loading: false } : previous);
      notifyFeedPrefsChanged();
    } catch {
      if (current() && serial.current === id)
        setState(previous => ({ ...(previous.scope === scope ? previous : empty), scope, loading: false,
          error: 'Could not update Highlights picks. Please retry.' }));
    }
  }, [scope]);

  const setPersonalizationOn = useCallback(async (on: boolean) => save({ ...prefs, personalizationOn: on }), [prefs, save]);

  return useMemo(
    () => ({
      prefs,
      available,
      loading,
      error,
      promptOpen,
      implicit,
      refresh,
      save,
      skipPrompt,
      setPersonalizationOn,
      signedIn: Boolean(userId),
    }),
    [
      prefs,
      available,
      loading,
      error,
      promptOpen,
      implicit,
      refresh,
      save,
      skipPrompt,
      setPersonalizationOn,
      userId,
    ],
  );
}
