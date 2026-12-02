import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchFilmerStats, type FilmerStats } from '@/lib/filmers';

/**
 * @purpose Lifetime filmer numbers for a profile (clips the athlete confirmed, views, hype, Props, Aura earned).
 * UX-43 binds each result and refresh to an exact render generation (profile + optional caller guard), so a late,
 * displaced or previous-session result is never returned and a retained refresh cannot invalidate the current read.
 * @param profileId `profiles.id` (same id as `reels.uploaded_by`). Nothing is fetched when empty.
 * @param guard Optional owner/session guard; a new guard identity is a new generation even for the same profile.
 * @returns `{ stats, loading, refresh }`. `stats` stays null when the SQL is not applied.
 * @sideEffects `filmer_stats` RPC.
 */
export function useFilmerStats(profileId: string | null | undefined, guard?: () => boolean) {
  const generationRef = useRef<{ profileId: string | null | undefined; guard?: () => boolean; token: object } | null>(null);
  if (!generationRef.current || generationRef.current.profileId !== profileId || generationRef.current.guard !== guard)
    generationRef.current = { profileId, guard, token: {} };
  const generation = generationRef.current;
  const [state, setState] = useState<{ token: object | null; stats: FilmerStats | null }>({ token: null, stats: null });
  const [loading, setLoading] = useState(Boolean(profileId));
  const active = useRef<object | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; active.current = null; }; }, []);

  const load = useCallback(async (target: typeof generation) => {
    if (!mounted.current || !target.profileId || generationRef.current !== target || (target.guard && !target.guard())) return;
    const request = {};
    active.current = request;
    setLoading(true);
    const next = await fetchFilmerStats(target.profileId);
    // Checked against the captured target, never a render-captured generation or guard.
    if (!mounted.current || generationRef.current !== target || active.current !== request || (target.guard && !target.guard())) return;
    setState({ token: target.token, stats: next });
    setLoading(false);
  }, []);

  // A retained refresh from a displaced generation is a no-op and cannot cancel the current read.
  const refresh = useCallback(async () => {
    if (generationRef.current !== generation) return;
    if (!generation.profileId) { active.current = null; setLoading(false); return; }
    await load(generation);
  }, [generation, load]);

  useEffect(() => {
    if (!generation.profileId) { active.current = null; setLoading(false); return; }
    void load(generation);
    return () => { active.current = null; };
  }, [generation, load]);

  return { stats: generation.profileId && state.token === generation.token ? state.stats : null, loading, refresh };
}
