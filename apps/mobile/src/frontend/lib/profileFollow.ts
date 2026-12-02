/** Any-account Crew contracts: current-account RPC clients, bounded visible counts and candidate-only feed projection.
 * No raw edge reads, graph analytics, saved queries or private-photo recovery. */
import { isMissingFunction } from '@/lib/dbErrors';
import { untypedRpc } from '@/lib/rpc';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type ProfileFollowSummary = { status: 'ready' | 'private' | 'unavailable'; followersCount: number | null; followingCount: number | null; following: boolean | null; followersCapped: boolean; followingCapped: boolean };
export type CrewProfile = { id: string; playerId: string | null; name: string; username: string | null; avatarUrl: string | null; bio: string | null };
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const listeners = new Set<(userId: string) => void>();
/** @purpose Ephemeral successful-follow invalidation; no persisted identity or behavior history. */
export function subscribeProfileFollowChanges(listener: (userId: string) => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
/** @purpose Refresh only this actor's mounted Crew/feed after a confirmed current-account write. */
export function notifyProfileFollowChanged(userId: string): void { for (const listener of listeners) {
  // A stale observer must never turn a confirmed server write into a failed save.
  try { listener(userId); } catch { /* Observers own their recovery; the write remains confirmed. */ }
 } }
class ProfileFollowError extends Error {
 readonly code: string;
 constructor(missing: boolean, message: string) { super(message); this.code = missing ? 'crew.profile_unavailable' : 'crew.profile_failed'; }
}
const failure = (missing = false) => new ProfileFollowError(missing, missing ? 'Crew is not available yet. Please try again later.' : 'Could not load or update Crew. Please retry.');
function summary(raw: unknown): ProfileFollowSummary {
 if (!raw || typeof raw !== 'object') throw failure();
 const row = raw as Record<string, unknown>;
 const count = (value: unknown) => value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 5000);
 if (!['ready','private','unavailable'].includes(String(row.status)) || !count(row.followers_count) || !count(row.following_count)
   || (row.following !== null && typeof row.following !== 'boolean') || typeof row.followers_capped !== 'boolean' || typeof row.following_capped !== 'boolean') throw failure();
 return {status: row.status as ProfileFollowSummary['status'], followersCount: row.followers_count as number|null, followingCount: row.following_count as number|null, following: row.following as boolean|null, followersCapped: row.followers_capped, followingCapped: row.following_capped};
}
async function request(name: string, args: Record<string, unknown>, client: typeof supabase): Promise<unknown> {
 if (!isSupabaseConfigured) throw failure(true);
 const {data,error}=await untypedRpc<unknown>(name,args,client);
 if (error) throw failure(isMissingFunction(error));
 return data;
}
/** @purpose Counts share directory privacy and population; unknown is never zero. */
export async function fetchProfileFollow(profileId: string, client = supabase): Promise<ProfileFollowSummary> {
 if (!uuid(profileId)) throw failure();
 return summary(await request('get_profile_follow_summary',{target_profile_id:profileId},client));
}
/** @purpose Set desired following once; the server determines actor and target eligibility. */
export async function setProfileFollow(profileId: string, desired: boolean, client = supabase): Promise<ProfileFollowSummary> {
 if (!uuid(profileId) || typeof desired !== 'boolean') throw failure();
 return summary(await request('set_profile_follow',{target_profile_id:profileId,desired},client));
}
/** @purpose Match at most200 already-loaded posts to explicit followed authors, without returning graph identities. */
export async function fetchCrewFeedReelIds(ids: string[], client = supabase): Promise<string[]> {
 const candidates=[...new Set(ids.filter(uuid))].slice(0,200);
 if (!candidates.length) return [];
 const raw=await request('get_my_crew_feed_reel_ids',{reel_ids:candidates},client);
 if (!Array.isArray(raw) || raw.length>candidates.length || raw.some(id => !uuid(id) || !candidates.includes(id)) || new Set(raw).size!==raw.length) throw failure();
 return raw as string[];
}
/** @purpose Load one exact privacy-projected account for Crew navigation; no legacy raw-profile fallback. */
export async function fetchCrewProfile(profileId: string, client = supabase): Promise<CrewProfile|null> {
 if (!uuid(profileId)) throw new Error('This profile is unavailable.');
 const raw=await request('get_public_profiles',{profile_ids:[profileId],player_ids:null,handle:null},client);
 if (!Array.isArray(raw) || raw.length>1) throw new Error('Could not load this profile.');
 if (!raw.length) return null;
 const row=raw[0] as Record<string,unknown>;
 if (!row || row.id!==profileId || (row.player_id!==null && !uuid(row.player_id)) || (row.full_name!==null && typeof row.full_name!=='string')) throw new Error('Could not load this profile.');
 return {id:profileId,playerId:row.player_id as string|null,name:(typeof row.full_name==='string' ? row.full_name.trim() : '') || (typeof row.username==='string' ? row.username.trim() : '') || 'Ala member',username:typeof row.username==='string' ? row.username : null,avatarUrl:typeof row.avatar_url==='string' ? row.avatar_url : null,bio:typeof row.bio==='string' ? row.bio : null};
}
