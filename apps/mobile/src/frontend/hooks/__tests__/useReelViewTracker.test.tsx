/** Playback thresholds and optional local signals must reset for a changed account/guard lifetime. */
import { act, renderHook } from '@testing-library/react-native';

import { useReelViewTracker } from '@/hooks/useReelViewTracker';

const mockRecord = jest.fn();
const mockTouch = jest.fn();
let mockUser = 'a', mockGuest = false, mockAnonymous = false;
let mockGuard = () => true;
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUser, is_anonymous: mockAnonymous }, isGuest: mockGuest, isSessionCurrent: mockGuard }) }));
jest.mock('@/services/OfflineQueue', () => ({ offlineQueue: { captureActor: (id: string) => ({ userId: id, isCurrent: () => id === mockUser }) } }));
jest.mock('@/lib/feedPrefs', () => ({ rememberFeedViewTouch: (...args: unknown[]) => mockTouch(...args) }));

jest.mock('@/lib/leaderboards', () => ({
  VIEW_PLAY_MS: 3000,
  recordReelView: (...args: unknown[]) => mockRecord(...args),
}));

const REEL = '22222222-2222-4222-8222-222222222222';
const REEL_2 = '33333333-3333-4333-8333-333333333333';

beforeEach(() => {
  jest.useFakeTimers();
  mockRecord.mockReset();
  mockTouch.mockReset().mockResolvedValue(undefined);
  mockUser = 'a'; mockGuest = false; mockAnonymous = false; mockGuard = () => true;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useReelViewTracker', () => {
  it('records after three seconds of real playback', async () => {
    await renderHook(() => useReelViewTracker(REEL, true, true));
    jest.advanceTimersByTime(2999);
    expect(mockRecord).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(mockRecord).toHaveBeenCalledWith(REEL, true, expect.objectContaining({ userId: 'a', isAnonymous: false }));
  });

  it('does not count a clip swiped past before three seconds', async () => {
    const { rerender } = await renderHook(({ id }: { id: string }) => useReelViewTracker(id, true, true), {
      initialProps: { id: REEL },
    });
    jest.advanceTimersByTime(2500);
    await rerender({ id: REEL_2 });
    jest.advanceTimersByTime(2500);
    expect(mockRecord).not.toHaveBeenCalled();
    jest.advanceTimersByTime(500);
    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(mockRecord).toHaveBeenCalledWith(REEL_2, true, expect.objectContaining({ userId: 'a', isAnonymous: false }));
  });

  it('adds played time across a pause or buffering on the same clip', async () => {
    const { rerender } = await renderHook(
      ({ playing }: { playing: boolean }) => useReelViewTracker(REEL, true, playing),
      { initialProps: { playing: true } },
    );
    jest.advanceTimersByTime(2000);
    await rerender({ playing: false });
    jest.advanceTimersByTime(10_000);
    expect(mockRecord).not.toHaveBeenCalled();
    await rerender({ playing: true });
    jest.advanceTimersByTime(1000);
    expect(mockRecord).toHaveBeenCalledTimes(1);
  });

  it('uses a shorter threshold for a short clip', async () => {
    await renderHook(() => useReelViewTracker(REEL, true, true, 1800));
    jest.advanceTimersByTime(1800);
    expect(mockRecord).toHaveBeenCalledTimes(1);
  });

  it('never counts while not playing (never loaded, paused) or for a guest', async () => {
    await renderHook(() => useReelViewTracker(REEL, true, false));
    await renderHook(() => useReelViewTracker(REEL, false, true));
    jest.advanceTimersByTime(5000);
    expect(mockRecord).not.toHaveBeenCalled();
  });
  it('starts a fresh threshold when another account views the same clip', async () => {
    const view = await renderHook(() => useReelViewTracker(REEL, true, true));
    await act(() => { jest.advanceTimersByTime(2500); }); mockUser = 'b'; await view.rerender(undefined);
    await act(() => { jest.advanceTimersByTime(500); }); expect(mockTouch).not.toHaveBeenCalled();
    await act(() => { jest.advanceTimersByTime(2500); }); expect(mockTouch).toHaveBeenCalledTimes(1);
    expect(mockTouch.mock.calls[0][1]).toMatchObject({ userId: 'b', isAnonymous: false });
  });
  it('cancels the outgoing lifetime when the session guard changes on the same account/clip', async () => {
    const view = await renderHook(() => useReelViewTracker(REEL, true, true));
    await act(() => { jest.advanceTimersByTime(2500); }); mockGuard = () => true; await view.rerender(undefined);
    await act(() => { jest.advanceTimersByTime(500); }); expect(mockTouch).not.toHaveBeenCalled();
    await act(() => { jest.advanceTimersByTime(2500); }); expect(mockTouch).toHaveBeenCalledTimes(1);
  });
  it('never collects when the current guard expires or the account is anonymous', async () => {
    let current = true; mockGuard = () => current; const view = await renderHook(() => useReelViewTracker(REEL, true, true));
    current = false; await act(() => { jest.advanceTimersByTime(3000); }); expect(mockTouch).not.toHaveBeenCalled();
    await view.unmount(); mockGuard = () => true; mockAnonymous = true;
    await renderHook(() => useReelViewTracker(REEL, true, true)); await act(() => { jest.advanceTimersByTime(3000); });
    expect(mockTouch).not.toHaveBeenCalled();
  });
});
