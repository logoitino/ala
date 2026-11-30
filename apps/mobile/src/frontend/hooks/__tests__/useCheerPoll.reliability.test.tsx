/** Poll source identity, real-zero totals and rejected/queued votes remain honest across account and poll changes. */
import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCheerPoll } from '@/hooks/useCheerPoll';
import { castCheerVote, fetchCheerPollRow, subscribeCheerPoll } from '@/lib/cheerPoll';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
let mockUserId: string | null = A;
let mockGuard = () => true;
let mockActorId: string | null = A;
let mockActorEpoch = 0;
let mockOnline = true;
let mockConnected: boolean | undefined;
const mockEnqueue = jest.fn(async (..._args: unknown[]): Promise<void> => undefined);
const mockSnapshot = jest.fn(async () => []);
const mockActorClient = jest.fn(async (..._args: unknown[]) => ({}));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: mockUserId ? { id: mockUserId } : null, isGuest: !mockUserId, isSessionCurrent: mockGuard }) }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: {} }));
jest.mock('@/lib/adminCatalog', () => ({ fetchActiveCheerPollCards: jest.fn(async () => []) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('@/lib/cheerPoll', () => ({ fetchCheerPollRow: jest.fn(), subscribeCheerPoll: jest.fn(() => jest.fn()), castCheerVote: jest.fn() }));
jest.mock('@/lib/offlineActor', () => ({ createOfflineActorClient: (...args: unknown[]) => mockActorClient(...args), isOfflineActorChanged: () => false }));
jest.mock('@/services/OfflineQueue', () => ({
  offlineQueue: {
    captureActor: (expected?: string) => {
      const userId = mockActorId, epoch = mockActorEpoch;
      return userId && (!expected || expected === userId) ? { userId, isCurrent: () => mockActorId === userId && mockActorEpoch === epoch } : null;
    },
    isOnline: async () => mockOnline,
    getIsConnected: () => mockConnected ?? mockOnline,
    enqueue: (...args: unknown[]) => mockEnqueue(...args),
    snapshot: () => mockSnapshot(),
  },
  shouldQueueOffline: (error: { message?: string } | null, connected: boolean) => !connected || /network|offline/i.test(error?.message ?? ''),
}));

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const row = (slug = 'poll', home = 5, away = 2) => ({ slug, home_label: 'Home', away_label: 'Away', home_votes: home, away_votes: away });
beforeEach(async () => {
  await AsyncStorage.clear(); jest.clearAllMocks();
  mockUserId = A; mockActorId = A; mockActorEpoch++; mockGuard = () => true; mockOnline = true; mockConnected = undefined;
  mockEnqueue.mockReset().mockResolvedValue(undefined); mockSnapshot.mockReset().mockResolvedValue([]);
  jest.mocked(fetchCheerPollRow).mockReset().mockResolvedValue(row());
  jest.mocked(castCheerVote).mockReset().mockResolvedValue({ data: { home_votes: 6, away_votes: 2 }, error: null });
});

it('never invents rivalry votes while loading or when a genuine poll row is missing', async () => {
  const pending = deferred<Record<string, unknown> | null>();
  jest.mocked(fetchCheerPollRow).mockReturnValueOnce(pending.promise);
  const { result } = await renderHook(() => useCheerPoll('westlake-lone-peak', 'Home', 'Away'));
  expect(result.current.status).toBe('loading');
  expect(result.current.poll.home_votes).toBe(0); expect(result.current.poll.away_votes).toBe(0);
  await act(async () => pending.resolve(null));
  expect(result.current.status).toBe('missing'); expect(result.current.poll.home_votes).toBe(0);
});

it('keeps source errors distinct from empty rows and retries to a real zero-count poll', async () => {
  jest.mocked(fetchCheerPollRow).mockRejectedValueOnce(new Error('private provider detail'));
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('unavailable'));
  expect(result.current.error).not.toContain('private provider');
  jest.mocked(fetchCheerPollRow).mockResolvedValueOnce(row('poll', 0, 0));
  await act(async () => { await result.current.refresh(); });
  expect(result.current.status).toBe('ready');
  expect(result.current.poll.home_votes).toBe(0); expect(result.current.poll.away_votes).toBe(0);
});

it('masks outgoing counts and ignores old reads/subscriptions after a poll changes', async () => {
  const first = deferred<Record<string, unknown> | null>(), next = deferred<Record<string, unknown> | null>();
  jest.mocked(fetchCheerPollRow).mockReturnValueOnce(first.promise).mockReturnValueOnce(next.promise);
  const { result, rerender } = await renderHook(({ slug }: { slug: string }) => useCheerPoll(slug, 'Home', 'Away'), { initialProps: { slug: 'old' } });
  const callback = jest.mocked(subscribeCheerPoll).mock.calls[0][1];
  await rerender({ slug: 'new' });
  await act(async () => { first.resolve(row('old', 124, 98)); callback(row('old', 100, 200)); });
  expect(result.current.status).toBe('loading'); expect(result.current.poll.slug).toBe('new'); expect(result.current.poll.home_votes).toBe(0);
  await act(async () => next.resolve(row('new', 3, 0)));
  expect(result.current.poll.home_votes).toBe(3); expect(result.current.poll.away_votes).toBe(0);
});

it('resets counts, selection and callbacks for a new account or same-ID session guard', async () => {
  await AsyncStorage.setItem(`tapuai.cheerVote.${A}.poll`, 'home');
  const { result, rerender } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  const oldVote = result.current.vote, oldSubscription = jest.mocked(subscribeCheerPoll).mock.calls[0][1];
  const next = deferred<Record<string, unknown> | null>(); jest.mocked(fetchCheerPollRow).mockReturnValueOnce(next.promise);
  mockUserId = B; mockActorId = B; mockActorEpoch++; mockGuard = () => true;
  await rerender({});
  expect(result.current.poll.home_votes).toBe(0); expect(result.current.myVote).toBeNull();
  await act(async () => { oldSubscription(row('poll', 99, 99)); expect(await oldVote('away')).toBe(false); });
  expect(castCheerVote).not.toHaveBeenCalled();
  await act(async () => next.resolve(row('poll', 0, 7)));
  const held = result.current.vote; mockActorEpoch++; mockGuard = () => true;
  await rerender({}); await act(async () => { expect(await held('home')).toBe(false); });
  expect(castCheerVote).not.toHaveBeenCalled();
});

it('rejects an online vote without changing totals, selected side or the stored choice', async () => {
  await AsyncStorage.setItem(`tapuai.cheerVote.${A}.poll`, 'away');
  jest.mocked(castCheerVote).mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Permission denied' } });
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  const confirmed = jest.fn();
  await act(async () => { expect(await result.current.vote('home', confirmed)).toBe(false); });
  expect(result.current.poll.home_votes).toBe(5); expect(result.current.poll.away_votes).toBe(2);
  expect(result.current.myVote).toBe('away'); expect(result.current.voteBusy).toBe(false);
  expect(result.current.voteError).toBeTruthy(); expect(confirmed).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(`tapuai.cheerVote.${A}.poll`)).toBe('away'); expect(mockEnqueue).not.toHaveBeenCalled();
});

it('confirms genuine zero totals rather than retaining the previous nonzero value', async () => {
  await AsyncStorage.setItem(`tapuai.cheerVote.${A}.poll`, 'home');
  jest.mocked(castCheerVote).mockResolvedValueOnce({ data: { home_votes: 0, away_votes: 8 }, error: null });
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  const confirmed = jest.fn();
  await act(async () => { expect(await result.current.vote('away', confirmed)).toBe(true); });
  expect(result.current.poll.home_votes).toBe(0); expect(result.current.poll.away_votes).toBe(8);
  expect(result.current.myVote).toBe('away'); expect(confirmed).toHaveBeenCalledTimes(1);
});

it('allows one in-flight vote and ignores a late old read when the vote is confirmed', async () => {
  const read = deferred<Record<string, unknown> | null>(), write = deferred<Awaited<ReturnType<typeof castCheerVote>>>();
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  jest.mocked(fetchCheerPollRow).mockReturnValueOnce(read.promise); jest.mocked(castCheerVote).mockReturnValueOnce(write.promise);
  let refreshing!: Promise<void>, voting!: Promise<boolean>;
  await act(async () => { refreshing = result.current.refresh(); voting = result.current.vote('home'); });
  expect(result.current.voteBusy).toBe(true);
  await act(async () => { expect(await result.current.vote('away')).toBe(false); });
  expect(castCheerVote).toHaveBeenCalledTimes(1);
  await act(async () => { write.resolve({ data: { home_votes: 6, away_votes: 0 }, error: null }); await voting; read.resolve(row('poll', 1, 1)); await refreshing; });
  expect(result.current.poll.home_votes).toBe(6); expect(result.current.poll.away_votes).toBe(0);
});

it('queues offline intent without inventing public votes or celebrating a server confirmation', async () => {
  mockOnline = false;
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  const confirmed = jest.fn();
  await act(async () => { expect(await result.current.vote('home', confirmed)).toBe(true); });
  expect(result.current.poll.home_votes).toBe(5); expect(result.current.myVote).toBe('home'); expect(result.current.queued).toBe(true);
  expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({ type: 'cheer_vote', slug: 'poll', side: 'home' }), expect.objectContaining({ userId: A }));
  expect(confirmed).not.toHaveBeenCalled(); expect(castCheerVote).not.toHaveBeenCalled();
});

it('does not remember a vote when the offline queue fails to save it', async () => {
  mockOnline = false; mockEnqueue.mockRejectedValueOnce(new Error('local storage failure'));
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  await act(async () => { expect(await result.current.vote('home')).toBe(false); });
  expect(result.current.myVote).toBeNull(); expect(result.current.queued).toBe(false); expect(result.current.voteError).toBeTruthy();
  expect(await AsyncStorage.getItem(`tapuai.cheerVote.${A}.poll`)).toBeNull();
});

it('ignores late vote responses after the account changes and never writes the new account cache', async () => {
  const response = deferred<Awaited<ReturnType<typeof castCheerVote>>>(); jest.mocked(castCheerVote).mockReturnValueOnce(response.promise);
  const { result, rerender } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  let voting!: Promise<boolean>; const confirmed=jest.fn();
  await act(async () => { voting=result.current.vote('home',confirmed); });
  mockUserId=B; mockActorId=B; mockActorEpoch++; mockGuard=()=>true; await rerender({});
  await act(async () => { response.resolve({data:{home_votes:999,away_votes:999},error:null}); expect(await voting).toBe(false); });
  expect(result.current.poll.home_votes).toBe(5); expect(result.current.myVote).toBeNull(); expect(confirmed).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(`tapuai.cheerVote.${B}.poll`)).toBeNull();
});

it('invalidates reads and held handlers when only the poll labels change', async () => {
  const { result, rerender } = await renderHook(({ home }: { home: string }) => useCheerPoll('poll', home, 'Away'), { initialProps: { home: 'Home' } });
  await waitFor(() => expect(result.current.status).toBe('ready'));
  const held = result.current.vote, subscription = jest.mocked(subscribeCheerPoll).mock.calls[0][1];
  const pending = deferred<Record<string, unknown> | null>(); jest.mocked(fetchCheerPollRow).mockReturnValueOnce(pending.promise);
  await rerender({ home: 'Renamed home' });
  expect(result.current.poll.home_label).toBe('Renamed home'); expect(result.current.poll.home_votes).toBe(0);
  await act(async () => { subscription(row('poll', 88, 88)); expect(await held('away')).toBe(false); });
  expect(castCheerVote).not.toHaveBeenCalled();
  await act(async () => pending.resolve(null)); expect(result.current.status).toBe('missing');
});
it.each([
  { home_votes: -1, away_votes: 2 },
  { home_votes: '5', away_votes: 2 },
  { home_votes: 1.5, away_votes: 2 },
])('does not accept malformed counts as a successful vote: %j', async data => {
  jest.mocked(castCheerVote).mockResolvedValueOnce({ data, error: null });
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  await act(async () => { expect(await result.current.vote('home')).toBe(false); });
  expect(result.current.myVote).toBeNull(); expect(result.current.poll.home_votes).toBe(5);
  expect(await AsyncStorage.getItem(`tapuai.cheerVote.${A}.poll`)).toBeNull();
});
it('refuses a held guest intent after its first authorized account has been replaced', async () => {
  mockUserId = null; mockActorId = null;
  const { result, rerender } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  const held = result.current.vote;
  mockUserId = A; mockActorId = A; mockActorEpoch++; mockGuard = () => true; await rerender({});
  mockUserId = B; mockActorId = B; mockActorEpoch++; mockGuard = () => true; await rerender({});
  await act(async () => { expect(await held('home')).toBe(false); });
  expect(castCheerVote).not.toHaveBeenCalled(); expect(mockEnqueue).not.toHaveBeenCalled();
});

it('does not queue a database refusal when connectivity changes after the online request', async () => {
  jest.mocked(castCheerVote).mockImplementationOnce(async () => {
    mockConnected = false;
    return { data: null, error: { code: '42501', message: 'Permission denied' } };
  });
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  await act(async () => { expect(await result.current.vote('home')).toBe(false); });
  expect(mockEnqueue).not.toHaveBeenCalled(); expect(result.current.myVote).toBeNull(); expect(result.current.queued).toBe(false);
});

it.each(['client', 'row'])('settles a current-scope read when its actor expires during the deferred %s', async boundary => {
  const pending = deferred<Record<string, unknown> | null>();
  if (boundary === 'client') mockActorClient.mockReturnValueOnce(pending.promise as Promise<Record<string, unknown>>);
  else jest.mocked(fetchCheerPollRow).mockReturnValueOnce(pending.promise);
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  expect(result.current.status).toBe('loading');
  mockActorEpoch++;
  await act(async () => pending.resolve(boundary === 'client' ? {} : row()));
  expect(result.current.status).toBe('unavailable'); expect(result.current.error).toBeTruthy();
  expect(result.current.poll.home_votes).toBe(0);
});
it('reconciles a held guest confirmation after the first account has rendered and hydrated', async () => {
  mockUserId = null; mockActorId = null;
  const write = deferred<Awaited<ReturnType<typeof castCheerVote>>>(); jest.mocked(castCheerVote).mockReturnValueOnce(write.promise);
  const { result, rerender } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  const held = result.current.vote, confirmed = jest.fn();
  mockActorId = A; mockActorEpoch++;
  let voting!: Promise<boolean>;
  await act(async () => { voting = held('home', confirmed); });
  await waitFor(() => expect(castCheerVote).toHaveBeenCalledTimes(1));
  mockUserId = A; mockGuard = () => true; await rerender({});
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current.voteBusy).toBe(true);
  await act(async () => { expect(await result.current.vote('away')).toBe(false); });
  expect(castCheerVote).toHaveBeenCalledTimes(1);
  await act(async () => { write.resolve({ data: { home_votes: 6, away_votes: 0 }, error: null }); expect(await voting).toBe(true); });
  expect(result.current.myVote).toBe('home'); expect(result.current.voteBusy).toBe(false);
  expect(result.current.poll.home_votes).toBe(6); expect(result.current.poll.away_votes).toBe(0);
  expect(confirmed).toHaveBeenCalledTimes(1);
});
it('does not let first-account reads or hydration undo a guest confirmation', async () => {
  mockUserId = null; mockActorId = null;
  const write = deferred<Awaited<ReturnType<typeof castCheerVote>>>(), read = deferred<Record<string, unknown> | null>(), cache = deferred<string | null>();
  jest.mocked(castCheerVote).mockReturnValueOnce(write.promise);
  const { result, rerender } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  const held = result.current.vote; mockActorId = A; mockActorEpoch++;
  let voting!: Promise<boolean>;
  await act(async () => { voting = held('home'); });
  const cacheSpy = jest.spyOn(AsyncStorage, 'getItem').mockImplementationOnce(() => cache.promise);
  jest.mocked(fetchCheerPollRow).mockReturnValueOnce(read.promise);
  mockUserId = A; mockGuard = () => true; await rerender({});
  await act(async () => { write.resolve({ data: { home_votes: 6, away_votes: 0 }, error: null }); expect(await voting).toBe(true); });
  await act(async () => { read.resolve(row('poll', 1, 1)); cache.resolve(null); });
  expect(result.current.myVote).toBe('home'); expect(result.current.poll.home_votes).toBe(6);
  expect(result.current.status).toBe('ready'); expect(result.current.voteBusy).toBe(false);
  cacheSpy.mockRestore();
});
it('reconciles a held guest queued choice into its first authorized account', async () => {
  mockUserId = null; mockActorId = null; mockOnline = false;
  const queued = deferred<void>(); mockEnqueue.mockReturnValueOnce(queued.promise);
  const { result, rerender } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  const held = result.current.vote; mockActorId = A; mockActorEpoch++;
  let voting!: Promise<boolean>;
  await act(async () => { voting = held('home'); });
  mockUserId = A; mockGuard = () => true; await rerender({});
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current.voteBusy).toBe(true);
  await act(async () => { queued.resolve(); expect(await voting).toBe(true); });
  expect(result.current.myVote).toBe('home'); expect(result.current.queued).toBe(true);
  expect(result.current.voteBusy).toBe(false); expect(result.current.poll.home_votes).toBe(5);
});
it.each([
  Object.assign(new Error('Permission denied'), { code: '42501' }),
  { message: 'Statement timeout', code: '57014' },
])('never queues a thrown coded refusal after connectivity drops: %j', async error => {
  jest.mocked(castCheerVote).mockImplementationOnce(async () => { mockConnected = false; throw error; });
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  await act(async () => { expect(await result.current.vote('home')).toBe(false); });
  expect(mockEnqueue).not.toHaveBeenCalled(); expect(result.current.myVote).toBeNull(); expect(result.current.voteError).toBeTruthy();
});

it('settles busy feedback if the vote actor expires while the same render remains current', async () => {
  const write = deferred<Awaited<ReturnType<typeof castCheerVote>>>(); jest.mocked(castCheerVote).mockReturnValueOnce(write.promise);
  const { result } = await renderHook(() => useCheerPoll('poll', 'Home', 'Away'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  let voting!: Promise<boolean>;
  await act(async () => { voting = result.current.vote('home'); });
  expect(result.current.voteBusy).toBe(true);
  mockActorEpoch++;
  await act(async () => { write.resolve({ data: { home_votes: 999, away_votes: 999 }, error: null }); expect(await voting).toBe(false); });
  expect(result.current.voteBusy).toBe(false); expect(result.current.voteError).toBeTruthy();
  expect(result.current.myVote).toBeNull(); expect(result.current.poll.home_votes).toBe(5);
});
