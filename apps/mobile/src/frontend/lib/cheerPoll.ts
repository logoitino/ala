/**
 * Cheer poll votes (`cast_cheer_vote`), shared by the live hook and the offline queue so the call and its fallback live
 * in one lib module (PORT-01: app code reaches the backend through lib/). Older databases do not take the team names, so
 * only a missing-function response is retried without them. The poll row read and its live channel live here too.
 * @sideEffects `cast_cheer_vote` RPC; `cheer_polls` SELECT and Realtime.
 */
import { realtimeEq } from '@/lib/postgrestFilter';
import { untypedRpc } from '@/lib/rpc';
import { nextRealtimeTopic, supabase } from '@/lib/supabase';

export type CheerVote = { slug: string; side: string; previousSide: string | null; homeName?: string | null; awayName?: string | null };

/** @purpose Cast (or move) a vote; returns the database row and error as the caller expects. */
export async function castCheerVote(vote: CheerVote, client = supabase): Promise<{ data: unknown; error: { code?: string; message?: string } | null }> {
  const first = await untypedRpc('cast_cheer_vote', {
    poll_slug: vote.slug,
    side: vote.side,
    previous_side: vote.previousSide,
    home_name: vote.homeName ?? null,
    away_name: vote.awayName ?? null,
  }, client);
  if (!first.error || !(first.error.code === 'PGRST202' || first.error.code === '42883'
    || /could not find the function|function cast_cheer_vote\([^)]*\) does not exist/i.test(first.error.message ?? ''))) return first;
  return untypedRpc('cast_cheer_vote', { poll_slug: vote.slug, side: vote.side, previous_side: vote.previousSide }, client);
}

/**
 * @purpose Read one poll row by slug.
 * @param slug Unique poll key (`westlake-lone-peak` or `game-{id}`).
 * @returns The raw row, or null only when genuinely missing; source errors reject for an honest Retry state.
 * @sideEffects `cheer_polls` SELECT.
 */
export async function fetchCheerPollRow(slug: string, client = supabase): Promise<Record<string, unknown> | null> {
  const { data, error } = await client.from('cheer_polls').select('*').eq('slug', slug).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return data as Record<string, unknown>;
}

/**
 * @purpose Stream vote count changes for one poll.
 * @param slug Unique poll key.
 * @param onRow Called with each new raw row.
 * @returns Unsubscribe.
 * @sideEffects Realtime `postgres_changes` channel on `cheer_polls` filtered to `slug`.
 */
export function subscribeCheerPoll(slug: string, onRow: (row: Record<string, unknown>) => void, client = supabase): () => void {
  const filter = realtimeEq('slug', slug);
  if (!filter) return () => {};
  const channel = client
    .channel(nextRealtimeTopic(`cheer_poll_${slug}`))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'cheer_polls', filter },
      (payload) => {
        const next = payload.new as Record<string, unknown> | null;
        if (!next) return;
        onRow(next);
      },
    )
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}
