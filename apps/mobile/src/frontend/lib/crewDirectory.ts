/** Bounded, privacy-filtered Crew member reads; missing deployment never falls back to raw graph tables. */
import { isMissingFunction } from '@/lib/dbErrors';
import { untypedRpc } from '@/lib/rpc';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type CrewDirection = 'followers' | 'following';
export type CrewSubject = { profileId?: string | null; athleteId?: string | null };
export type CrewMember = { profileId: string | null; playerId: string | null; name: string; username: string | null; avatarUrl: string | null };
export type CrewDirectoryPage = { status: 'ready' | 'private' | 'unavailable'; rows: CrewMember[]; hasMore: boolean };
export const CREW_PAGE_SIZE = 30;
class CrewDirectoryError extends Error {
  constructor(public readonly code: 'crew.directory_unavailable' | 'crew.directory_load_failed', message: string) { super(message); }
}
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

/** @purpose Read one explicit profile/athlete list page with an originating account-bound client. No names or queries are logged. */
export async function fetchCrewDirectory(subject: CrewSubject, direction: CrewDirection, query = '', offset = 0, client = supabase): Promise<CrewDirectoryPage> {
  if (!isSupabaseConfigured || (!uuid(subject.profileId) && !uuid(subject.athleteId))
    || (subject.profileId != null && !uuid(subject.profileId)) || (subject.athleteId != null && !uuid(subject.athleteId))
    || !['followers', 'following'].includes(direction)) throw new CrewDirectoryError('crew.directory_unavailable', 'This Crew is unavailable.');
  const { data, error } = await untypedRpc<unknown>('get_profile_crew_directory', {
    target_profile_id: subject.profileId ?? null, target_athlete_id: subject.athleteId ?? null,
    direction, search_query: Array.from(query.trim()).slice(0, 64).join(''), page_offset: Number.isFinite(offset) ? Math.max(0, Math.min(5000, Math.floor(offset))) : 0, page_size: CREW_PAGE_SIZE,
  }, client);
  if (error) throw new CrewDirectoryError(isMissingFunction(error) ? 'crew.directory_unavailable' : 'crew.directory_load_failed', isMissingFunction(error) ? 'Crew lists are not available yet. Try again later.' : 'Could not load Crew. Check your connection and retry.');
  if (!data || typeof data !== 'object') throw new CrewDirectoryError('crew.directory_load_failed', 'Could not load Crew. Please retry.');
  const value = data as Record<string, unknown>;
  if (!['ready', 'private', 'unavailable'].includes(String(value.status)) || !Array.isArray(value.rows)
    || value.rows.length > CREW_PAGE_SIZE || typeof value.has_more !== 'boolean') throw new CrewDirectoryError('crew.directory_load_failed', 'Could not load Crew. Please retry.');
  // A denied reply can never carry accidental identity rows into a sheet.
  if (value.status !== 'ready') return { status: value.status as 'private' | 'unavailable', rows: [], hasMore: false };
  const rows = value.rows.map((raw): CrewMember => {
    if (!raw || typeof raw !== 'object') throw new CrewDirectoryError('crew.directory_load_failed', 'Could not load Crew. Please retry.');
    const row = raw as Record<string, unknown>;
    if (typeof row.name !== 'string' || !row.name.trim() || (!uuid(row.profile_id) && !uuid(row.player_id))) throw new CrewDirectoryError('crew.directory_load_failed', 'Could not load Crew. Please retry.');
    return { profileId: uuid(row.profile_id) ? row.profile_id : null, playerId: uuid(row.player_id) ? row.player_id : null,
      name: row.name, username: typeof row.username === 'string' ? row.username : null, avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null };
  });
  return { status: 'ready', rows, hasMore: value.has_more };
}
