/**
 * Loads the Highlights clips with loading / error state and a manual `refresh`.
 * Wraps `fetchReels` (lib/reels.ts); shows a readable message when Supabase env vars are missing and ignores
 * results from superseded, outgoing-session or unmounted reads. Caption receipts survive pending reads.
 */

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

import { fetchReels, type ReelHype } from '@/lib/reels';
import { applyReelCaptionChange, subscribeReelCaptionChanges, trackReelCaptionRead } from '@/lib/postCaptions';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { ReelWithPlayer } from '@/types/database';

const CONFIG_ERROR =
  'Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env.local, then restart Expo.';

type ReelReadScope = { enabled?: boolean; scopeKey?: number | string | null; isCurrent?: () => boolean };

/**
 * @purpose Reload Highlights when the caller's session changes; never publish outgoing account results.
 * @param options Optional caller-owned session lifetime and read eligibility. Omitted for legacy consumers.
 * @returns Current-scope clips, loading/error state and guarded refresh/update callbacks.
 * @sideEffects Reads the existing authorized reels_feed through fetchReels; listens for caption changes.
 */
export function useReels({ enabled = true, scopeKey, isCurrent }: ReelReadScope = {}) {
  const scopeRef = useRef({ enabled, scopeKey, isCurrent });
  if (scopeRef.current.enabled !== enabled || scopeRef.current.scopeKey !== scopeKey || scopeRef.current.isCurrent !== isCurrent) {
    // Invalidate during render: an outgoing result must not publish while effect cleanup is waiting.
    scopeRef.current = { enabled, scopeKey, isCurrent };
  }
  const scope = scopeRef.current;
  const mountedRef = useRef(true);
  const activeRead = useRef<ReturnType<typeof trackReelCaptionRead> | null>(null);
  const [state, setState] = useState({ scope, reels: [] as ReelWithPlayer[], loading: enabled, error: null as string | null });
  const scopeCurrent = useCallback(() => mountedRef.current && scopeRef.current === scope
    && scope.enabled && (!scope.isCurrent || scope.isCurrent()), [scope]);
  const setReels = useCallback<Dispatch<SetStateAction<ReelWithPlayer[]>>>((update) => {
    if (!scopeCurrent()) return;
    setState(previous => {
      if (!scopeCurrent()) return previous;
      const rows = previous.scope === scope ? previous.reels : [];
      return { ...previous, scope, reels: typeof update === 'function' ? update(rows) : update };
    });
  }, [scope, scopeCurrent]);

  const refresh = useCallback(async () => {
    if (!scopeCurrent()) return;
    activeRead.current?.close();
    activeRead.current = null;
    setState(previous => scopeCurrent()
      ? { scope, reels: previous.scope === scope ? previous.reels : [], loading: true, error: null } : previous);

    if (!isSupabaseConfigured) {
      setState({ scope, reels: [], loading: false, error: CONFIG_ERROR });
      return;
    }

    const read = trackReelCaptionRead();
    activeRead.current = read;
    const current = () => scopeCurrent() && activeRead.current === read;
    try {
      const rows = await fetchReels(current);
      if (current()) setReels(read.reconcile(rows));
    } catch (caught) {
      if (current()) setState(previous => scopeCurrent()
        ? { ...previous, error: caught instanceof Error ? caught.message : 'Could not load uploaded clips.' } : previous);
    } finally {
      read.close();
      if (current()) {
        activeRead.current = null;
        setState(previous => scopeCurrent() ? { ...previous, loading: false } : previous);
      }
    }
  }, [scope, scopeCurrent, setReels]);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
      activeRead.current?.close();
      activeRead.current = null;
    };
  }, [refresh]);

  useEffect(() => subscribeReelCaptionChanges(change =>
    setReels(rows => applyReelCaptionChange(rows, change))), [setReels]);

  const applyReelHype = useCallback((reelId: string, hype: ReelHype) => {
    setReels((current) =>
      current.map((reel) =>
        reel.id === reelId
          ? {
              ...reel,
              seki_count: hype.seki_count,
              aura_count: hype.aura_count,
              flex_count: hype.flex_count,
              total_tips_cents: hype.total_tips_cents,
            }
          : reel,
      ),
    );
  }, [setReels]);

  const applyReelTips = useCallback((reelId: string, addCents: number) => {
    setReels((current) =>
      current.map((reel) =>
        reel.id === reelId
          ? { ...reel, total_tips_cents: (reel.total_tips_cents ?? 0) + addCents }
          : reel,
      ),
    );
  }, [setReels]);

  const visible = enabled && scopeRef.current === state.scope && (!isCurrent || isCurrent());
  return { reels: visible ? state.reels : [], loading: enabled && (!visible || state.loading),
    error: visible ? state.error : null, refresh, setReels, applyReelHype, applyReelTips };
}
