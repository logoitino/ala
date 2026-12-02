/** Search never reuses stale results or restores cleared history during hydration. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useLocalSearch, useRecentLocalSearches } from '@/hooks/useLocalSearch';
import type { LocalSearchHit } from '@/types/database';
const mockSearch = jest.fn();
let mockUser = 'account-a';
let mockActorCurrent = true;
const mockClientFactory = jest.fn(async (): Promise<unknown> => ({}));
const mockGuard = () => true;
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUser }, isGuest: false, isSessionCurrent: mockGuard }) }));
jest.mock('@/services/OfflineQueue', () => ({ offlineQueue: { captureActor: () => { const owner = mockUser; return { userId: owner, isCurrent: () => owner === mockUser && mockActorCurrent }; } } }));
jest.mock('@/lib/offlineActor', () => ({ createOfflineActorClient: () => mockClientFactory() }));
jest.mock('@/lib/localSearch', () => ({ searchLocalEntities: (...args: unknown[]) => mockSearch(...args) }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true }));
beforeEach(() => { mockSearch.mockReset(); mockUser = 'account-a'; mockActorCurrent = true; mockClientFactory.mockReset().mockResolvedValue({}); });
it.each(['', 'a'])('refuses an issued old result after query becomes %j', async (short) => {
  let release!: (rows: unknown[]) => void;
  mockSearch.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
  const { result, rerender } = await renderHook(({query}: { query: string }) => useLocalSearch(query, 'all'), { initialProps: {query:'Kaleo'} });
  await waitFor(() => expect(mockSearch).toHaveBeenCalled());
  await rerender({ query: short });
  await act(async () => release([{ id:'old', label:'Kaleo', kind:'athlete' }]));
  expect(result.current.hits).toEqual([]);
  expect(result.current.loading).toBe(false);
});
it('settles a thrown reader without leaving the drawer loading', async () => {
  mockSearch.mockRejectedValue(new Error('Network unavailable'));
  const { result } = await renderHook(() => useLocalSearch('Kaleo', 'all'));
  await waitFor(() => expect(mockSearch).toHaveBeenCalled());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.hits).toEqual([]);
});

it('hides settled rows immediately when switching filters and replaces them when the new read settles', async () => {
  const athlete: LocalSearchHit = { entity_type: 'athlete', entity_id: 'a1', title: 'Kaleo', subtitle: '' };
  const school: LocalSearchHit = { entity_type: 'school', entity_id: 's1', title: 'Kaleo Academy', subtitle: '' };
  mockSearch.mockResolvedValueOnce([athlete]).mockResolvedValueOnce([school]);
  const { result, rerender } = await renderHook(
    ({ kind }: { kind: 'athlete' | 'school' }) => useLocalSearch('  Kaleo  ', kind),
    { initialProps: { kind: 'athlete' } },
  );
  await waitFor(() => expect(result.current.hits).toEqual([athlete]));
  await rerender({ kind: 'school' });
  expect(result.current).toMatchObject({ hits: [], loading: true });
  await waitFor(() => expect(result.current).toMatchObject({ hits: [school], loading: false }));
  expect(mockSearch).toHaveBeenLastCalledWith('Kaleo', 'school', expect.anything());
});

it('shares recent history across drawers and ignores history that loads after Clear all', async () => {
  let release!: (raw: string) => void;
  jest.mocked(AsyncStorage.getItem).mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
  const home = await renderHook(useRecentLocalSearches);
  const local = await renderHook(useRecentLocalSearches);
  expect(AsyncStorage.getItem).toHaveBeenCalledTimes(1);

  const pending = home.result.current.remember('Outdated');
  await act(async () => { await local.result.current.clearRecent(); release('["Earlier search"]'); await pending; });
  expect(home.result.current.recent).toEqual([]);
  expect(local.result.current.recent).toEqual([]);

  await act(async () => {
    await home.result.current.remember('Kaleo');
    await local.result.current.remember('Kahuku');
    await local.result.current.remember('  kaleo  ');
  });
  expect(home.result.current.recent).toEqual(['kaleo', 'Kahuku']);
  expect(local.result.current.recent).toEqual(['kaleo', 'Kahuku']);
  expect(AsyncStorage.setItem).toHaveBeenLastCalledWith('tapuai.localSearchRecent', '["kaleo","Kahuku"]');
});


it('keeps a failed search distinct from an empty success and retries the current query', async () => {
  mockSearch.mockRejectedValueOnce(new Error('Private backend detail')).mockResolvedValueOnce([]);
  const { result } = await renderHook(() => useLocalSearch('Kaleo', 'athlete'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.error).toBe('Search is unavailable. Please try again.');
  await act(async () => result.current.retry());
  await waitFor(() => expect(mockSearch).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(result.current.error).toBeNull());
  expect(result.current.hits).toEqual([]);
});

it('discards a delayed search when the account changes with the same query', async () => {
  let release!: (rows: LocalSearchHit[]) => void;
  mockSearch.mockImplementationOnce(() => new Promise(resolve => { release = resolve; })).mockResolvedValueOnce([]);
  const view = await renderHook(() => useLocalSearch('Kaleo', 'athlete'));
  await waitFor(() => expect(mockSearch).toHaveBeenCalledTimes(1));
  mockUser = 'account-b';
  await view.rerender({});
  await waitFor(() => expect(mockSearch).toHaveBeenCalledTimes(2));
  await act(async () => release([{ entity_type: 'athlete', entity_id: 'old', title: 'Outgoing account match', subtitle: '' }]));
  expect(view.result.current.hits).toEqual([]);
});


it.each(['client', 'response'])('settles an invalid actor at the %s checkpoint with retry rather than endless loading', async checkpoint => {
  let release!: (value: unknown) => void;
  const delayed = new Promise(resolve => { release = resolve; });
  if (checkpoint === 'client') mockClientFactory.mockReturnValueOnce(delayed);
  else mockSearch.mockReturnValueOnce(delayed);
  const { result } = await renderHook(() => useLocalSearch('Kaleo', 'athlete'));
  await waitFor(() => expect(checkpoint === 'client' ? mockClientFactory : mockSearch).toHaveBeenCalledTimes(1));
  mockActorCurrent = false;
  await act(async () => release(checkpoint === 'client' ? {} : []));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.error).toBe('Search is unavailable. Please try again.');
  if (checkpoint === 'client') expect(mockSearch).not.toHaveBeenCalled();
});
