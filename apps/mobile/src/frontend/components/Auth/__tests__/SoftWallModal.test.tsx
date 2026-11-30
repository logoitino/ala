/** Account creation keeps Google available without email fields or bank setup; age rules remain separate. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import * as RN from 'react-native';
const originalDimensions = { window: RN.Dimensions.get('window'), screen: RN.Dimensions.get('screen') };
let mockVisible = true;
let mockIntent: { kind: string } | null = { kind: 'signin' };
let mockPresentId = 1;
let mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
const mockClose = jest.fn();
const mockPlayClose = jest.fn((onSettled?: () => void) => { onSettled?.(); });
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => mockInsets }));
jest.mock('@/components/Onboarding/WelcomeBackdrop', () => ({ WelcomeBackdrop: () => { const { View } = require('react-native'); return <View testID="welcome-story-backdrop" />; } }));

import { SoftWallModal } from '@/components/Auth/SoftWallModal';

// `mock`-prefixed so Jest's hoisted mock factories below may close over them.
const mockSignInWithEmailPassword = jest.fn(async () => undefined);
const mockSignUpWithEmailPassword = jest.fn(async () => undefined);
const mockSignInWithMagicLink = jest.fn(async () => undefined);
const mockSignInWithGoogle = jest.fn(async () => undefined);

// The sheet only needs to be open and to hand back the auth calls it fires. Everything
// else stubbed here is a native module or a layout hook with no Node implementation.
jest.mock('@/context/SoftWallContext', () => ({
  useSoftWall: () => ({
    visible: mockVisible,
    intent: mockIntent,
    presentId: mockPresentId,
    close: mockClose,
  }),
}));

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    signInWithApple: jest.fn(),
    signInWithGoogle: mockSignInWithGoogle,
    signInWithMagicLink: mockSignInWithMagicLink,
    signInWithEmailPassword: mockSignInWithEmailPassword,
    signUpWithEmailPassword: mockSignUpWithEmailPassword,
    signInWithDemoAccount: jest.fn(),
  }),
}));

jest.mock('@/hooks/useSheetFrame', () => ({ useSheetFrame: () => ({ dock: {}, card: {} }) }));
// Motion uses requestAnimationFrame → setTimeout under the RN Jest preset; leave no pending
// frame after the suite or Jest exits 1 with a torn-down environment (CI source-release).
jest.mock('@/hooks/useFanSheetMotion', () => ({
  useFanSheetMotion: () => ({
    translateY: { value: 0 },
    backdropOpacity: { value: 1 },
    sheetStyle: {},
    backdropStyle: {},
    playOpen: jest.fn(),
    playClose: mockPlayClose,
    reduceMotion: true,
  }),
}));
jest.mock('@/services/TelemetryManager', () => ({ telemetry: { trackFeature: jest.fn() } }));
jest.mock('expo-blur', () => ({ BlurView: (props: any) => { const { View } = require('react-native'); return <View {...props} testID="contextual-account-blur" />; } }));
// MINOR-01: the under-13 device pause lives in AsyncStorage; keep it in memory per test (`?.`: the Supabase client
// reads storage while modules load, before this map exists).
const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStore?.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { mockStore?.set(key, value); }),
  removeItem: jest.fn(async (key: string) => { mockStore?.delete(key); }),
}));

const EMAIL = 'returning@family.com';
const PASSWORD = 'hunter2password';

// RNTL 14 is async: both `render` and `fireEvent` return promises.
async function openSheet() {
  await render(<SoftWallModal />);
}

async function typeEmail(email = EMAIL) {
  await fireEvent.changeText(screen.getByPlaceholderText('Email'), email);
}

async function openCreate() {
  await fireEvent.press(screen.getByLabelText('Create an account'));
}

async function typePassword(password = PASSWORD) {
  await fireEvent.changeText(screen.getByPlaceholderText('Password'), password);
}

const signInButton = () => screen.getByLabelText('Sign in with email and password');
const createButton = () => screen.getByLabelText('Create an account with email and password');
const magicButton = () => screen.getByLabelText('Send magic link email');
// MINOR-01: birth month and year replace the 13+ checkbox (compact dropdown scroll menus).
async function enterBirth(year: number | string = 1990, month = 'Apr') {
  await fireEvent.press(screen.getByLabelText('Choose birth month'));
  await fireEvent.press(screen.getByLabelText(month));
  await fireEvent.press(screen.getByLabelText('Choose birth year'));
  await fireEvent.press(screen.getByLabelText(String(year)));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockVisible = true; mockIntent = { kind: 'signin' }; mockPresentId = 1;
  mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  mockPlayClose.mockReset().mockImplementation(done => done?.());
  mockStore.clear();
});

afterEach(async () => {
  await cleanup();
  RN.Dimensions.set(originalDimensions);
  jest.restoreAllMocks();
});

describe('UX-25 story and bounded layout', () => {
  it('keeps the photo story through Sign in and Create, but other intents use contextual blur', async () => {
    await openSheet();
    expect(screen.getByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeTruthy();
    await openCreate();
    expect(screen.getByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeTruthy();
    for (const kind of ['browse', 'upload', 'malo']) {
      mockIntent = { kind }; mockPresentId += 1;
      await cleanup(); await openSheet();
      expect(screen.queryByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeNull();
      expect(screen.getByTestId('contextual-account-blur', { includeHiddenElements: true })).toBeTruthy();
    }
  });
  it('retains only the visual through cleared intent and exit, then drops it for a new presentation', async () => {
    let settled: (() => void) | undefined;
    mockPlayClose.mockImplementation(done => { settled = done; });
    const view = await render(<SoftWallModal />);
    mockVisible = false; mockIntent = null;
    await view.rerender(<SoftWallModal />);
    expect(screen.getByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeTruthy();
    await act(async () => settled?.());
    expect(screen.queryByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeNull();
    mockVisible = true; mockIntent = { kind: 'upload' }; mockPresentId += 1;
    await view.rerender(<SoftWallModal />);
    expect(screen.queryByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeNull();
  });
  it('a rapid new browse presentation never inherits outgoing Sign in artwork', async () => {
    mockPlayClose.mockImplementation(() => {});
    const view = await render(<SoftWallModal />);
    mockVisible = false; mockIntent = null; await view.rerender(<SoftWallModal />);
    mockVisible = true; mockIntent = { kind: 'browse' }; mockPresentId += 1;
    await view.rerender(<SoftWallModal />);
    expect(screen.queryByTestId('welcome-story-backdrop', { includeHiddenElements: true })).toBeNull();
  });
  it('bounds the sheet to the numeric viewport/safe area with the handle outside its shrinking body', async () => {
    mockInsets = { top: 24, bottom: 34, left: 0, right: 0 };
    RN.Dimensions.set({ window: { width: 320, height: 568, scale: 1, fontScale: 1 }, screen: { width: 320, height: 568, scale: 1, fontScale: 1 } });
    await openSheet(); await openCreate();
    let sheet = screen.getByLabelText('Close').parent;
    while (sheet && typeof StyleSheet.flatten(sheet.props.style)?.maxHeight !== 'number') sheet = sheet.parent;
    expect(StyleSheet.flatten(sheet?.props.style).maxHeight).toBe(486);
    let body = screen.getByPlaceholderText('Email').parent;
    while (body && body.props.keyboardShouldPersistTaps !== 'handled') body = body.parent;
    expect(StyleSheet.flatten(body?.props.style)).toEqual(expect.objectContaining({ flexShrink: 1, minHeight: 0 }));
    let handleParent = screen.getByLabelText('Close').parent;
    while (handleParent && handleParent !== body) handleParent = handleParent.parent;
    expect(handleParent).toBeNull();
    expect(mockSignUpWithEmailPassword).not.toHaveBeenCalled();
    expect(createButton()).toBeDisabled();
  });
});

describe('SoftWallModal email form', () => {
  it('lets a new user choose Google from Create an account without filling the email form', async () => {
    await openSheet();
    await openCreate();
    expect(createButton()).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('Continue with Google'));
    expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1);
    expect(mockSignUpWithEmailPassword).not.toHaveBeenCalled();
  });

  it('opens Create account when Google is turned off on the project', async () => {
    mockSignInWithGoogle.mockRejectedValueOnce(
      new Error('Google sign-in is turned off on the server. Create an account with email.'),
    );
    await openSheet();
    expect(screen.queryByLabelText('Choose birth month')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Continue with Google'));
    expect(await screen.findByText(/Google sign-in is turned off on the server/)).toBeTruthy();
    expect(await screen.findByLabelText('Choose birth month')).toBeTruthy();
    expect(screen.getByLabelText('Create an account with email and password')).toBeTruthy();
  });

  it('offers Google on web without an unsupported Apple button or requiring email fields', async () => {
    const originalOS = Platform.OS;
    try {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
      await openSheet();
      expect(screen.queryByLabelText('Continue with Apple')).toBeNull();
      expect(screen.getByText(/Google works for new and existing accounts when the project has it on/)).toBeTruthy();
      expect(screen.getByText('No bank details are needed to create your profile.')).toBeTruthy();
      await fireEvent.press(screen.getByLabelText('Continue with Google'));
      expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1);
      expect(mockSignUpWithEmailPassword).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });

  it('enables Sign in without an age checkbox, and actually signs in', async () => {
    await openSheet();
    await typeEmail();
    await typePassword();

    expect(screen.queryByLabelText('Birth year')).toBeNull();
    expect(signInButton()).toBeEnabled();

    await fireEvent.press(signInButton());
    expect(mockSignInWithEmailPassword).toHaveBeenCalledWith(EMAIL, PASSWORD);
  });

  it('shows why sign-in failed, keeps the form for a retry, and clears the message when it works', async () => {
    mockSignInWithEmailPassword.mockRejectedValueOnce(new Error('Invalid login credentials'));
    await openSheet();
    await typeEmail();
    await typePassword();

    await fireEvent.press(signInButton());
    expect(await screen.findByText('Invalid login credentials')).toBeTruthy();
    expect(signInButton()).toBeEnabled();

    await fireEvent.press(signInButton());
    expect(mockSignInWithEmailPassword).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Invalid login credentials')).toBeNull();
  });

  it('falls back to a plain message when the failure has no text', async () => {
    mockSignInWithEmailPassword.mockRejectedValueOnce('network down');
    await openSheet();
    await typeEmail();
    await typePassword();
    await fireEvent.press(signInButton());
    expect(await screen.findByText('Could not sign in.')).toBeTruthy();
  });

  it('keeps Create account disabled until a birth month and year are given', async () => {
    await openSheet();
    await typeEmail();
    await typePassword();
    await openCreate();

    expect(createButton()).toBeDisabled();

    await enterBirth();
    expect(createButton()).toBeEnabled();

    await fireEvent.press(createButton());
    expect(mockSignUpWithEmailPassword).toHaveBeenCalledWith(EMAIL, PASSWORD, { year: 1990, month: 4 });
  });

  it('refuses an under-13 date neutrally, creates nothing, and pauses this device', async () => {
    await openSheet();
    await typeEmail();
    await typePassword();
    await openCreate();
    await enterBirth(new Date().getFullYear() - 9, 'Jan');

    await fireEvent.press(createButton());
    expect(await screen.findByText("We can't create your account right now.")).toBeTruthy();
    expect(mockSignUpWithEmailPassword).not.toHaveBeenCalled();
    expect(createButton()).toBeDisabled();
    expect(mockStore.size).toBe(1);
  });

  it('keeps the magic link gated too, since signInWithOtp can create the account', async () => {
    await openSheet();
    await typeEmail();
    expect(screen.queryByLabelText('Send magic link email')).toBeNull();
    await openCreate();

    expect(magicButton()).toBeDisabled();

    await enterBirth();
    expect(magicButton()).toBeEnabled();
  });

  it('still requires a password for Sign in', async () => {
    await openSheet();
    await typeEmail();

    expect(signInButton()).toBeDisabled();
    await fireEvent.press(signInButton());
    expect(mockSignInWithEmailPassword).not.toHaveBeenCalled();
  });

  it('holds Create account to the 8-character policy while Sign in stays open', async () => {
    await openSheet();
    await typeEmail();
    await typePassword('short');

    expect(signInButton()).toBeEnabled();
    await openCreate();
    await enterBirth();

    expect(createButton()).toBeDisabled();
  });

  it('ignores a second tap that lands before the button re-renders as busy', async () => {
    let finish: () => void = () => undefined;
    mockSignInWithEmailPassword.mockImplementationOnce(() => new Promise<undefined>((resolve) => { finish = () => resolve(undefined); }));
    await openSheet();
    await typeEmail();
    await typePassword();

    // Two presses in the same frame: neither waits for React to re-render the button as disabled.
    const button = signInButton();
    await Promise.all([fireEvent.press(button), fireEvent.press(button)]);
    expect(mockSignInWithEmailPassword).toHaveBeenCalledTimes(1);

    await act(async () => finish());
  });
});
