/** UX-36 Crew/Squad count navigation and owner/unknown/capped/failed-update presentation use current verified summaries. */
import { render, screen, fireEvent, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ProfileAccountCrewControls } from '../ProfileAccountCrewControls';
const mockGuard = () => true;
const mockToggle = jest.fn(), mockRefresh = jest.fn();
let mockState = { followersCount: 2 as number | null, followingCount: 3 as number | null, following: false as boolean | null, followersCapped: false, followingCapped: false, loading: false, busy: false, error: null as string | null, toggle: mockToggle, refresh: mockRefresh };
jest.mock('@/hooks/useProfileFollow', () => ({ useProfileFollow: () => mockState }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user' }, profile: { id: 'own-profile' }, isGuest: false, isSessionCurrent: mockGuard }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../ProfileCrewSheet', () => { const { Text } = jest.requireActual('react-native'); return { ProfileCrewSheet: ({ visible, initialDirection }: {
        visible: boolean;
        initialDirection: string;
    }) => visible ? <Text>{`List ${initialDirection}`}</Text> : null }; });
beforeEach(() => { mockToggle.mockClear(); mockRefresh.mockClear(); mockState = { ...mockState, followersCount: 2, followingCount: 3, following: false, followersCapped: false, followingCapped: false, loading: false, busy: false, error: null }; });
it('uses distinct Crew and Squad counts in a compact paired group, without Following labels',async()=>{
 await render(<ProfileAccountCrewControls profileId="own-profile" name="Me"/>);
 const crew=screen.getByLabelText('View Me’s Crew'),squad=screen.getByLabelText('View Me’s Squad');
 expect(within(crew).getByText('2')).toBeTruthy();expect(within(squad).getByText('3')).toBeTruthy();
 expect(screen.queryByText('Following')).toBeNull();expect(screen.queryByText('Riding')).toBeNull();
 expect(StyleSheet.flatten(screen.getByTestId('profile-account-connections').props.style)).toMatchObject({maxWidth:360,minWidth:0});
 for(const button of[crew,squad])expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(44);
});
it('retains known connection counts after update failure and keeps Retry outside the paired metrics',async()=>{
 mockState={...mockState,error:'Could not update Crew. Retry before trying again.'};
 await render(<ProfileAccountCrewControls profileId="other-profile" name="Ana"/>);
 expect(within(screen.getByLabelText('View Ana’s Crew')).getByText('2')).toBeTruthy();
 expect(within(screen.getByLabelText('View Ana’s Squad')).getByText('3')).toBeTruthy();
 expect(screen.getByText('Couldn’t load or update connections.')).toBeTruthy();
 await fireEvent.press(screen.getByLabelText('Retry Crew'));expect(mockRefresh).toHaveBeenCalledTimes(1);expect(mockToggle).not.toHaveBeenCalled();
});
it('keeps selected membership descriptive and the leave action explicit without changing toggle',async()=>{
 mockState={...mockState,following:true};await render(<ProfileAccountCrewControls profileId="other-profile" name="Ana"/>);
 expect(screen.getByText('In Crew')).toBeTruthy();await fireEvent.press(screen.getByLabelText('In Crew · Leave Ana’s Crew'));expect(mockToggle).toHaveBeenCalledTimes(1);
});
it.each(['loading','busy'] as const)('keeps %s membership actions disabled',async key=>{
 mockState={...mockState,[key]:true};await render(<ProfileAccountCrewControls profileId="other-profile" name="Ana"/>);
 const action=screen.getByLabelText(key==='busy'?'Saving…':'Join Crew · Ana');expect(action.props.accessibilityState.disabled).toBe(true);await fireEvent.press(action);expect(mockToggle).not.toHaveBeenCalled();
});
it('opens the correct lists from each number', async () => {
    const view = await render(<ProfileAccountCrewControls profileId="own-profile" name="Me"/>);
    await fireEvent.press(screen.getByRole('button', { name: 'View Me’s Crew' }));
    expect(screen.getByText('List followers')).toBeTruthy();
    await view.unmount();
    await render(<ProfileAccountCrewControls profileId="own-profile" name="Me"/>);
    await fireEvent.press(screen.getByRole('button', { name: 'View Me’s Squad' }));
    expect(screen.getByText('List following')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Join Crew · Me' })).toBeNull();
});
it('shows unknown and capped counts honestly and follows other accounts explicitly', async () => {
    mockState = { ...mockState, followersCount: null, followingCount: 5000, followingCapped: true };
    await render(<ProfileAccountCrewControls profileId="other-profile" name="Ana"/>);
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByText('5K+')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Join Crew · Ana' }));
    expect(mockToggle).toHaveBeenCalledTimes(1);
});
