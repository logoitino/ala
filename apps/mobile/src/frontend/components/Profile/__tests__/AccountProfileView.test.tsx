/** Account profile navigation uses masked public fields and drops late actor/subject reads. */
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { AccountProfileView } from '../AccountProfileView';
const mockFetch = jest.fn(), mockReplace = jest.fn();
let mockUser = 'a';
let mockActorCurrent = true;
const mockGuard = () => true;
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: mockReplace }) }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUser }, isGuest: false, isSessionCurrent: mockGuard }) }));
jest.mock('@/context/AppRuntimeContext', () => ({ useAppRuntime: () => ({ live: { profile: { showCrew: true } } }) }));
jest.mock('@/services/OfflineQueue', () => ({ offlineQueue: { captureActor: (id: string) => ({ userId: id, isCurrent: () => id === mockUser && mockActorCurrent }) } }));
jest.mock('@/lib/offlineActor', () => ({ createOfflineActorClient: async () => ({}) }));
jest.mock('@/lib/profileFollow', () => ({ fetchCrewProfile: (...args: unknown[]) => mockFetch(...args) }));
jest.mock('@/components/TabScreen', () => ({ TabScreen: jest.requireActual('react-native').View }));
jest.mock('../ProfileAvatarPicker', () => { const { Text } = jest.requireActual('react-native'); return { ProfileAvatarPicker: ({ previewName }: {
        previewName: string;
    }) => <Text>{`Photo ${previewName}`}</Text> }; });
jest.mock('../ProfileAccountCrewControls', () => { const { Text } = jest.requireActual('react-native'); return { ProfileAccountCrewControls: ({ profileId }: {
        profileId: string;
    }) => <Text>{`Crew ${profileId}`}</Text> }; });
const fan = { id: 'fan', playerId: null, name: 'Mele', username: 'mele', avatarUrl: null, bio: 'My story' };
beforeEach(() => { mockUser = 'a'; mockActorCurrent = true; mockFetch.mockReset().mockResolvedValue(fan); mockReplace.mockReset(); });
it('opens the actual fan identity, photo preview and account Crew without athlete credentials', async () => {
    await render(<AccountProfileView profileId="fan"/>);
    await waitFor(() => expect(screen.getByText('Mele')).toBeTruthy());
    expect(screen.getByText('Photo Mele')).toBeTruthy();
    expect(screen.getByText('Crew fan')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
});
it('never repaints an outgoing account after a new actor loads', async () => {
    let resolve!: (value: unknown) => void;
    mockFetch.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const view = await render(<AccountProfileView profileId="fan"/>);
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    mockUser = 'b';
    await view.rerender(<AccountProfileView profileId="fan"/>);
    await waitFor(() => expect(screen.getByText('Mele')).toBeTruthy());
    await act(async () => resolve({ ...fan, name: 'Outgoing private name' }));
    expect(screen.queryByText('Outgoing private name')).toBeNull();
});
it('keeps an unavailable account distinct from a load failure', async () => {
    mockFetch.mockResolvedValueOnce(null);
    await render(<AccountProfileView profileId="hidden"/>);
    await waitFor(() => expect(screen.getByText('Profile unavailable')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Retry profile' })).toBeNull();
});
it('turns current actor expiry into safe Retry without exposing the response', async () => {
    let resolve!: (value: unknown) => void;
    mockFetch.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    await render(<AccountProfileView profileId="fan"/>);
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    mockActorCurrent = false;
    await act(async () => resolve(fan));
    expect(screen.getByRole('button', { name: 'Retry profile' })).toBeTruthy();
    expect(screen.queryByText('Mele')).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
});
