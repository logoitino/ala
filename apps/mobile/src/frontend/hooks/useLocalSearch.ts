/**
 * Debounced search for the Local tab (athletes, schools, games) plus the shared recent searches list.
 * `useLocalSearch` queries `lib/localSearch` after a short pause in typing; `useRecentLocalSearches` keeps the last few
 * searches in AsyncStorage on the device. Every new query, filter or account hides superseded results immediately; failures retain explicit retry.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { useAuth } from '@/context/AuthContext';
import { createOfflineActorClient } from '@/lib/offlineActor';
import { offlineQueue } from '@/services/OfflineQueue';
import { searchLocalEntities } from '@/lib/localSearch';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { LocalSearchHit, LocalSearchKind } from '@/types/database';

const RECENT_KEY = 'tapuai.localSearchRecent';
const RECENT_LIMIT = 6;
const DEBOUNCE_MS = 180;

/**
 * @purpose Debounced Local Explore search via `search_local_entities`, with a bounded missing-RPC compatibility fallback.
 * @param searchQuery Header `TextInput` value; RPC runs when trimmed length is greater than 1.
 * @param kind Segment chip: `all` / `athlete` / `school` / `booster`.
 * @returns `{ hits, loading, error, retry }` for the results drawer.
 * @sideEffects Supabase RPC `search_local_entities(search_query, entity_kind)`; fallback `players` / `games` / `sponsorships` SELECTs.
 */
export function useLocalSearch(searchQuery: string, kind: LocalSearchKind) {
  const { user, isGuest, isSessionCurrent } = useAuth();
  const needle = searchQuery.trim();
  const scopeRef = useRef({ needle, kind, userId: user?.id, guard: isSessionCurrent });
  if (scopeRef.current.needle !== needle || scopeRef.current.kind !== kind || scopeRef.current.userId !== user?.id || scopeRef.current.guard !== isSessionCurrent) {
    scopeRef.current = { needle, kind, userId: user?.id, guard: isSessionCurrent };
  }
  const scope = scopeRef.current;
  const admitted = Boolean(user?.id && !user.is_anonymous && !isGuest && (isSessionCurrent?.() ?? true));
  const enabled = needle.length > 1 && isSupabaseConfigured && admitted;
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{ scope: typeof scope; rows: LocalSearchHit[]; error: string | null } | null>(null);

  useEffect(() => {
    setSettled(null);
    if (!enabled || !user?.id) return;
    let current = true;
    const valid = () => current && scopeRef.current === scope && (isSessionCurrent?.() ?? true);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const actor = offlineQueue.captureActor(user.id);
          if (!actor) throw new Error('Account unavailable');
          const client = await createOfflineActorClient(actor);
          if (!valid()) return;
          if (!actor.isCurrent()) throw new Error('Account changed');
          const rows = await searchLocalEntities(needle, kind, client);
          if (!valid()) return;
          if (!actor.isCurrent()) throw new Error('Account changed');
          setSettled({ scope, rows, error: null });
        } catch {
          if (valid()) setSettled({ scope, rows: EMPTY_HITS, error: 'Search is unavailable. Please try again.' });
        }
      })();
    }, DEBOUNCE_MS);
    return () => { current = false; clearTimeout(timer); };
  }, [attempt, enabled, scope]);

  const matches = enabled && settled?.scope === scope;
  return {
    hits: matches ? settled.rows : EMPTY_HITS,
    loading: enabled && !matches,
    error: matches ? settled.error : needle.length > 1 && admitted && !isSupabaseConfigured ? 'Search is unavailable. Please try again.' : null,
    retry: () => { if (scopeRef.current === scope && admitted) { setSettled(null); setAttempt(value => value + 1); } },
  };
}

const EMPTY_HITS: LocalSearchHit[] = [];
const EMPTY_RECENT: string[] = [];
let recent = EMPTY_RECENT;
let hydration: Promise<void> | undefined;
let clearVersion = 0;
let writes = Promise.resolve();
const listeners = new Set<() => void>();

function publish(items: string[]) {
  recent = items;
  for (const listener of listeners) listener();
}

function hydrateRecent() {
  const version = clearVersion;
  return hydration ??= AsyncStorage.getItem(RECENT_KEY).then(raw => {
    if (!raw || version !== clearVersion) return;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    const seen = new Set<string>();
    const items: string[] = [];
    for (const value of parsed) {
      if (typeof value !== 'string') continue;
      const item = value.trim();
      if (item.length < 2 || seen.has(item.toLowerCase())) continue;
      items.push(item);
      seen.add(item.toLowerCase());
      if (items.length === RECENT_LIMIT) break;
    }
    publish(items);
  }).catch(() => { /* Recents are optional; search still works. */ });
}

function subscribeRecent(listener: () => void) {
  listeners.add(listener);
  void hydrateRecent();
  return () => { listeners.delete(listener); };
}

function writeRecent(write: () => Promise<void>) {
  writes = writes.then(write).catch(() => { /* Keep the current in-memory list when storage is unavailable. */ });
  return writes;
}

async function remember(query: string) {
  const needle = query.trim();
  if (needle.length <= 1) return;
  const version = clearVersion;
  await hydrateRecent();
  if (version !== clearVersion) return;
  const items = [needle, ...recent.filter(item => item.toLowerCase() !== needle.toLowerCase())].slice(0, RECENT_LIMIT);
  publish(items);
  return writeRecent(() => AsyncStorage.setItem(RECENT_KEY, JSON.stringify(items)));
}

function clearRecent() {
  ++clearVersion;
  hydration ??= Promise.resolve();
  publish(EMPTY_RECENT);
  return writeRecent(() => AsyncStorage.removeItem(RECENT_KEY));
}

const getRecent = () => recent;
const getServerRecent = () => EMPTY_RECENT;

/**
 * @purpose Persist recent Local Explore queries for the results drawer rows.
 * @returns `{ recent, remember, clearRecent }`.
 * @sideEffects AsyncStorage `tapuai.localSearchRecent`.
 */
export function useRecentLocalSearches() {
  return { recent: useSyncExternalStore(subscribeRecent, getRecent, getServerRecent), remember, clearRecent };
}
