/** Any-account Crew RPC clients validate counts/visibility/candidates rather than exposing raw graph rows. */
import { fetchProfileFollow, setProfileFollow, fetchCrewFeedReelIds, fetchCrewProfile, subscribeProfileFollowChanges, notifyProfileFollowChanged } from '../profileFollow';
const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
const profileId = '10000000-0000-4000-8000-000000000001';
const reelId = '20000000-0000-4000-8000-000000000001';
const ready = { status: 'ready', followers_count: 2, following_count: 1, following: false, followers_capped: false, following_capped: false };
beforeEach(() => mockRpc.mockReset());
it('keeps private counts unknown and honors the originating client', async () => {
 const client = { rpc: jest.fn(async () => ({data: {...ready, followers_count:null},error:null})) };
 const result=await fetchProfileFollow(profileId,client as never);
 expect(result.followersCount).toBeNull(); expect(result.followingCount).toBe(1);
 expect(mockRpc).not.toHaveBeenCalled();
});
it('writes explicit desired state, validates result and preserves privacy failure', async () => {
 mockRpc.mockResolvedValueOnce({data: {...ready, following:true},error:null});
 expect((await setProfileFollow(profileId,true)).following).toBe(true);
 expect(mockRpc).toHaveBeenCalledWith('set_profile_follow',{target_profile_id:profileId,desired:true});
 mockRpc.mockResolvedValueOnce({data:null,error:{code:'42501'}});
 await expect(setProfileFollow(profileId,true)).rejects.toThrow(/Crew/);
});
it('rejects malformed summary and missing deployment instead of empty counts', async () => {
 mockRpc.mockResolvedValueOnce({data:{...ready,followers_count:-1},error:null});
 await expect(fetchProfileFollow(profileId)).rejects.toThrow(/Crew/);
 mockRpc.mockResolvedValueOnce({data:null,error:{code:'PGRST202'}});
 await expect(fetchProfileFollow(profileId)).rejects.toThrow(/not available/);
});
it('candidate ranking projects only exact requested IDs, no extra graph or user IDs', async () => {
 mockRpc.mockResolvedValueOnce({data:[reelId],error:null});
 expect(await fetchCrewFeedReelIds([reelId,reelId])).toEqual([reelId]);
 expect(mockRpc).toHaveBeenCalledWith('get_my_crew_feed_reel_ids',{reel_ids:[reelId]});
 mockRpc.mockResolvedValueOnce({data:[profileId],error:null});
 await expect(fetchCrewFeedReelIds([reelId])).rejects.toThrow(/Crew/);
});
it('empty candidates make no request and foreign profile results fail closed', async () => {
 expect(await fetchCrewFeedReelIds([])).toEqual([]);expect(mockRpc).not.toHaveBeenCalled();
 mockRpc.mockResolvedValueOnce({data:[{id:reelId,full_name:'Wrong account'}],error:null});
 await expect(fetchCrewProfile(profileId)).rejects.toThrow(/profile/);
});

it('opens a visible account with a username when its public full name is null', async () => {
 mockRpc.mockResolvedValueOnce({data:[{id:profileId,player_id:reelId,full_name:null,username:'mele',avatar_url:null,bio:null}],error:null});
 expect(await fetchCrewProfile(profileId)).toEqual({id:profileId,playerId:reelId,name:'mele',username:'mele',avatarUrl:null,bio:null});
});

it('isolates local observer failures and releases listeners without recording behavior', () => {
 const bad=subscribeProfileFollowChanges(() => {throw new Error('observer');});
 const callback=jest.fn();const good=subscribeProfileFollowChanges(callback);
 expect(() => notifyProfileFollowChanged('actor')).not.toThrow();expect(callback).toHaveBeenCalledWith('actor');
 bad();good();callback.mockClear();notifyProfileFollowChanged('actor');expect(callback).not.toHaveBeenCalled();
});
