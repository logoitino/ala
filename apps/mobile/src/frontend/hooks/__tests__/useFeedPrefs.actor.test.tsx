/** Delayed preference work must remain with its originating registered account. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { useFeedPrefs } from '../useFeedPrefs';
let mockUser = 'a', mockGuest = false, mockActorCurrent = true, mockImplicitEnabled = false;
const mockGuard = () => true;
const mockFetch = jest.fn(), mockSave = jest.fn(), mockClient = jest.fn(), mockNotify = jest.fn(), mockPrompt = jest.fn(), mockMark = jest.fn();
const mockViews = jest.fn();
const prefs = (name: string) => ({ sports: [name], schools: [], categoryPref: 'all' as const, personalizationOn: true });
const result = (name: string) => ({ prefs: prefs(name), available: true, error: null });
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUser }, isGuest: mockGuest, isSessionCurrent: mockGuard }) }));
jest.mock('@/services/OfflineQueue', () => ({ offlineQueue: { captureActor: (id: string) => ({ userId: id, isCurrent: () => id === mockUser && mockActorCurrent }) } }));
jest.mock('@/lib/offlineActor', () => ({ createOfflineActorClient: (...args: unknown[]) => mockClient(...args) }));
jest.mock('@/lib/feedPrefs', () => ({ EMPTY_PREFS: { sports: [], schools: [], categoryPref: 'all', personalizationOn: true }, fetchFeedPrefs: (...args: unknown[]) => mockFetch(...args), saveFeedPrefs: (...args: unknown[]) => mockSave(...args), readFeedPicksPrompted: () => mockPrompt(), markFeedPicksPrompted: () => mockMark(), readFeedViewTouches: (...args: unknown[]) => mockViews(...args), readFeedSaveTouches: async () => [], readFeedHideDemotions: async () => new Map(), subscribeFeedPrefs: () => () => {}, notifyFeedPrefsChanged: () => mockNotify() }));
jest.mock('@/data/highlights', () => ({ feedImplicitSignalsEnabled: () => mockImplicitEnabled }));
function Probe() { const feed = useFeedPrefs(); return <><Text testID="state">{`${feed.prefs.sports.join(',')}/${feed.loading}/${feed.error ?? 'ok'}`}</Text><Text testID="personalization">{String(feed.prefs.personalizationOn)}</Text><Text testID="implicit">{Array.from(feed.implicit?.completedClipIds ?? []).join(',')}</Text><Pressable accessibilityRole="button" accessibilityLabel="opt out" onPress={() => void feed.setPersonalizationOn(false)} /><Pressable accessibilityRole="button" accessibilityLabel="save" onPress={() => void feed.save(prefs('saved'))} /><Pressable accessibilityRole="button" accessibilityLabel="refresh" onPress={() => void feed.refresh()} /></>; }
function held<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
beforeEach(() => { mockUser = 'a'; mockGuest = false; mockActorCurrent = true; mockImplicitEnabled = false; mockViews.mockReset().mockResolvedValue([]); mockFetch.mockReset().mockImplementation(async (id: string) => result(id)); mockSave.mockReset().mockResolvedValue({ prefs: prefs('saved'), error: null }); mockClient.mockReset().mockImplementation(async (actor: { userId: string }) => ({ actor: actor.userId })); mockNotify.mockReset(); mockPrompt.mockReset().mockResolvedValue(true); mockMark.mockReset().mockResolvedValue(undefined); });
it('drops delayed outgoing reads and uses the incoming account transport', async () => {
 const late = held<ReturnType<typeof result>>(); mockFetch.mockImplementationOnce(() => late.promise);
 const view = await render(<Probe />); await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
 mockUser = 'b'; await view.rerender(<Probe />); await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('b/false/ok'));
 await act(async () => late.resolve(result('private-a')));
 expect(screen.getByTestId('state').props.children).toBe('b/false/ok'); expect(mockFetch.mock.calls[1][1]).toEqual({ actor: 'b' });
});
it('drops a delayed outgoing save without a cross-account notification', async () => {
 const late = held<{ prefs: ReturnType<typeof prefs>; error: null }>(); mockSave.mockImplementationOnce(() => late.promise);
 const view = await render(<Probe />); await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('a/false/ok'));
 await fireEvent.press(screen.getByRole('button', { name: 'save' })); await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
 expect(mockSave.mock.calls[0][2]).toEqual({ actor: 'a' }); mockUser = 'b'; await view.rerender(<Probe />);
 await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('b/false/ok')); await act(async () => late.resolve({ prefs: prefs('private-a'), error: null }));
 expect(screen.getByTestId('state').props.children).toBe('b/false/ok'); expect(mockNotify).not.toHaveBeenCalled();
});
it('does not dispatch an outgoing save after delayed client creation', async () => {
 await render(<Probe />); await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('a/false/ok'));
 const late = held<{ actor: string }>(); mockClient.mockImplementationOnce(() => late.promise);
 await fireEvent.press(screen.getByRole('button', { name: 'save' })); mockUser = 'b'; await act(async () => late.resolve({ actor: 'a' }));
 expect(mockSave).not.toHaveBeenCalled();
});
it('settles a current expired read with a retry error', async () => {
 const late = held<ReturnType<typeof result>>(); mockFetch.mockImplementationOnce(() => late.promise); await render(<Probe />);
 await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1)); mockActorCurrent = false; await act(async () => late.resolve(result('unconfirmed')));
 expect(screen.getByTestId('state').props.children).toMatch(/^\/false\/Could not load/);
});
it('settles a current expired save without replacing confirmed preferences', async () => {
 await render(<Probe />); await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('a/false/ok'));
 const late = held<{ prefs: ReturnType<typeof prefs>; error: null }>(); mockSave.mockImplementationOnce(() => late.promise);
 await fireEvent.press(screen.getByRole('button', { name: 'save' })); await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1)); mockActorCurrent = false;
 await act(async () => late.resolve({ prefs: prefs('unconfirmed'), error: null }));
 expect(screen.getByTestId('state').props.children).toMatch(/^a\/false\/Could not save/); expect(mockNotify).not.toHaveBeenCalled();
});
it('never reads or saves for a guest', async () => { mockGuest = true; await render(<Probe />); await fireEvent.press(screen.getByRole('button', { name: 'save' })); expect(mockFetch).not.toHaveBeenCalled(); expect(mockSave).not.toHaveBeenCalled(); expect(mockClient).not.toHaveBeenCalled(); });
it('keeps a newer refresh when an older response arrives last', async () => {
 const late = held<ReturnType<typeof result>>(); mockFetch.mockImplementationOnce(() => late.promise);
 await render(<Probe />); await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
 await fireEvent.press(screen.getByRole('button', { name: 'refresh' })); await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('a/false/ok'));
 await act(async () => late.resolve(result('obsolete'))); expect(screen.getByTestId('state').props.children).toBe('a/false/ok');
});
it('does not let an older read undo a confirmed save', async () => {
 const late = held<ReturnType<typeof result>>(); mockFetch.mockImplementationOnce(() => late.promise);
 await render(<Probe />); await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1)); await fireEvent.press(screen.getByRole('button', { name: 'save' }));
 await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('saved/false/ok')); await act(async () => late.resolve(result('obsolete')));
 expect(screen.getByTestId('state').props.children).toBe('saved/false/ok');
});
it('settles an expired client creation without dispatch or perpetual loading', async () => {
 const late = held<{ actor: string }>(); mockClient.mockImplementationOnce(() => late.promise); await render(<Probe />);
 await waitFor(() => expect(mockClient).toHaveBeenCalledTimes(1)); mockActorCurrent = false; await act(async () => late.resolve({ actor: 'a' }));
 expect(mockFetch).not.toHaveBeenCalled(); expect(screen.getByTestId('state').props.children).toMatch(/^\/false\/Could not load/);
});
it('distinguishes backend failures from missing migration and real empty preferences', async () => {
 mockFetch.mockResolvedValueOnce({ ...result(''), available: false, error: 'Read refused' });
 await render(<Probe />); await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('/false/Read refused'));
 mockFetch.mockResolvedValueOnce({ ...result(''), available: false, error: null }); await fireEvent.press(screen.getByRole('button', { name: 'refresh' }));
 await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('/false/ok'));
});
it('retains and broadcasts a confirmed opt-out when the device prompt marker fails', async () => {
 await render(<Probe />); await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('a/false/ok'));
 mockSave.mockResolvedValueOnce({ prefs: { ...prefs('a'), personalizationOn: false }, error: null });
 mockMark.mockRejectedValueOnce(new Error('Device storage full'));
 await fireEvent.press(screen.getByRole('button', { name: 'opt out' }));
 await waitFor(() => expect(screen.getByTestId('personalization').props.children).toBe('false'));
 expect(screen.getByTestId('state').props.children).toBe('a/false/ok'); expect(mockNotify).toHaveBeenCalledTimes(1);
});
it('binds optional signal reads and rejects late outgoing ranking evidence', async () => {
 mockImplicitEnabled = true;
 const late = held<{ clipId: string; atMs: number }[]>(); mockViews.mockImplementationOnce(() => late.promise).mockResolvedValueOnce([{ clipId: 'b-clip', atMs: 2 }]);
 const view = await render(<Probe />); await waitFor(() => expect(mockViews).toHaveBeenCalledTimes(1));
 mockUser = 'b'; await view.rerender(<Probe />); await waitFor(() => expect(screen.getByTestId('implicit').props.children).toBe('b-clip'));
 expect(mockViews.mock.calls[1][0]).toMatchObject({ userId: 'b', isAnonymous: false });
 await act(async () => late.resolve([{ clipId: 'private-a', atMs: 1 }])); expect(screen.getByTestId('implicit').props.children).toBe('b-clip');
});
