/** Direct-mounted Activity frames cover private recovery and retained native callbacks; root UID remount is a separate protection. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FriendRequestsCard } from '../FriendRequestsCard';
import { CrewAlertsCard } from '../CrewAlertsCard';
import { fetchMyFriends, respondFriend, type FriendRow } from '@/lib/privacy';
import { fetchMyCrewAlerts, clearMyCrewAlerts, type CrewAlert } from '@/lib/crew';

let mockEpoch = 0;
let mockUser: { id: string; is_anonymous?: boolean } | null;
let mockGuest = false;
let mockFocused = true;
let mockGuard: (() => boolean) | undefined;
const mockHandlers = new Map<string, () => void>();
const mockPush = jest.fn();
const mockClient = { testOnly: 'originating-client' };
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isGuest: mockGuest, isSessionCurrent: mockGuard }) }));
jest.mock('@/lib/privacy', () => ({ fetchMyFriends: jest.fn(), respondFriend: jest.fn() }));
jest.mock('@/lib/crew', () => ({ fetchMyCrewAlerts: jest.fn(), clearMyCrewAlerts: jest.fn() }));
jest.mock('@/lib/offlineActor', () => ({
  createOfflineActorClient: jest.fn(async (actor) => { if (!actor.isCurrent()) throw new Error('account changed'); return mockClient; }),
  assertCurrent: (actor: { isCurrent: () => boolean }) => { if (!actor.isCurrent()) throw new Error('account changed'); },
}));
// Capture the real card's callback at its existing native/haptic boundary, rather than reaching into renderer internals.
jest.mock('@/components/UI/HapticPressable', () => ({ HapticPressable: (props: { accessibilityLabel: string; onPress?: () => void }) => {
  if (props.onPress) mockHandlers.set(props.accessibilityLabel, props.onPress);
  return require('react').createElement(require('react-native').Pressable, props);
} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: (callback: () => void | (() => void)) => require('react').useEffect(() => mockFocused ? callback() : undefined, [callback, mockFocused]) }));
const friendRead = jest.mocked(fetchMyFriends), friendWrite = jest.mocked(respondFriend), crewRead = jest.mocked(fetchMyCrewAlerts), crewWrite = jest.mocked(clearMyCrewAlerts);
const friend = (name = 'Sender A'): FriendRow => ({ requestId: `request-${name}`, profileId: `profile-${name}`, name, username: null, avatarUrl: null, status: 'incoming', since: '' });
const alert = (title = 'Alert A'): CrewAlert => ({ id: title, title, body: 'Crew update', athleteId: '33333333-3333-4333-8333-333333333333', reelId: null, createdAt: '2026-12-01T12:00:00Z' });
function account(id: string) { mockUser = { id }; const epoch = ++mockEpoch; mockGuard = () => mockEpoch === epoch; }
function deferred<T>() { let resolve!: (value: T) => void, reject!: (error: Error) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
beforeEach(() => {
  mockHandlers.clear(); mockPush.mockReset(); mockGuest = false; mockFocused = true; account('A');
  friendRead.mockReset().mockResolvedValue([friend()]); friendWrite.mockReset().mockResolvedValue(undefined);
  crewRead.mockReset().mockResolvedValue([alert()]); crewWrite.mockReset().mockResolvedValue(1);
});
it.each(['friend', 'crew'] as const)('%s load failure is visible, safe and Retry refreshes genuine current data', async (kind) => {
  const read = kind === 'friend' ? friendRead : crewRead;
  read.mockRejectedValueOnce(new Error('RAW_PRIVATE_BACKEND_DETAIL'));
  await render(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  await waitFor(() => expect(screen.getByRole('button', { name: /Retry/ })).toBeTruthy());
  expect(screen.queryByText('RAW_PRIVATE_BACKEND_DETAIL')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /Retry/ }));
  await waitFor(() => expect(screen.getByText(kind === 'friend' ? 'Sender A' : 'Alert A')).toBeTruthy());
  expect(read).toHaveBeenCalledTimes(2);
});
it.each(['friend', 'crew'] as const)('%s switches scope immediately and refuses a late A read after B loads', async (kind) => {
  const old = deferred<any[]>();
  if (kind === 'friend') friendRead.mockReturnValueOnce(old.promise); else crewRead.mockReturnValueOnce(old.promise);
  const ui = await render(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  if (kind === 'friend') friendRead.mockResolvedValueOnce([friend('Sender B')]); else crewRead.mockResolvedValueOnce([alert('Alert B')]);
  account('B'); await ui.rerender(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  await waitFor(() => expect(screen.getByText(kind === 'friend' ? 'Sender B' : 'Alert B')).toBeTruthy());
  await act(async () => old.resolve(kind === 'friend' ? [friend()] : [alert()]));
  expect(screen.queryByText(kind === 'friend' ? 'Sender A' : 'Alert A')).toBeNull();
});
it.each(['friend', 'crew'] as const)('%s removes rendered A rows before the incoming B read completes', async (kind) => {
  const ui = await render(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  await waitFor(() => expect(screen.getByText(kind === 'friend' ? 'Sender A' : 'Alert A')).toBeTruthy());
  const incoming = deferred<any[]>(); if (kind === 'friend') friendRead.mockReturnValueOnce(incoming.promise); else crewRead.mockReturnValueOnce(incoming.promise);
  account('B'); await ui.rerender(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  expect(screen.queryByText(kind === 'friend' ? 'Sender A' : 'Alert A')).toBeNull();
  await act(async () => incoming.resolve([]));
});
it.each(['Accept Sender A', 'Decline Sender A', 'Clear Crew alerts', 'Alert A'])('refuses retained A callback %s across A→B→A lifetime changes', async (label) => {
  const crew = label === 'Clear Crew alerts' || label === 'Alert A';
  const ui = await render(crew ? <CrewAlertsCard /> : <FriendRequestsCard />);
  await waitFor(() => expect(mockHandlers.has(label)).toBe(true)); const callback = mockHandlers.get(label)!;
  account('B'); await ui.rerender(crew ? <CrewAlertsCard /> : <FriendRequestsCard />);
  account('A'); await ui.rerender(crew ? <CrewAlertsCard /> : <FriendRequestsCard />);
  await act(async () => callback()); expect(friendWrite).not.toHaveBeenCalled(); expect(crewWrite).not.toHaveBeenCalled(); expect(mockPush).not.toHaveBeenCalled();
});
it('accepts exactly once even when native callbacks arrive before a React busy render, with current-owner confirmation', async () => {
  const held = deferred<void>(); friendWrite.mockReturnValueOnce(held.promise);
  await render(<FriendRequestsCard />); await waitFor(() => expect(mockHandlers.has('Accept Sender A')).toBe(true));
  const accept = mockHandlers.get('Accept Sender A')!, decline = mockHandlers.get('Decline Sender A')!;
  await act(async () => { accept(); accept(); decline(); }); expect(friendWrite).toHaveBeenCalledTimes(1);
  expect(friendWrite).toHaveBeenCalledWith('request-Sender A', true, mockClient);
  await act(async () => held.resolve()); expect(screen.getByRole('alert')).toHaveTextContent('You and Sender A are friends.');
});
it('declines privately and removes only the confirmed incoming request', async () => {
  friendRead.mockResolvedValue([friend(), friend('Sender B')]); await render(<FriendRequestsCard />);
  await waitFor(() => expect(screen.getByText('Sender A')).toBeTruthy()); await fireEvent.press(screen.getByRole('button', { name: 'Decline Sender A' }));
  expect(friendWrite).toHaveBeenCalledWith('request-Sender A', false, mockClient); expect(screen.queryByText('Sender A')).toBeNull(); expect(screen.getByText('Sender B')).toBeTruthy(); expect(screen.queryByRole('alert')).toBeNull();
});
it.each(['friend', 'crew'] as const)('%s failed mutation retains data and Retry reads server state before another mutation', async (kind) => {
  if (kind === 'friend') friendWrite.mockRejectedValueOnce(new Error('RAW_PRIVATE_BACKEND_DETAIL')); else crewWrite.mockRejectedValueOnce(new Error('RAW_PRIVATE_BACKEND_DETAIL'));
  await render(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  await waitFor(() => expect(screen.getByText(kind === 'friend' ? 'Sender A' : 'Alert A')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: kind === 'friend' ? 'Accept Sender A' : 'Clear Crew alerts' }));
  await waitFor(() => expect(screen.getByRole('button', { name: /Retry/ })).toBeTruthy()); expect(screen.queryByText('RAW_PRIVATE_BACKEND_DETAIL')).toBeNull();
  expect(screen.getByRole('button', { name: kind === 'friend' ? 'Accept Sender A' : 'Clear Crew alerts' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: /Retry/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: kind === 'friend' ? 'Accept Sender A' : 'Clear Crew alerts' })).toBeEnabled());
  expect(kind === 'friend' ? friendWrite : crewWrite).toHaveBeenCalledTimes(1); expect(kind === 'friend' ? friendRead : crewRead).toHaveBeenCalledTimes(2);
});
it('clears once and keeps existing alert navigation, without borrowing the default helper client', async () => {
  const held = deferred<number>(); crewWrite.mockReturnValueOnce(held.promise);
  await render(<CrewAlertsCard />); await waitFor(() => expect(screen.getByText('Alert A')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Alert A' })); expect(mockPush).toHaveBeenCalledTimes(1);
  const clear = mockHandlers.get('Clear Crew alerts')!; await act(async () => { clear(); clear(); }); expect(crewWrite).toHaveBeenCalledTimes(1); expect(crewWrite).toHaveBeenCalledWith(mockClient);
  await act(async () => held.resolve(1)); expect(screen.queryByText('Crew alerts')).toBeNull();
});
it.each(['friend', 'crew'] as const)('%s late A mutation outcome cannot replace B data/error/dispatch lock', async (kind) => {
  const held = deferred<any>(); if (kind === 'friend') friendWrite.mockReturnValueOnce(held.promise); else crewWrite.mockReturnValueOnce(held.promise);
  const ui = await render(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  await waitFor(() => expect(screen.getByText(kind === 'friend' ? 'Sender A' : 'Alert A')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: kind === 'friend' ? 'Accept Sender A' : 'Clear Crew alerts' }));
  if (kind === 'friend') friendRead.mockResolvedValueOnce([friend('Sender B')]); else crewRead.mockResolvedValueOnce([alert('Alert B')]);
  account('B'); await ui.rerender(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  await waitFor(() => expect(screen.getByText(kind === 'friend' ? 'Sender B' : 'Alert B')).toBeTruthy());
  await act(async () => held.reject(new Error('OLD_A_ERROR')));
  expect(screen.getByText(kind === 'friend' ? 'Sender B' : 'Alert B')).toBeTruthy(); expect(screen.queryByText('OLD_A_ERROR')).toBeNull();
  expect(screen.getByRole('button', { name: kind === 'friend' ? 'Accept Sender B' : 'Clear Crew alerts' })).toBeEnabled();
});
it.each(['guest', 'anonymous', 'missing guard'] as const)('never reads private Activity data for %s', async (kind) => {
  if (kind === 'guest') mockGuest = true; else if (kind === 'anonymous') mockUser = { id: 'A', is_anonymous: true }; else mockGuard = undefined;
  await render(<><FriendRequestsCard /><CrewAlertsCard /></>); expect(friendRead).not.toHaveBeenCalled(); expect(crewRead).not.toHaveBeenCalled();
});

it('refocusing Crew replaces a held departed-focus read without leaving the new frame loading', async () => {
  const old = deferred<CrewAlert[]>(); crewRead.mockReturnValueOnce(old.promise);
  const ui = await render(<CrewAlertsCard />);
  await waitFor(() => expect(crewRead).toHaveBeenCalledTimes(1));
  mockFocused = false; await ui.rerender(<CrewAlertsCard />);
  crewRead.mockResolvedValueOnce([alert('Current focus')]);
  mockFocused = true; await ui.rerender(<CrewAlertsCard />);
  await waitFor(() => expect(screen.getByText('Current focus')).toBeTruthy());
  await act(async () => old.resolve([alert('Old focus')]));
  expect(screen.queryByText('Old focus')).toBeNull(); expect(screen.getByRole('button', { name: 'Clear Crew alerts' })).toBeEnabled();
});

it.each(['friend', 'crew'] as const)('%s outgoing completion cannot release an incoming account mutation lock', async (kind) => {
  const old = deferred<any>(), incoming = deferred<any>();
  if (kind === 'friend') friendWrite.mockReturnValueOnce(old.promise).mockReturnValueOnce(incoming.promise); else crewWrite.mockReturnValueOnce(old.promise).mockReturnValueOnce(incoming.promise);
  const ui = await render(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  await waitFor(() => expect(screen.getByText(kind === 'friend' ? 'Sender A' : 'Alert A')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: kind === 'friend' ? 'Accept Sender A' : 'Clear Crew alerts' }));
  if (kind === 'friend') friendRead.mockResolvedValueOnce([friend('Sender B')]); else crewRead.mockResolvedValueOnce([alert('Alert B')]);
  account('B'); await ui.rerender(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  await waitFor(() => expect(screen.getByText(kind === 'friend' ? 'Sender B' : 'Alert B')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: kind === 'friend' ? 'Accept Sender B' : 'Clear Crew alerts' }));
  await act(async () => old.resolve(kind === 'friend' ? undefined : 1));
  expect(screen.getByRole('button', { name: kind === 'friend' ? 'Accept Sender B' : 'Clear Crew alerts' })).toBeDisabled();
  expect(screen.getByText(kind === 'friend' ? 'Sender B' : 'Alert B')).toBeTruthy();
  await act(async () => incoming.resolve(kind === 'friend' ? undefined : 1));
});
it.each(['friend', 'crew'] as const)('%s retained callback and late read are refused after unmount', async (kind) => {
  const ui = await render(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  const label = kind === 'friend' ? 'Accept Sender A' : 'Clear Crew alerts';
  await waitFor(() => expect(mockHandlers.has(label)).toBe(true)); const callback = mockHandlers.get(label)!;
  await ui.unmount(); await act(async () => callback()); expect(friendWrite).not.toHaveBeenCalled(); expect(crewWrite).not.toHaveBeenCalled();
});

it.each(['friend', 'crew'] as const)('%s queued native action after a failed mutation waits for canonical recovery', async (kind) => {
  if (kind === 'friend') friendWrite.mockRejectedValueOnce(new Error('Uncertain write')); else crewWrite.mockRejectedValueOnce(new Error('Uncertain write'));
  await render(kind === 'friend' ? <FriendRequestsCard /> : <CrewAlertsCard />);
  const label = kind === 'friend' ? 'Accept Sender A' : 'Clear Crew alerts';
  await waitFor(() => expect(mockHandlers.has(label)).toBe(true)); const callback = mockHandlers.get(label)!;
  await act(async () => callback()); await waitFor(() => expect(screen.getByRole('button', { name: /Retry/ })).toBeTruthy());
  await act(async () => callback()); expect(kind === 'friend' ? friendWrite : crewWrite).toHaveBeenCalledTimes(1);
});
