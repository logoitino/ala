/**
 * UX-27 preserves one story/action subtree while constraining only wide-web layout and overflow.
 * Current owner-approved brand text stays plain beneath the mission, not another heading.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GUEST_PREVIEW_HIGHLIGHTS } from '@tapuai/shared-types';
import { Dimensions, Platform, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
const originalOS = Platform.OS;
const originalDimensions = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
let mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
function viewport(width: number, height = 900, os = 'web') {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
  Dimensions.set({ window: { width, height, scale: 1, fontScale: 1 }, screen: { width, height, scale: 1, fontScale: 1 } });
}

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
  useSafeAreaInsets: () => mockInsets,
}));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));

describe('WelcomeOverlay brand message', () => {
  beforeEach(async () => {
    mockPathname = '/';
    mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
    mockNavigate.mockClear(); mockRequireAuth.mockClear();
    await AsyncStorage.clear();
  });

  afterEach(async () => {
    await cleanup();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    Dimensions.set(originalDimensions);
  });
  it.each([[819, false, 0], [820, true, 32], [1279, true, 32], [1280, true, 48]])('keeps the web %s boundary and safe scroll/story contract', async (width, wide, gutter) => {
    viewport(Number(width)); mockInsets = { top: 24, bottom: 34, left: 0, right: 0 };
    await render(<WelcomeOverlay />);
    expect(await screen.findByText(TAGLINE_HEADLINE)).toBeTruthy();
    const story = screen.getByTestId('welcome-story');
    const style = StyleSheet.flatten(story.props.style);
    const scroll = screen.queryByTestId('welcome-desktop-scroll');
    expect(Boolean(scroll)).toBe(wide);
    expect(screen.getAllByTestId('welcome-story')).toHaveLength(1);
    if (wide) {
      expect(style).toEqual(expect.objectContaining({ maxWidth: 600, width: '100%', flexBasis: 'auto', flexShrink: 0, paddingHorizontal: 0, paddingBottom: 0 }));
      expect(style.minHeight).toBeUndefined();
      expect(StyleSheet.flatten(scroll!.props.contentContainerStyle)).toEqual(expect.objectContaining({ flexGrow: 1, paddingHorizontal: gutter, paddingTop: 48, paddingBottom: 66 }));
    } else {
      expect(style.maxWidth).toBeUndefined(); expect(style.minHeight).toBe(450); expect(style.paddingBottom).toBe(66); expect(style.paddingHorizontal).toBe(24);
    }
    expect(screen.getByText(`Preview up to ${GUEST_PREVIEW_HIGHLIGHTS} public Highlights. Sign in to explore profiles and the rest of Tapua’i.`)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Watch highlights' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });
  it('does not switch a wide native device to desktop layout', async () => {
    viewport(1728, 900, 'ios'); await render(<WelcomeOverlay />);
    expect(await screen.findByText(TAGLINE_HEADLINE)).toBeTruthy();
    expect(screen.queryByTestId('welcome-desktop-scroll')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('welcome-story').props.style).minHeight).toBe(450);
  });
  it('retains the wide web Sign in intent and dismisses the same single story', async () => {
    viewport(1728); await render(<WelcomeOverlay />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Sign in' }));
    expect(mockRequireAuth).toHaveBeenCalledWith(expect.objectContaining({ kind: 'signin', resume: expect.any(Function) }));
    expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).toBe('1');
    expect(screen.queryByText(TAGLINE_HEADLINE)).toBeNull(); expect(mockNavigate).not.toHaveBeenCalled();
  });
  it('keeps a wide-web admin visit unseen, then routes Watch to the unchanged Highlights entry', async () => {
    viewport(1728); mockPathname = '/admin'; const view = await render(<WelcomeOverlay />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(TAGLINE_HEADLINE)).toBeNull(); expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).toBeNull();
    mockPathname = '/local'; await view.rerender(<WelcomeOverlay />);
    await fireEvent.press(screen.getByRole('button', { name: 'Watch highlights' }));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/', params: { welcome: 'highlights' } });
    expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).toBe('1');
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
