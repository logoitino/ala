/** Account Crew count navigation and owner/unknown/capped presentation use current verified summaries. */
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ProfileAccountCrewControls } from '../ProfileAccountCrewControls';
const mockGuard = () => true;
const mockToggle = jest.fn(), mockRefresh = jest.fn();
let mockCrewAction = true;
let mockState = { followersCount: 2 as number | null, followingCount: 3 as number | null, following: false as boolean | null, followersCapped: false, followingCapped: false, loading: false, busy: false, error: null as string | null, toggle: mockToggle, refresh: mockRefresh };
jest.mock('@/hooks/useProfileFollow', () => ({ useProfileFollow: () => mockState }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user' }, profile: { id: 'own-profile' }, isGuest: false, isSessionCurrent: mockGuard }) }));
jest.mock('@/context/AppRuntimeContext', () => ({
  useAppRuntime: () => ({
    live: {
      ...jest.requireActual('@/lib/runtime').DEFAULT_APP_RUNTIME,
      buttons: {
        ...jest.requireActual('@/lib/runtime').DEFAULT_APP_RUNTIME.buttons,
        crew: mockCrewAction,
      },
    },
  }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../ProfileCrewSheet', () => { const { Text } = jest.requireActual('react-native'); return { ProfileCrewSheet: ({ visible, initialDirection }: {
        visible: boolean;
        initialDirection: string;
    }) => visible ? <Text>{`List ${initialDirection}`}</Text> : null }; });
beforeEach(() => {
  mockToggle.mockClear();
  mockCrewAction = true;
  mockState = { ...mockState, followersCount: 2, followingCount: 3, following: false, followersCapped: false, followingCapped: false, error: null };
});
it('opens the correct lists from each number', async () => {
    const view = await render(<ProfileAccountCrewControls profileId="own-profile" name="Me"/>);
    await fireEvent.press(screen.getByRole('button', { name: 'View Me’s followers' }));
    expect(screen.getByText('List followers')).toBeTruthy();
    await view.unmount();
    await render(<ProfileAccountCrewControls profileId="own-profile" name="Me"/>);
    await fireEvent.press(screen.getByRole('button', { name: 'View Me’s following' }));
    expect(screen.getByText('List following')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Follow Me' })).toBeNull();
});
it('shows unknown and capped counts honestly and follows other accounts explicitly', async () => {
    mockState = { ...mockState, followersCount: null, followingCount: 5000, followingCapped: true };
    await render(<ProfileAccountCrewControls profileId="other-profile" name="Ana"/>);
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByText('5K+')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Follow Ana' }));
    expect(mockToggle).toHaveBeenCalledTimes(1);
});
it('keeps counts when buttons.crew is off but hides Follow', async () => {
    mockCrewAction = false;
    mockState = { ...mockState, following: false };
    await render(<ProfileAccountCrewControls profileId="other-profile" name="Ana"/>);
    expect(screen.getByRole('button', { name: 'View Ana’s followers' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Follow Ana' })).toBeNull();
});
