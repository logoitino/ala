/** Crew directory reads stay bounded and never broaden to raw graph tables on deployment failures. */
import { fetchCrewDirectory } from '../crewDirectory';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
const subject = { profileId: '6d7e7027-ec87-4794-a6b2-7c05b1af1d23' };
const player = '11382ddd-f7ba-4861-a5e8-1a91fb5b8ac1';
beforeEach(() => mockRpc.mockReset());

it('clamps reads and projects only public member fields', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'ready', rows: [{ profile_id: subject.profileId, player_id: player, name: 'Ana', username: 'ana', avatar_url: null, email: 'must-not-escape', user_id: 'must-not-escape' }], has_more: true }, error: null });
  const page = await fetchCrewDirectory(subject, 'following', 'x'.repeat(150), 0);
  expect(mockRpc).toHaveBeenCalledWith('get_profile_crew_directory', expect.objectContaining({ target_profile_id: subject.profileId, direction: 'following', search_query: 'x'.repeat(64), page_size: 30, page_offset: 0 }));
  expect(page.rows).toEqual([{ profileId: subject.profileId, playerId: player, name: 'Ana', username: 'ana', avatarUrl: null }]);
  expect(page.hasMore).toBe(true);
});

it('keeps privacy denial separate from a real empty list', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'private', rows: [], has_more: false }, error: null });
  expect((await fetchCrewDirectory(subject, 'followers')).status).toBe('private');
});

it('refuses missing deployment, bad subject and malformed replies instead of inventing empty data', async () => {
  await expect(fetchCrewDirectory({ profileId: 'not-an-id' }, 'followers')).rejects.toThrow(/unavailable/i);
  expect(mockRpc).not.toHaveBeenCalled();
  mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
  await expect(fetchCrewDirectory(subject, 'followers')).rejects.toThrow(/not available yet/i);
  mockRpc.mockResolvedValue({ data: { status: 'ready', rows: [{ player_id: player }], has_more: false }, error: null });
  await expect(fetchCrewDirectory(subject, 'followers')).rejects.toThrow(/load Crew/i);
});
