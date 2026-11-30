/** PORT-01: the cheer vote call and its older-database fallback live in one lib module. Synthetic data. */
const mockRpc = jest.fn();
const mockRead = jest.fn();
const mockEq = jest.fn(() => ({ maybeSingle: mockRead }));
const mockFrom = jest.fn((..._args: unknown[]) => ({ select: () => ({ eq: mockEq }) }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { from: (...args: unknown[]) => mockFrom(...args), rpc: (...args: unknown[]) => mockRpc(...args) } }));

import { castCheerVote, fetchCheerPollRow } from '@/lib/cheerPoll';

beforeEach(() => { mockRpc.mockReset(); mockRead.mockReset(); mockEq.mockClear(); mockFrom.mockClear(); });

it('sends the team names, and retries without them on an older database', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'function cast_cheer_vote(home_name) does not exist' } })
    .mockResolvedValueOnce({ data: { home_votes: 3 }, error: null });
  const result = await castCheerVote({ slug: 'g1', side: 'home', previousSide: null, homeName: 'Hawks', awayName: 'Owls' });
  expect(mockRpc).toHaveBeenNthCalledWith(1, 'cast_cheer_vote', { poll_slug: 'g1', side: 'home', previous_side: null, home_name: 'Hawks', away_name: 'Owls' });
  expect(mockRpc).toHaveBeenNthCalledWith(2, 'cast_cheer_vote', { poll_slug: 'g1', side: 'home', previous_side: null });
  expect(result).toEqual({ data: { home_votes: 3 }, error: null });
});

it('makes one call when the first succeeds', async () => {
  mockRpc.mockResolvedValueOnce({ data: { home_votes: 1 }, error: null });
  await castCheerVote({ slug: 'g1', side: 'away', previousSide: 'home' });
  expect(mockRpc).toHaveBeenCalledTimes(1);
});

// A legacy signature fallback must never replay permission refusals, throttling, or uncertain network writes.
it.each([
  { code: '42501', message: 'Permission denied' },
  { code: '57014', message: 'Statement timeout' },
  { message: 'Network request failed' },
])('does not retry an ordinary vote failure: $message', async error => {
  mockRpc.mockResolvedValueOnce({ data: null, error });
  expect(await castCheerVote({ slug: 'g1', side: 'home', previousSide: null })).toEqual({ data: null, error });
  expect(mockRpc).toHaveBeenCalledTimes(1);
});
it.each(['PGRST202', '42883'])('supports the recognized missing-signature code %s', async code => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { code } }).mockResolvedValueOnce({ data: { home_votes: 0, away_votes: 0 }, error: null });
  await castCheerVote({ slug: 'g1', side: 'home', previousSide: null });
  expect(mockRpc).toHaveBeenCalledTimes(2);
});
it('distinguishes genuine absence from a failed read and uses the originating client', async () => {
  mockRead.mockResolvedValueOnce({ data: null, error: null });
  expect(await fetchCheerPollRow('g1')).toBeNull();
  const error = { code: '42501', message: 'Denied' };
  mockRead.mockResolvedValueOnce({ data: null, error });
  await expect(fetchCheerPollRow('g1')).rejects.toEqual(error);
  const read = jest.fn(async () => ({ data: { slug: 'g2', home_votes: 0, away_votes: 0 }, error: null }));
  const client = { from: jest.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle: read }) }) })) };
  expect(await fetchCheerPollRow('g2', client as unknown as Parameters<typeof fetchCheerPollRow>[1])).toMatchObject({ slug: 'g2', home_votes: 0 });
  expect(client.from).toHaveBeenCalledWith('cheer_polls');
  expect(mockEq).toHaveBeenCalledWith('slug', 'g1');
});
