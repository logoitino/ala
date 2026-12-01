/** Member-browser tests cover search/tab isolation, recovery, paging and outgoing-account results. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProfileCrewSheet } from '../ProfileCrewSheet';
import { Platform, StyleSheet } from 'react-native';

let mockUser = 'account-a', mockGuard = () => true;
const mockFetch = jest.fn(), mockNavigate = jest.fn();
let mockWindow = { width: 390, height: 844, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUser }, isGuest: false, isSessionCurrent: mockGuard }) }));
jest.mock('@/services/OfflineQueue', () => ({ offlineQueue: { captureActor: () => { const owner = mockUser; return { userId: owner, isCurrent: () => owner === mockUser }; } } }));
jest.mock('@/lib/offlineActor', () => ({ createOfflineActorClient: async () => ({}) }));
jest.mock('@/lib/crewDirectory', () => ({ CREW_PAGE_SIZE: 30, fetchCrewDirectory: (...args: unknown[]) => mockFetch(...args) }));
jest.mock('@/components/Profile/ProfileAvatarPicker', () => ({ ProfileAvatarPicker: jest.requireActual('react-native').View }));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const subject = { athleteId: '11382ddd-f7ba-4861-a5e8-1a91fb5b8ac1' };
const row = (name: string) => ({ profileId: null, playerId: subject.athleteId, name, username: null, avatarUrl: null });
const page = (name: string, hasMore = false) => ({ status: 'ready', rows: [row(name)], hasMore });
const view = () => <ProfileCrewSheet visible subject={subject} name="Ana" initialDirection="followers" onClose={jest.fn()} onOpenAthlete={mockNavigate} />;
beforeEach(() => { jest.clearAllMocks(); mockWindow = { width: 390, height: 844, scale: 1, fontScale: 1 }; mockUser = 'account-a'; mockGuard = () => true; mockFetch.mockResolvedValue(page('Mele')); });

it('searches both tabs and never leaves old tab members visible while loading', async () => {
  await render(view());
  await waitFor(() => expect(screen.getByText('Mele')).toBeTruthy());
  let resolve!: (value: unknown) => void;
  mockFetch.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  await fireEvent.press(screen.getByRole('tab', { name: 'Following' }));
  expect(screen.queryByText('Mele')).toBeNull();
  await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith(subject, 'following', '', 0, expect.anything()));
  await act(async () => resolve(page('Sina')));
  await fireEvent.changeText(screen.getByLabelText('Search following'), 'si');
  await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith(subject, 'following', 'si', 0, expect.anything()));
  await fireEvent.press(screen.getByRole('tab', { name: 'Followers' }));
  await fireEvent.changeText(screen.getByLabelText('Search followers'), 'me');
  await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith(subject, 'followers', 'me', 0, expect.anything()));
});

it('pages from the original query and opens only canonical athlete ids', async () => {
  mockFetch.mockResolvedValueOnce(page('Mele', true)).mockResolvedValueOnce(page('Sina'));
  await render(view());
  await waitFor(() => expect(screen.getByText('Mele')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Load more Crew members' }));
  await waitFor(() => expect(screen.getByText('Sina')).toBeTruthy());
  expect(mockFetch).toHaveBeenLastCalledWith(subject, 'followers', '', 30, expect.anything());
  await fireEvent.press(screen.getByRole('button', { name: 'View Sina’s profile' }));
  expect(mockNavigate).toHaveBeenCalledWith(subject.athleteId);
});

it('distinguishes private, load failure and a real search miss', async () => {
  mockFetch.mockRejectedValueOnce(new Error('Could not load Crew. Check your connection and retry.'));
  await render(view());
  await waitFor(() => expect(screen.getByText(/Could not load Crew/)).toBeTruthy());
  mockFetch.mockResolvedValueOnce({ status: 'private', rows: [], hasMore: false });
  await fireEvent.press(screen.getByRole('button', { name: 'Retry Crew list' }));
  await waitFor(() => expect(screen.getByText('This Crew list is private')).toBeTruthy());
  // Model responses by query, not timer-dependent call order: tab load and search are separate reads.
  mockFetch.mockImplementation((_subject: unknown, _direction: unknown, query: string) => Promise.resolve(query === 'missing'
    ? { status: 'ready', rows: [], hasMore: false } : page('Mele')));
  await fireEvent.press(screen.getByRole('tab', { name: 'Following' }));
  await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith(subject, 'following', '', 0, expect.anything()));
  await waitFor(() => expect(screen.getByText('Mele')).toBeTruthy());
  await fireEvent.changeText(screen.getByLabelText('Search following'), 'missing');
  await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith(subject, 'following', 'missing', 0, expect.anything()));
  await waitFor(() => expect(screen.getByText('No matching accounts')).toBeTruthy());
  expect(screen.queryByText('Mele')).toBeNull();
});

it('discards an outgoing account’s delayed members', async () => {
  let resolve!: (value: unknown) => void;
  mockFetch.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const rendered = await render(view());
  await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
  mockUser = 'account-b'; mockGuard = () => true;
  mockFetch.mockResolvedValueOnce(page('Current member'));
  await rendered.rerender(view());
  await waitFor(() => expect(screen.getByText('Current member')).toBeTruthy());
  await act(async () => resolve(page('Outgoing member')));
  expect(screen.queryByText('Outgoing member')).toBeNull();
});

it('keeps the panel within a small phone viewport at enlarged system text', async () => {
  mockWindow = { width: 320, height: 568, scale: 1, fontScale: 2 };
  await render(view());
  await waitFor(() => expect(screen.getByText('Mele')).toBeTruthy());
  const panel = screen.getByTestId('profile-crew-panel');
  const box = StyleSheet.flatten(panel!.props.style);
  expect(box.height).toBeLessThanOrEqual(544);
  expect(box.height).toBeGreaterThan(400);
  expect(screen.getByLabelText('Search followers')).toBeTruthy();
});

it('uses desktop space for the web browser without widening phone panels', async () => {
  const previous = Platform.OS;
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
  try {
    mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
    await render(view());
    await waitFor(() => expect(screen.getByText('Mele')).toBeTruthy());
    const panel = screen.getByTestId('profile-crew-panel');
    expect(StyleSheet.flatten(panel!.props.style).maxWidth).toBe(640);
  } finally { Object.defineProperty(Platform, 'OS', { configurable: true, value: previous }); }
});

it('opens a fan account profile from its visible row without an athlete ID',async()=>{
 const navigate=jest.fn(),close=jest.fn();
 mockFetch.mockResolvedValue({status:'ready',rows:[{profileId:'fan-profile',playerId:null,name:'Fan viewer',username:'fan',avatarUrl:null}],hasMore:false});
 await render(<ProfileCrewSheet visible subject={{profileId:'subject-profile'}} name="Me" initialDirection="following" onClose={close} onOpenProfile={navigate}/>);
 await waitFor(()=>expect(screen.getByText('Fan viewer')).toBeTruthy());
 await fireEvent.press(screen.getByRole('button',{name:'View Fan viewer’s profile'}));expect(navigate).toHaveBeenCalledWith('fan-profile');expect(close).toHaveBeenCalled();
});
