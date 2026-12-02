/** A feed read started before a caption save must not undo the confirmed editor result. */
import { act, renderHook } from '@testing-library/react-native';
import { useReels } from '@/hooks/useReels';
import { fetchReels } from '@/lib/reels';
import { saveReelDescription } from '@/lib/postCaptions';
import { untypedRpc } from '@/lib/rpc';
import type { ReelWithPlayer } from '@/types/database';

jest.mock('@/lib/reels', () => ({ fetchReels: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true }));
jest.mock('@/lib/offlineActor', () => ({
  assertCurrent: () => {},
  createOfflineActorClient: async () => ({}),
  isOfflineActorChanged: () => false,
}));
jest.mock('@/lib/rpc', () => ({ untypedRpc: jest.fn() }));

const fetch = jest.mocked(fetchReels);
const rpc = jest.mocked(untypedRpc);
const row = { id: 'reel', uploaded_by: 'author', title: 'Old caption', seki_count: 1 } as ReelWithPlayer;
const actor = { userId: 'account', profileId: 'author', isCurrent: () => true };

function deferredRows() {
  let resolve!: (rows: ReelWithPlayer[]) => void;
  const promise = new Promise<ReelWithPlayer[]>(finish => { resolve = finish; });
  return { promise, resolve };
}

beforeEach(() => { fetch.mockReset(); rpc.mockReset(); });

it('loads member clips after a disabled guest screen becomes a signed-in session', async () => {
  fetch.mockResolvedValue([row]);
  const { result, rerender } = await renderHook(({ enabled, scopeKey }: { enabled: boolean; scopeKey: string }) => useReels({ enabled, scopeKey }),
    { initialProps: { enabled: false, scopeKey: 'guest' } });
  expect(fetch).not.toHaveBeenCalled();
  expect(result.current.reels).toEqual([]);
  await rerender({ enabled: true, scopeKey: 'member' });
  expect(result.current.reels).toEqual([row]);
});

it('hides outgoing clips and ignores their late read after an account switch', async () => {
  fetch.mockResolvedValueOnce([row]);
  const { result, rerender } = await renderHook(({ scopeKey }: { scopeKey: string }) => useReels({ scopeKey }),
    { initialProps: { scopeKey: 'account-a' } });
  const outgoing = deferredRows();
  const incoming = deferredRows();
  fetch.mockReturnValueOnce(outgoing.promise).mockReturnValueOnce(incoming.promise);
  const oldRefresh = result.current.refresh;
  const oldSetReels = result.current.setReels;
  await act(async () => { void oldRefresh(); });
  await rerender({ scopeKey: 'account-b' });
  expect(result.current.reels).toEqual([]);
  expect(result.current.loading).toBe(true);
  await act(async () => { oldSetReels([row]); outgoing.resolve([row]); });
  expect(result.current.reels).toEqual([]);
  await act(async () => incoming.resolve([{ ...row, id: 'incoming' }]));
  expect(result.current.reels[0].id).toBe('incoming');
  await act(async () => { await oldRefresh(); });
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('clears clips on sign-out and cannot restart a member read from an old callback', async () => {
  fetch.mockResolvedValue([row]);
  const { result, rerender } = await renderHook(({ enabled }: { enabled: boolean }) => useReels({ enabled }),
    { initialProps: { enabled: true } });
  const refresh = result.current.refresh;
  await rerender({ enabled: false });
  expect(result.current.reels).toEqual([]);
  expect(result.current.loading).toBe(false);
  await act(async () => { await refresh(); });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('keeps loaded videos during a temporary refresh failure', async () => {
  fetch.mockResolvedValueOnce([row]).mockRejectedValueOnce(new Error('Offline'));
  const { result } = await renderHook(() => useReels());
  await act(async () => { await result.current.refresh(); });
  expect(result.current.reels).toEqual([row]);
  expect(result.current.error).toBe('Offline');
  expect(result.current.loading).toBe(false);
});

it('ignores a late outgoing error while the incoming videos load', async () => {
  let reject!: (error: Error) => void;
  fetch.mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; })).mockResolvedValueOnce([row]);
  const { result, rerender } = await renderHook(({ scopeKey }: { scopeKey: string }) => useReels({ scopeKey }),
    { initialProps: { scopeKey: 'outgoing' } });
  await rerender({ scopeKey: 'incoming' });
  await act(async () => { reject(new Error('Old session failed')); });
  expect(result.current.reels).toEqual([row]);
  expect(result.current.error).toBeNull();
  expect(result.current.loading).toBe(false);
});

it('preserves the saved caption when an older refresh returns fresh reaction counts', async () => {
  fetch.mockResolvedValueOnce([row]);
  const { result } = await renderHook(() => useReels());
  const older = deferredRows();
  fetch.mockReturnValueOnce(older.promise);
  await act(async () => { void result.current.refresh(); });
  rpc.mockResolvedValueOnce({ data: { id: row.id, caption: 'New caption' }, error: null });
  await act(async () => { await saveReelDescription(actor, row.id, row.title, 'New caption'); });
  expect(result.current.reels[0].title).toBe('New caption');

  await act(async () => older.resolve([{ ...row, seki_count: 12 }]));
  expect(result.current.reels[0]).toMatchObject({ title: 'New caption', seki_count: 12 });

  fetch.mockResolvedValueOnce([{ ...row, title: 'Changed elsewhere' }]);
  await act(async () => { await result.current.refresh(); });
  expect(result.current.reels[0].title).toBe('Changed elsewhere');
});

it('ignores an older refresh after a newer refresh has removed the row', async () => {
  fetch.mockResolvedValueOnce([row]);
  const { result } = await renderHook(() => useReels());
  const older = deferredRows();
  fetch.mockReturnValueOnce(older.promise).mockResolvedValueOnce([]);
  await act(async () => { void result.current.refresh(); });
  await act(async () => { await result.current.refresh(); });
  expect(result.current.loading).toBe(false);
  await act(async () => older.resolve([row]));
  expect(result.current.reels).toEqual([]);
});

it('does not carry a confirmed caption onto a row flagged while the refresh was pending', async () => {
  fetch.mockResolvedValueOnce([row]);
  const { result } = await renderHook(() => useReels());
  const pending = deferredRows();
  fetch.mockReturnValueOnce(pending.promise);
  await act(async () => { void result.current.refresh(); });
  rpc.mockResolvedValueOnce({ data: { id: row.id, caption: 'New caption' }, error: null });
  await act(async () => { await saveReelDescription(actor, row.id, row.title, 'New caption'); });

  await act(async () => pending.resolve([{ ...row, is_flagged: true }]));
  expect(result.current.reels[0]).toMatchObject({ title: row.title, is_flagged: true });
});
