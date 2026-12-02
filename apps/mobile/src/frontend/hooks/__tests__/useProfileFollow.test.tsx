/** Crew reads/writes must never publish departed actors and failed writes retain confirmed data. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text, Pressable } from 'react-native';
import { useProfileFollow } from '../useProfileFollow';
let mockUser = 'a';
let mockActorCurrent = true;
const mockGuard = () => true;
const mockFetch = jest.fn(), mockSet = jest.fn(), mockNotify = jest.fn();
const summary = { status: 'ready', followersCount: 2, followingCount: 1, following: false, followersCapped: false, followingCapped: false };
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUser }, isGuest: false, isSessionCurrent: mockGuard }) }));
jest.mock('@/services/OfflineQueue', () => ({ offlineQueue: { captureActor: (id: string) => ({ userId: id, isCurrent: () => id === mockUser && mockActorCurrent }) } }));
jest.mock('@/lib/offlineActor', () => ({ createOfflineActorClient: async (actor: {
        userId: string;
    }) => ({ actor: actor.userId }) }));
jest.mock('@/lib/profileFollow', () => ({ fetchProfileFollow: (...args: unknown[]) => mockFetch(...args), setProfileFollow: (...args: unknown[]) => mockSet(...args), subscribeProfileFollowChanges: () => () => { }, notifyProfileFollowChanged: (...args: unknown[]) => mockNotify(...args) }));
function Probe({ subject = 'profile' }: {
    subject?: string;
}) { const crew = useProfileFollow(subject); return <><Text testID="crew-busy">{String(crew.busy)}</Text><Text>{`${crew.followersCount}/${crew.following}/${crew.loading}/${crew.error ?? 'ok'}`}</Text><Pressable accessibilityRole="button" accessibilityLabel="toggle" disabled={crew.busy} onPress={() => void crew.toggle()}/></>; }
beforeEach(() => { mockUser = 'a'; mockActorCurrent = true; mockFetch.mockReset().mockResolvedValue(summary); mockSet.mockReset().mockResolvedValue({ ...summary, following: true }); mockNotify.mockReset(); });
it('drops late outgoing reads before painting the new account', async () => {
    let resolve!: (value: unknown) => void;
    mockFetch.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const view = await render(<Probe />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    mockUser = 'b';
    await view.rerender(<Probe />);
    await waitFor(() => expect(screen.getByText('2/false/false/ok')).toBeTruthy());
    await act(async () => resolve({ ...summary, followersCount: 999 }));
    expect(screen.queryByText(/999/)).toBeNull();
    expect(mockFetch.mock.calls[1][1]).toEqual({ actor: 'b' });
});
it('drops outgoing writes and never notifies the new account', async () => {
    let resolve!: (value: unknown) => void;
    mockSet.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const view = await render(<Probe />);
    await waitFor(() => expect(screen.getByText('2/false/false/ok')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'toggle' }));
    await waitFor(() => expect(mockSet).toHaveBeenCalledTimes(1));
    mockUser = 'b';
    await view.rerender(<Probe />);
    await waitFor(() => expect(screen.getByText('2/false/false/ok')).toBeTruthy());
    await act(async () => resolve({ ...summary, following: true, followersCount: 999 }));
    expect(screen.queryByText(/999/)).toBeNull();
    expect(mockNotify).not.toHaveBeenCalled();
});
it('retains the last confirmed following state on a failed write', async () => {
    mockSet.mockRejectedValueOnce(new Error('unavailable'));
    await render(<Probe />);
    await waitFor(() => expect(screen.getByText('2/false/false/ok')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'toggle' }));
    await waitFor(() => expect(screen.getByText(/2\/false\/false\/Could not update Crew/)).toBeTruthy());
    expect(mockNotify).not.toHaveBeenCalled();
});
it('settles an expired current read with Retry rather than endless loading', async () => {
    let resolve!: (value: unknown) => void;
    mockFetch.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    await render(<Probe />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    mockActorCurrent = false;
    await act(async () => resolve(summary));
    expect(screen.getByText(/null\/null\/false\/Could not load Crew/)).toBeTruthy();
});
it('settles an expired current write without accepting the result or keeping busy', async () => {
    let resolve!: (value: unknown) => void;
    mockSet.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    await render(<Probe />);
    await waitFor(() => expect(screen.getByText('2/false/false/ok')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'toggle' }));
    await waitFor(() => expect(mockSet).toHaveBeenCalledTimes(1));
    mockActorCurrent = false;
    await act(async () => resolve({ ...summary, following: true }));
    expect(screen.getByText(/2\/false\/false\/Could not update Crew/)).toBeTruthy();
    expect(screen.getByTestId('crew-busy').props.children).toBe('false');
    expect(mockNotify).not.toHaveBeenCalled();
});
