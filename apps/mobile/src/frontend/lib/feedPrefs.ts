/**
 * FEED-01 Highlights interest picks: load/save `user_feed_prefs` for the signed-in owner only.
 * Used only to order Home. Never shared for ads. Missing migration reads as "not switched on".
 * New saved labels are bounded to160 Unicode code points; oversized legacy names are omitted, never truncated.
 * Hook callers supply the originating actor's ephemeral client for both SELECT and UPSERT.
 * Phase 2 AsyncStorage collectors use current registered account keys only when the counsel flag is on.
 * Unassigned legacy device keys are neither read, attributed nor deleted; local save/hide records are intent signals.
 * @sideEffects Supabase SELECT/UPSERT on `user_feed_prefs`; AsyncStorage first-run prompt marker;
 *   optional Phase 2 view/save/hide maps; in-process prefs broadcast so Home and Profile stay in sync.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  feedImplicitSignalsEnabled,
  parseReelCategory,
  type FeedCategoryLean,
  type UserFeedPrefs,
} from '@/data/highlights';
import { isMissingRelation } from '@/lib/dbErrors';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { OfflineActor, OfflineActorClient } from '@/lib/offlineActor';

const PROMPT_KEY = 'tapuai.feedPicksPrompted';
const VIEW_TOUCHES_KEY = 'tapuai.feedViewTouches';
const SAVE_TOUCHES_KEY = 'tapuai.feedSaveTouches';
const HIDE_ATHLETES_KEY = 'tapuai.feedHideAthletes';

const EMPTY_PREFS: UserFeedPrefs = {
  sports: [],
  schools: [],
  categoryPref: 'all',
  personalizationOn: true,
};

const LABEL_MAX_CHARACTERS = 160;

// Count Unicode code points like PostgreSQL char_length, stopping before allocating a large array.
function labelTooLong(value: string): boolean {
  let characters = 0;
  for (const _character of value) {
    if (++characters > LABEL_MAX_CHARACTERS) return true;
  }
  return false;
}

function asStringList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const row of value) {
    if (typeof row !== 'string') continue;
    const trimmed = row.trim();
    if (!trimmed || labelTooLong(trimmed) || out.includes(trimmed)) continue;
    out.push(trimmed);
    if (out.length >= max) break;
  }
  return out;
}

function asCategoryLean(value: unknown): FeedCategoryLean {
  if (value === 'all') return 'all';
  if (value === 'game_play' || value === 'train_like_me' || value === 'serve_like_me') return value;
  return parseReelCategory(value) === value ? (value as FeedCategoryLean) : 'all';
}

/**
 * @purpose Database row → screen prefs. Unknown values fall back to empty picks + personalization on.
 */
export function parseFeedPrefs(raw: unknown): UserFeedPrefs {
  const row = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    sports: asStringList(row.sports, 3),
    schools: asStringList(row.schools, 3),
    categoryPref: asCategoryLean(row.category_pref),
    personalizationOn: row.personalization_on !== false,
  };
}

/**
 * @purpose Load the signed-in owner's Highlights picks.
 * @returns Prefs, or empty defaults when missing / migration not applied / guest.
 * @sideEffects SELECT `user_feed_prefs`.
 */
export async function fetchFeedPrefs(userId: string | null | undefined, client: OfflineActorClient = supabase): Promise<{
  prefs: UserFeedPrefs;
  available: boolean;
  error: string | null;
}> {
  if (!userId || !isSupabaseConfigured) {
    return { prefs: EMPTY_PREFS, available: false, error: null };
  }
  try {
    const { data, error } = await client.from('user_feed_prefs').select('*').eq('user_id', userId).maybeSingle();
    if (error) {
      if (isMissingRelation(error)) {
        return { prefs: EMPTY_PREFS, available: false, error: null };
      }
      return { prefs: EMPTY_PREFS, available: false, error: error.message };
    }
    if (!data) return { prefs: EMPTY_PREFS, available: true, error: null };
    return { prefs: parseFeedPrefs(data), available: true, error: null };
  } catch (caught) {
    return {
      prefs: EMPTY_PREFS,
      available: false,
      error: caught instanceof Error ? caught.message : 'Could not load Highlights picks.',
    };
  }
}

/**
 * @purpose Upsert the owner's Highlights picks (max 3 sports / 3 schools).
 * @sideEffects UPSERT `user_feed_prefs`.
 */
export async function saveFeedPrefs(
  userId: string,
  next: UserFeedPrefs,
  client: OfflineActorClient = supabase,
): Promise<{ prefs: UserFeedPrefs; error: string | null }> {
  if (!isSupabaseConfigured) return { prefs: next, error: 'Supabase is not configured.' };
  // Reject the whole save so invalid catalog data cannot silently erase an existing choice.
  if ([next.sports, next.schools].some(labels =>
    Array.isArray(labels) && labels.some(label => typeof label === 'string' && labelTooLong(label.trim())),
  )) {
    return { prefs: next, error: 'Choose sport and school names with 160 characters or fewer.' };
  }
  const categoryPref: UserFeedPrefs['categoryPref'] =
    next.categoryPref === 'all' ||
    next.categoryPref === 'game_play' ||
    next.categoryPref === 'train_like_me' ||
    next.categoryPref === 'serve_like_me'
      ? next.categoryPref
      : 'all';
  const payload = {
    user_id: userId,
    sports: asStringList(next.sports, 3),
    schools: asStringList(next.schools, 3),
    category_pref: categoryPref,
    personalization_on: next.personalizationOn !== false,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await client
    .from('user_feed_prefs')
    .upsert(payload, { onConflict: 'user_id' })
    .select('*')
    .maybeSingle();
  if (error) {
    if (isMissingRelation(error)) {
      return { prefs: next, error: 'Highlights picks are not available on this database yet.' };
    }
    return { prefs: next, error: error.message };
  }
  return { prefs: parseFeedPrefs(data ?? payload), error: null };
}

/** @purpose True when the first-run pick sheet has been finished or skipped on this device. */
export async function readFeedPicksPrompted(): Promise<boolean> {
  return (await AsyncStorage.getItem(PROMPT_KEY)) === '1';
}

/** @purpose Mark the first-run pick sheet as done (Save or Not now). */
export async function markFeedPicksPrompted(): Promise<void> {
  await AsyncStorage.setItem(PROMPT_KEY, '1');
}

export type StoredFeedTouch = {
  athleteId?: string | null;
  school?: string | null;
  sport?: string | null;
  atMs: number;
  clipId?: string;
};

/** Memory-only registered actor evidence; no token or actor field is written into signal payloads. */
export type FeedSignalActor = OfflineActor & { readonly isAnonymous: boolean };
const signalWrites = new Map<string, Promise<void>>();
function signalCurrent(actor?: FeedSignalActor | null): actor is FeedSignalActor {
  return Boolean(feedImplicitSignalsEnabled() && actor?.userId && actor.isAnonymous === false && actor.isCurrent());
}
function signalKey(base: string, actor: FeedSignalActor) { return `${base}.${actor.userId}`; }

/** Serial read-modify-write per account/key; a departed actor cannot dispatch another local write. */
async function modifySignals(base: string, actor: FeedSignalActor | null | undefined, modify: (raw: string | null) => string) {
  if (!signalCurrent(actor)) return;
  const key = signalKey(base, actor), previous = signalWrites.get(key) ?? Promise.resolve();
  const pending = previous.catch(() => {}).then(async () => {
    if (!signalCurrent(actor)) return;
    const raw = await AsyncStorage.getItem(key);
    if (!signalCurrent(actor)) return;
    const next = modify(raw);
    if (!signalCurrent(actor)) return;
    await AsyncStorage.setItem(key, next);
    // The dispatched write can finish in its original key after departure, but never feeds the new account.
    if (!signalCurrent(actor)) return;
  });
  signalWrites.set(key, pending);
  try { await pending; }
  finally { if (signalWrites.get(key) === pending) signalWrites.delete(key); }
}
async function readSignals(base: string, actor?: FeedSignalActor | null): Promise<string | null> {
  if (!signalCurrent(actor)) return null;
  const key = signalKey(base, actor);
  await signalWrites.get(key)?.catch(() => {});
  if (!signalCurrent(actor)) return null;
  const raw = await AsyncStorage.getItem(key);
  return signalCurrent(actor) ? raw : null;
}
function touchList(raw: string | null): StoredFeedTouch[] {
  try { const value: unknown = raw ? JSON.parse(raw) : []; return Array.isArray(value) ? value : []; }
  catch { return []; }
}

/** @purpose Store a completed-view touch in the current account only, gated OFF pending counsel approval. */
export async function rememberFeedViewTouch(touch: StoredFeedTouch, actor?: FeedSignalActor | null): Promise<void> {
  await modifySignals(VIEW_TOUCHES_KEY, actor, raw => JSON.stringify([touch, ...touchList(raw).filter(row => row.clipId !== touch.clipId)].slice(0, 200)));
}
/** @purpose Read only this current registered account's completed-view touches. */
export async function readFeedViewTouches(actor?: FeedSignalActor | null): Promise<StoredFeedTouch[]> {
  return touchList(await readSignals(VIEW_TOUCHES_KEY, actor));
}
/** @purpose Store explicit local Save intent; this is not proof a server bookmark succeeded. */
export async function rememberFeedSaveTouch(touch: StoredFeedTouch, actor?: FeedSignalActor | null): Promise<void> {
  await modifySignals(SAVE_TOUCHES_KEY, actor, raw => JSON.stringify([touch, ...touchList(raw).filter(row => row.clipId !== touch.clipId)].slice(0, 200)));
}
/** @purpose Read only this current registered account's local Save intents. */
export async function readFeedSaveTouches(actor?: FeedSignalActor | null): Promise<StoredFeedTouch[]> {
  return touchList(await readSignals(SAVE_TOUCHES_KEY, actor));
}
/**
 * @purpose Count current-account local hide intent for Phase2 demotion (2+ hides, existing30-day expiry).
 * The counsel flag remains OFF by default; actual Hide-from-feed storage and server reports are unchanged.
 */
export async function rememberFeedHideAthlete(athleteId: string | null | undefined, actor?: FeedSignalActor | null): Promise<void> {
  const id = athleteId?.trim();
  if (!id) return;
  await modifySignals(HIDE_ATHLETES_KEY, actor, raw => {
    let map: Record<string, { count: number; untilMs: number }> = {};
    try { const value: unknown = raw ? JSON.parse(raw) : {}; if (value && typeof value === 'object' && !Array.isArray(value)) map = value as typeof map; }
    catch { /* Corrupt local data starts empty for this same account. */ }
    const current = map[id], count = (current?.count ?? 0) + 1;
    map[id] = { count, untilMs: count >= 2 ? Date.now() + 30 * 24 * 3_600_000 : current?.untilMs ?? 0 };
    return JSON.stringify(map);
  });
}
/** @purpose Current-account athlete demotions whose existing expiry has not elapsed. */
export async function readFeedHideDemotions(actor?: FeedSignalActor | null): Promise<Map<string, number>> {
  const raw = await readSignals(HIDE_ATHLETES_KEY, actor), out = new Map<string, number>();
  try {
    const value: unknown = raw ? JSON.parse(raw) : {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
    for (const [id, row] of Object.entries(value as Record<string, { untilMs?: number }>))
      if (typeof row?.untilMs === 'number' && row.untilMs > Date.now()) out.set(id, row.untilMs);
  } catch { /* Corrupt local demotions are not ranking evidence. */ }
  return out;
}

type FeedPrefsListener = () => void;
const feedPrefsListeners = new Set<FeedPrefsListener>();

/**
 * @purpose Subscribe every mounted `useFeedPrefs` so a Settings save refreshes Home without remount.
 */
export function subscribeFeedPrefs(listener: FeedPrefsListener): () => void {
  feedPrefsListeners.add(listener);
  return () => {
    feedPrefsListeners.delete(listener);
  };
}

/** @purpose Notify other screens after a successful prefs upsert (or skip). */
export function notifyFeedPrefsChanged(): void {
  for (const listener of feedPrefsListeners) listener();
}

export { EMPTY_PREFS };
