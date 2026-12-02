/**
 * Local Explore search data: `search_local_entities`, with legacy table reads only when that function is missing; denied or failed reads stay failures.
 * Moved out of `hooks/useLocalSearch` (PORT-01) so a host change rewrites lib/, not the hook.
 * @sideEffects `search_local_entities` RPC; fallback SELECTs on `players`, `games` and `sponsorships`.
 */

import { isMissingFunction } from '@/lib/dbErrors';
import { likeNeedle, orIlike } from '@/lib/postgrestFilter';
import { untypedRpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type { LocalSearchHit, LocalSearchKind } from '@/types/database';

function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function parseHit(row: Record<string, unknown>): LocalSearchHit | null {
  const entity_type = asText(row.entity_type);
  const entity_id = asText(row.entity_id);
  const title = asText(row.title);
  if (!entity_id || !title) return null;
  if (entity_type !== 'athlete' && entity_type !== 'school' && entity_type !== 'booster') return null;
  return {
    entity_type,
    entity_id,
    title,
    subtitle: asText(row.subtitle),
  };
}

function parseHits(rows: unknown): LocalSearchHit[] {
  if (!Array.isArray(rows)) throw new Error('Invalid search response');
  return rows.map(row => {
    const hit = row && typeof row === 'object' ? parseHit(row as Record<string, unknown>) : null;
    if (!hit) throw new Error('Invalid search row');
    return hit;
  });
}

async function fallbackSearch(needle: string, kind: LocalSearchKind, client: typeof supabase): Promise<LocalSearchHit[]> {
  const pattern = orIlike(needle);
  const hits: LocalSearchHit[] = [];

  if (kind === 'all' || kind === 'athlete') {
    const { data, error } = await client
      .from('players')
      .select('id, name, school_name, team')
      .or(`name.ilike.${pattern},school_name.ilike.${pattern}`)
      .limit(20);
    if (error || !Array.isArray(data)) throw new Error('Search is unavailable. Please try again.');
    for (const row of data) {
      const id = asText(row.id);
      const title = asText(row.name);
      if (!id || !title) continue;
      hits.push({
        entity_type: 'athlete',
        entity_id: id,
        title,
        subtitle: asText(row.school_name) || asText(row.team),
      });
    }
  }

  if (kind === 'all' || kind === 'school') {
    const { data, error } = await client.from('games').select('home_school, away_school, home_team, away_team').limit(80);
    if (error || !Array.isArray(data)) throw new Error('Search is unavailable. Please try again.');
    const seen = new Set<string>();
    if (error || !Array.isArray(data)) throw new Error('Search is unavailable. Please try again.');
    for (const row of data) {
      for (const raw of [row.home_school, row.away_school, row.home_team, row.away_team]) {
        const title = asText(raw);
        const key = title.toLowerCase();
        if (!title || seen.has(key) || !key.includes(likeNeedle(needle).toLowerCase())) continue;
        seen.add(key);
        hits.push({ entity_type: 'school', entity_id: title, title, subtitle: 'High school' });
      }
    }
  }

  if (kind === 'all' || kind === 'booster') {
    const { data, error } = await client
      .from('sponsorships')
      .select('id, business_name, school_team')
      .or(`business_name.ilike.${pattern},school_team.ilike.${pattern}`)
      .limit(20);
    if (error || !Array.isArray(data)) throw new Error('Search is unavailable. Please try again.');
    for (const row of data) {
      const id = asText(row.id);
      const title = asText(row.business_name);
      if (!id || !title) continue;
      hits.push({
        entity_type: 'booster',
        entity_id: id,
        title,
        subtitle: asText(row.school_team),
      });
    }
  }

  return hits;
}

/**
 * @purpose Search athletes, schools and boosters for the Local results drawer.
 * @param needle Trimmed search text (callers skip one-character queries).
 * @param kind Segment chip: `all` / `athlete` / `school` / `booster`.
 * @returns Hits from a successful read; throws a fixed safe error for refused, failed or malformed reads.
 *   An older database without this RPC can use the same bounded legacy table reads.
 */
export async function searchLocalEntities(needle: string, kind: LocalSearchKind, client = supabase): Promise<LocalSearchHit[]> {
  const safe = likeNeedle(needle);
  if (safe.length < 2) return [];
  try {
    const rpc = await untypedRpc('search_local_entities', { search_query: safe, entity_kind: kind }, client);
    if (!rpc.error) {
      if (!Array.isArray(rpc.data)) throw new Error('Invalid search response');
      return parseHits(rpc.data);
    }
    // A denied/network read is not permission to issue broader legacy table reads.
    if (!isMissingFunction(rpc.error)) throw new Error('Search refused');
    return await fallbackSearch(safe, kind, client);
  } catch {
    throw new Error('Search is unavailable. Please try again.');
  }
}
