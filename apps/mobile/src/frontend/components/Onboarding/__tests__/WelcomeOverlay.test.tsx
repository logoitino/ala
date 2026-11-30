/**
 * First-open welcome shows the owner-approved Donate. Elevate. Celebrate. message (BRAND-01) as plain
 * text under the mission, without competing with the screen title as a heading.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { WelcomeOverlay } from '@/components/Onboarding/WelcomeOverlay';
import { DONATION_MISSION, TAGLINE_HEADLINE, TAGLINE_LINE } from '@/data/malo';
import { ONBOARDING_SEEN_KEY } from '@/lib/auth';

const mockRequireAuth = jest.fn();
jest.mock('@/context/SoftWallContext', () => ({ useOptionalSoftWall: () => ({ requireAuth: mockRequireAuth }) }));
jest.mock('@/components/Onboarding/WelcomeBackdrop', () => ({ WelcomeBackdrop: () => { const { View } = require('react-native'); return <View testID="welcome-story-backdrop" />; } }));
let mockPathname = '/';
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ usePathname: () => mockPathname, useRouter: () => ({ navigate: mockNavigate }) }));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));

describe('WelcomeOverlay brand message', () => {
  beforeEach(async () => {
    mockPathname = '/';
    mockNavigate.mockClear(); mockRequireAuth.mockClear();
    await AsyncStorage.clear();
  });

  it('shows the tagline headline and line as plain text on first open', async () => {
    await render(<WelcomeOverlay />);
    expect(await screen.findByText(TAGLINE_HEADLINE)).toBeTruthy();
    expect(screen.getByText(TAGLINE_LINE)).toBeTruthy();
    expect(screen.getByText(new RegExp(DONATION_MISSION.slice(0, 30)))).toBeTruthy();
    expect(screen.queryByRole('header', { name: TAGLINE_HEADLINE })).toBeNull();
  });

  it('stays hidden once the welcome has been seen', async () => {
    await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, '1');
    await render(<WelcomeOverlay />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(TAGLINE_HEADLINE)).toBeNull();
    expect(screen.queryByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeNull();
  });

  it('sends a guest to the Highlights entry even when another fan route is underneath', async () => {
    mockPathname = '/local';
    await render(<WelcomeOverlay />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Watch highlights' }));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/', params: { welcome: 'highlights' } });
    expect(screen.queryByText(TAGLINE_HEADLINE)).toBeNull();
    expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).toBe('1');
  });

  it.each(['/admin', '/admin/trends', '/admin/product/profile'])('keeps first-open welcome unseen on %s, then shows it on fan Home', async (pathname) => {
    mockPathname = pathname;
    const view = await render(<WelcomeOverlay />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(TAGLINE_HEADLINE)).toBeNull();
    expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).toBeNull();
    mockPathname = '/';
    await view.rerender(<WelcomeOverlay />);
    expect(screen.getByText(TAGLINE_HEADLINE)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Watch highlights' }));
    expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).toBe('1');
  });

  it('hands the same landing story into explicit Sign in without changing seen/navigation semantics', async () => {
    await render(<WelcomeOverlay />);
    expect(await screen.findByText(TAGLINE_HEADLINE)).toBeTruthy();
    expect(screen.getByTestId('welcome-story-backdrop')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(mockRequireAuth).toHaveBeenCalledWith(expect.objectContaining({ kind: 'signin', resume: expect.any(Function) }));
    expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).toBe('1');
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.queryByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeNull();
  });
  it('does not treat /administrator as an admin route', async () => {
    mockPathname = '/administrator';
    await render(<WelcomeOverlay />);
    expect(await screen.findByText(TAGLINE_HEADLINE)).toBeTruthy();
  });
});
