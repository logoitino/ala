/** Own-gallery queries use canonical profile identity and one originating actor for feed, athlete and Vault reads. */
import { fetchReelsForProfile } from '@/lib/reels';
import type { OfflineActor } from '@/lib/offlineActor';

const profileId = '11111111-1111-4111-8111-111111111111';
const playerId = '22222222-2222-4222-8222-222222222222';
const mockSelect = jest.fn();
const mockFilter = jest.fn();
const mockPlayerRead = jest.fn();
const mockSign = jest.fn();
const mockBind = jest.fn();
let mockCurrent = true;
const actor: OfflineActor = { userId: 'auth-distinct-from-profile', isCurrent: () => mockCurrent };
jest.mock('@/lib/offlineActor', () => ({
  assertCurrent: (value: OfflineActor) => { if (!value.isCurrent()) throw new Error('Account changed'); },
  createOfflineActorClient: (...args: unknown[]) => mockBind(...args),
}));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { from: () => { throw new Error('Mutable global client used'); } } }));
jest.mock('@/lib/mediaStorage', () => ({
  mediaStorage: {},
  createSupabaseMediaStorage: (client: unknown) => ({ sign: (...args: unknown[]) => mockSign(client, ...args) }),
}));

const client = {
  from: (table: string) => ({ select: (columns: string) => {
    if (table === 'players') return { in: (...args: unknown[]) => mockPlayerRead(...args) };
    expect(table).toBe('reels_feed');
    const query = { retry: async () => mockSelect(columns), eq: (...args: unknown[]) => { mockFilter('eq', ...args); return query; },
      or: (...args: unknown[]) => { mockFilter('or', ...args); return query; } };
    return { order: () => query };
  } }),
};
const row = (patch = {}) => ({ id: 'clip', video_url: 'https://video.test/clip.mp4', title: 'Test', player_id: null, uploaded_by: profileId, ...patch });
beforeEach(() => {
  jest.clearAllMocks(); mockCurrent = true;
  mockBind.mockResolvedValue(client);
  mockSelect.mockResolvedValue({ data: [row()], error: null, status: 200 });
  mockPlayerRead.mockResolvedValue({ data: [{ id: playerId, name: 'Tagged athlete' }], error: null });
  mockSign.mockResolvedValue({ data: 'https://video.test/authorized.mp4', error: null });
});

it('finds an untagged upload by profiles.id, independent of its Auth user ID', async () => {
  expect(await fetchReelsForProfile(profileId, undefined, actor)).toHaveLength(1);
  expect(mockFilter).toHaveBeenCalledWith('eq', 'uploaded_by', profileId);
  expect(mockBind).toHaveBeenCalledWith(actor);
});
it('includes own uploads and existing athlete tags in one query without changing their attribution', async () => {
  mockSelect.mockResolvedValue({ data: [row(), row({ id: 'tagged', player_id: playerId, uploaded_by: 'another-profile' })], error: null, status: 200 });
  const rows = await fetchReelsForProfile(profileId, playerId, actor);
  expect(mockFilter).toHaveBeenCalledWith('or', `uploaded_by.eq.${profileId},player_id.eq.${playerId}`);
  expect(rows.map(item => [item.id, item.player_id, item.uploaded_by])).toEqual([['clip', null, profileId], ['tagged', playerId, 'another-profile']]);
});
it('keeps the uploader filter during schema fallback and excludes removed/unpublished stories', async () => {
  mockSelect.mockResolvedValueOnce({ data: null, error: { message: 'column sport missing', code: '42703' }, status: 400 })
    .mockResolvedValueOnce({ data: [row(), row({ id: 'removed', is_removed: true }), row({ id: 'unfinished', video_url: '', media_type: 'photo_story', photo_count: 0 })], error: null, status: 200 });
  expect((await fetchReelsForProfile(profileId, undefined, actor)).map(item => item.id)).toEqual(['clip']);
  expect(mockFilter.mock.calls).toEqual([['eq', 'uploaded_by', profileId], ['eq', 'uploaded_by', profileId]]);
});
it('uses the same captured client for athlete lookup and private playback signing', async () => {
  mockSelect.mockResolvedValue({ data: [row({ player_id: playerId, video_url: 'reelvault:owner/video.mp4' })], error: null, status: 200 });
  const rows = await fetchReelsForProfile(profileId, playerId, actor);
  expect(mockPlayerRead).toHaveBeenCalledWith('id', [playerId]);
  expect(mockSign).toHaveBeenCalledWith(client, 'reel_vault', 'owner/video.mp4', 3600);
  expect(rows[0].video_url).toBe('https://video.test/authorized.mp4');
});
it('stops a stale read before a dependent athlete or playback request', async () => {
  mockSelect.mockImplementationOnce(async () => { mockCurrent = false; return { data: [row({ player_id: playerId })], error: null, status: 200 }; });
  await expect(fetchReelsForProfile(profileId, playerId, actor)).rejects.toThrow('Account changed');
  expect(mockPlayerRead).not.toHaveBeenCalled(); expect(mockSign).not.toHaveBeenCalled();
});
it('does not widen authorization failures or interpolate invalid identities', async () => {
  expect(await fetchReelsForProfile('invalid,uploaded_by.not.is.null', playerId, actor)).toEqual([]);
  expect(mockBind).not.toHaveBeenCalled();
  mockSelect.mockResolvedValueOnce({ data: null, error: { message: 'Denied', code: '42501' }, status: 403 });
  await expect(fetchReelsForProfile(profileId, undefined, actor)).rejects.toThrow('Denied');
  expect(mockSelect).toHaveBeenCalledTimes(1);
});
