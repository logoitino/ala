/**
 * School Polls: load the active polls, remember which side a fan chose (AsyncStorage) and cast a vote.
 * Database reads, the live channel and the vote call all go through `lib/cheerPoll`.
 * @sideEffects `cheer_polls` read and Realtime; `cast_cheer_vote` RPC (all through lib/).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';

import { fetchActiveCheerPollCards } from '@/lib/adminCatalog';
import { castCheerVote, fetchCheerPollRow, subscribeCheerPoll } from '@/lib/cheerPoll';
import { isSupabaseConfigured } from '@/lib/supabase';
import { createOfflineActorClient, isOfflineActorChanged } from '@/lib/offlineActor';
import { offlineQueue, shouldQueueOffline } from '@/services/OfflineQueue';
import { useAuth } from '@/context/AuthContext';

export type CheerSide = 'home' | 'away';

export type CheerPoll = {
  slug: string;
  home_label: string;
  away_label: string;
  home_votes: number;
  away_votes: number;
};

type PollStatus = 'loading' | 'ready' | 'missing' | 'unavailable';
type PollView = {
  poll: CheerPoll;
  status: PollStatus;
  error: string | null;
  myVote: CheerSide | null;
  voteBusy: boolean;
  voteError: string | null;
  queued: boolean;
};
const READ_ERROR = 'Cheer totals are unavailable. Please retry.';
const VOTE_ERROR = 'Your cheer was not sent. Tap a team to retry.';

function voteKey(slug: string, userId: string) {
  return `tapuai.cheerVote.${userId}.${slug}`;
}

function counts(row: Record<string, unknown>) {
  const { home_votes, away_votes } = row;
  if (typeof home_votes !== 'number' || typeof away_votes !== 'number'
    || !Number.isSafeInteger(home_votes) || !Number.isSafeInteger(away_votes) || home_votes < 0 || away_votes < 0) throw new Error(READ_ERROR);
  return { home_votes, away_votes };
}
function parsePoll(row: Record<string, unknown>, seed: CheerPoll): CheerPoll {
  if (row.slug !== seed.slug) throw new Error(READ_ERROR);
  return { ...seed, ...counts(row),
    home_label: typeof row.home_label === 'string' && row.home_label.trim() ? row.home_label.trim() : seed.home_label,
    away_label: typeof row.away_label === 'string' && row.away_label.trim() ? row.away_label.trim() : seed.away_label };
}

/**
 * @purpose Read one account-bound poll and remember only confirmed or durably queued choices.
 * @returns Distinct source status, read Retry, busy/error/queued state, and vote acceptance. An optional
 * confirmation callback runs only after a genuine online response; queued cheers do not change public totals.
 * @sideEffects Existing poll SELECT/Realtime, cast_cheer_vote RPC, account-bound AsyncStorage and OfflineQueue.
 */
export function useCheerPoll(slug: string, homeLabel: string, awayLabel: string) {
  const { user, isSessionCurrent } = useAuth();
  const userId = user?.id ?? null;
  const target = useMemo(() => ({ slug, homeLabel, awayLabel }), [slug, homeLabel, awayLabel]);
  const scope = useMemo(() => ({ target, userId, guard: isSessionCurrent, resumeActor: null as string | null, resumeClosed: false, resumeScope: null as object | null }), [target, userId, isSessionCurrent]);
  const scopeRef = useRef(scope);
  if (scopeRef.current !== scope && !scopeRef.current.userId) {
    // A held guest intent may enter the first authorized account, never a later account/session.
    if (scopeRef.current.target === target && userId) { scopeRef.current.resumeActor = userId; scopeRef.current.resumeScope = scope; }
    else scopeRef.current.resumeClosed = true;
  }
  scopeRef.current = scope;
  const mounted = useRef(true);
  const readRevision = useRef(0);
  const cacheRevision = useRef(0);
  const flight = useRef<{ target: typeof target; userId: string; origin: typeof scope; isCurrent: () => boolean } | null>(null);
  const guestResume = useRef<object | null>(null);
  const seed: CheerPoll = { slug, home_label: homeLabel, away_label: awayLabel, home_votes: 0, away_votes: 0 };
  const canRead = isSupabaseConfigured && userId && (scope.guard?.() ?? true);
  const initial = (): PollView => ({ poll: seed, status: canRead ? 'loading' : 'unavailable',
    error: canRead ? null : READ_ERROR, myVote: null, voteBusy: Boolean(flight.current?.target === target && flight.current.userId === userId && flight.current.isCurrent()), voteError: null, queued: false });
  const [stored, setStored] = useState<{ scope: typeof scope; view: PollView }>(() => ({ scope, view: initial() }));
  const view = stored.scope === scope && (scope.guard?.() ?? true) ? stored.view : initial();
  const viewRef = useRef({ scope, view });
  viewRef.current = { scope, view };
  const current = () => mounted.current && scopeRef.current === scope && (scope.guard?.() ?? true);
  const publish = (change: Partial<PollView>) => {
    if (!current()) return;
    const next = { ...viewRef.current.view, ...change };
    viewRef.current = { scope, view: next };
    setStored({ scope, view: next });
  };

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const refresh = useCallback(async () => {
    if (!current() || flight.current?.origin === scope || !isSupabaseConfigured || !scope.userId) return;
    const revision = ++readRevision.current;
    publish({ status: 'loading', error: null });
    const actor = offlineQueue.captureActor(scope.userId);
    if (!actor) { publish({ status: 'unavailable', error: READ_ERROR }); return; }
    try {
      const client = await createOfflineActorClient(actor);
      if (!current() || revision !== readRevision.current) return;
      if (!actor.isCurrent()) throw new Error(READ_ERROR);
      const row = await fetchCheerPollRow(slug, client);
      if (!current() || revision !== readRevision.current) return;
      if (!actor.isCurrent()) throw new Error(READ_ERROR);
      publish({ poll: row ? parsePoll(row, seed) : seed, status: row ? 'ready' : 'missing', error: null });
    } catch {
      if (current() && revision === readRevision.current) publish({ status: 'unavailable', error: READ_ERROR });
    }
  // Scope carries all render identity, including the session generation guard.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  useEffect(() => {
    const revision = ++cacheRevision.current;
    if (!userId) return;
    const actor = offlineQueue.captureActor(userId);
    if (!actor) return;
    void Promise.all([AsyncStorage.getItem(voteKey(slug, userId)), offlineQueue.snapshot()]).then(([choice, queued]) => {
      if (!current() || !actor.isCurrent() || revision !== cacheRevision.current) return;
      const pending = queued.filter(item => item.type === 'cheer_vote' && item.actorUserId === userId && item.slug === slug).at(-1);
      publish({ myVote: pending?.type === 'cheer_vote' ? pending.side : choice === 'home' || choice === 'away' ? choice : null, queued: Boolean(pending) });
    }).catch(() => { /* A missing device choice must never fabricate a server vote. */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  useEffect(() => {
    void refresh();
    const actor = userId ? offlineQueue.captureActor(userId) : null;
    let dispose: (() => void) | undefined;
    let active = true;
    if (isSupabaseConfigured && actor) void createOfflineActorClient(actor).then(client => {
      if (!active || !current() || !actor.isCurrent()) return;
      dispose = subscribeCheerPoll(slug, row => {
        if (!active || !current() || !actor.isCurrent()) return;
        ++readRevision.current;
        try { publish({ poll: parsePoll(row, seed), status: 'ready', error: null }); }
        catch { publish({ status: 'unavailable', error: READ_ERROR }); }
      }, client);
    }).catch(() => { /* The read exposes failure and owns Retry. */ });
    return () => { active = false; dispose?.(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, refresh]);

  const vote = useCallback(async (side: CheerSide, onConfirmed?: () => void): Promise<boolean> => {
    // Soft-Wall may resume a guest closure before Auth consumers render the new account.
    // Permit that captured target once, bound to the newly authorized queue actor; never publish into a guest view.
    const actor = offlineQueue.captureActor(scope.userId ?? undefined);
    if (!actor) return false;
    const resumedGuest = !scope.userId;
    const renderValid = () => mounted.current && (resumedGuest
      ? !scope.resumeClosed && scopeRef.current.target === target
        && (!scope.resumeActor || scope.resumeActor === actor.userId)
        && (!scope.resumeScope || scope.resumeScope === scopeRef.current)
        && (!scopeRef.current.userId || (scopeRef.current.guard?.() ?? true))
        && (!scopeRef.current.userId || scopeRef.current.userId === actor.userId)
      : current());
    const valid = () => actor.isCurrent() && renderValid();
    if ((side !== 'home' && side !== 'away') || !isSupabaseConfigured || !valid()
      || (resumedGuest && guestResume.current === scope) || (flight.current?.target === target && flight.current.userId === actor.userId && flight.current.isCurrent())) return false;
    const previous = !resumedGuest && viewRef.current.scope === scope ? viewRef.current.view.myVote : null;
    if (previous === side) return false;
    if (resumedGuest) guestResume.current = scope;
    const operation = { target, userId: actor.userId, origin: scope, isCurrent: () => Boolean(valid()) };
    flight.current = operation;
    const publishVote = (change: Partial<PollView>, settleExpiredActor = false) => {
      if (!renderValid() || (!settleExpiredActor && !actor.isCurrent()) || scopeRef.current.userId !== actor.userId) return;
      const activeScope = scopeRef.current;
      const next = { ...viewRef.current.view, ...change };
      viewRef.current = { scope: activeScope, view: next };
      setStored({ scope: activeScope, view: next });
    };
    ++cacheRevision.current;
    ++readRevision.current;
    publishVote({ voteBusy: true, voteError: null });
    const payload = { type: 'cheer_vote' as const, slug, side, previousSide: previous, homeName: homeLabel, awayName: awayLabel };
    const remember = async (queued: boolean) => {
      if (!valid()) return false;
      ++cacheRevision.current;
      let storageError = false;
      try { await AsyncStorage.setItem(voteKey(slug, actor.userId), side); } catch { storageError = true; }
      if (!valid()) return false;
      publishVote({ myVote: side, queued,
        voteError: storageError ? 'Cheer accepted, but this device could not remember your choice.' : null });
      return true;
    };
    const queue = async () => {
      if (!valid()) return false;
      await offlineQueue.enqueue(payload, actor);
      return remember(true);
    };
    try {
      if (!(await offlineQueue.isOnline())) return await queue();
      if (!valid()) return false;
      let result;
      try {
        const client = await createOfflineActorClient(actor);
        if (!valid()) return false;
        result = await castCheerVote({ slug, side, previousSide: previous, homeName: homeLabel, awayName: awayLabel }, client);
      } catch (error) {
        if (isOfflineActorChanged(error) || !valid()) return false;
        const failure = error && typeof error === 'object' ? error as { code?: string; message?: string } : null;
        if (!failure?.code && shouldQueueOffline(failure, offlineQueue.getIsConnected())) return await queue();
        throw error;
      }
      if (!valid()) return false;
      if (result.error) {
        // A database refusal remains a refusal even if connectivity changes after its response.
        if (!result.error.code && shouldQueueOffline(result.error, offlineQueue.getIsConnected())) return await queue();
        throw new Error(VOTE_ERROR);
      }
      if (!result.data || typeof result.data !== 'object') throw new Error(VOTE_ERROR);
      const total = counts(result.data as Record<string, unknown>);
      ++readRevision.current;
      publishVote({ poll: { ...viewRef.current.view.poll, ...total }, status: 'ready', error: null });
      if (!(await remember(false))) return false;
      if (valid()) { try { onConfirmed?.(); } catch { /* Feedback cannot turn a confirmed vote into a failed write. */ } }
      return true;
    } catch {
      if (valid()) publishVote({ voteError: VOTE_ERROR });
      return false;
    } finally {
      if (flight.current === operation) {
        flight.current = null;
        publishVote({ voteBusy: false, ...(!actor.isCurrent() ? { voteError: VOTE_ERROR } : {}) }, true);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  return { ...view, refresh, vote };
}

/**
 * @purpose Active School Polls published from the admin portal (`cheer_polls.is_active`).
 * @returns `{ slug, homeLabel, awayLabel }[]` — empty means Local should keep its game-derived fallback.
 * @sideEffects `cheer_polls` SELECT on focus.
 */
export function usePublishedCheerPolls() {
  const [polls, setPolls] = useState<Array<{ slug: string; homeLabel: string; awayLabel: string }>>([]);

  const refresh = useCallback(async () => {
    try {
      setPolls(await fetchActiveCheerPollCards());
    } catch {
      setPolls([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return polls;
}

/**
 * @purpose Count locally stored cheer-poll votes for Fan engagement on the Profile card.
 * @returns Number of `tapuai.cheerVote.*` keys in AsyncStorage.
 * @sideEffects AsyncStorage `getAllKeys`.
 */
export async function countStoredCheerVotes(): Promise<number> {
  const keys = await AsyncStorage.getAllKeys();
  return keys.filter((key) => key.startsWith('tapuai.cheerVote.')).length;
}
