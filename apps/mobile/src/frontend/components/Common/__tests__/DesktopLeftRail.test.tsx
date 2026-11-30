/**
 * Desktop left rail: Schools → /local/directory when Local is on; Local path match excludes directory.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: jest.fn() }) }));

const mockPush = jest.fn();
let mockPathname = '/';
let mockRoles: string[] = [];
let mockGuest = true;
let mockLocalOn = true;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => mockPathname,
}));

jest.mock('@/hooks/useAppViewport', () => ({
  useWebDesktopMode: () => 'desktop',
}));

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    roles: mockRoles,
    isGuest: mockGuest,
    isAdmin: false,
  }),
}));

jest.mock('@/context/AppRuntimeContext', () => ({
  useAppRuntime: () => ({
    live: {
      tabs: {
        home: true,
        local: mockLocalOn,
        spotlight: true,
        drip: true,
        activity: true,
        profile: true,
      },
    },
  }),
}));

jest.mock('@expo/vector-icons/Ionicons', () => {
  const { Text } = require('react-native');
  return function IoniconsMock({ name }: { name: string }) {
    return <Text>{name}</Text>;
  };
});

import { DesktopLeftRail } from '@/components/Common/DesktopLeftRail';

describe('DesktopLeftRail', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockPathname = '/';
    mockLocalOn = true; mockRoles = []; mockGuest = true;
  });

  it('shows Schools and opens /local/directory', async () => {
    await render(<DesktopLeftRail />);
    fireEvent.press(screen.getByLabelText('Schools'));
    expect(mockPush).toHaveBeenCalledWith('/local/directory');
  });

  it('places Account settings in the rail and exposes guest sign in', async () => {
    await render(<DesktopLeftRail />);
    await fireEvent.press(screen.getByRole('button', { name: 'Account settings' }));
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('Athletes worth cheering for.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
  });

  it('hides Local and Schools when tabs.local is off', async () => {
    mockLocalOn = false;
    await render(<DesktopLeftRail />);
    expect(screen.queryByLabelText('Schools')).toBeNull();
    expect(screen.queryByLabelText('Local')).toBeNull();
  });

  it.each([false, true])('shows one Booster destination and its qualification, booster role=%s', async booster => {
    mockGuest = false; mockRoles = booster ? ['booster'] : ['fan'];
    await render(<DesktopLeftRail />);
    const label = booster ? 'Booster' : 'Open Booster HQ';
    expect(screen.getAllByRole('link', { name: label })).toHaveLength(1);
    const description = screen.getByText('Program donations are web checkout only.');
    const link = screen.getByRole('link', { name: label });
    expect(description).toBeTruthy();
    expect(link.props['aria-describedby']).toBe(description.props.nativeID);
    expect(description.props.nativeID).toEqual(expect.any(String));
    if (booster) expect(screen.queryByLabelText('Open Booster HQ')).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: label }));
    expect(mockPush).toHaveBeenCalledWith('/booster');
    expect(screen.getByRole('link', { name: 'Profile' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Drip' })).toBeTruthy();
  });
  it.each([false, true])('keeps tablet Booster disclosure touch/keyboard/hover discoverable, booster role=%s', async booster => {
    mockGuest = false; mockRoles = booster ? ['booster'] : ['fan'];
    await render(<DesktopLeftRail compact />);
    const label = booster ? 'Booster' : 'Open Booster HQ';
    const link = screen.getByRole('link', { name: label });
    const info = screen.getByRole('button', { name: 'Booster checkout information' });
    const text = 'Program donations are web checkout only.';
    const description = screen.getByText(text, { includeHiddenElements: true });
    expect(link.props['aria-describedby']).toBe(description.props.nativeID);
    expect(info.props['aria-describedby']).toBe(description.props.nativeID);
    expect(screen.queryByText(text)).toBeNull();
    await fireEvent.press(info); expect(screen.getByText(text)).toBeTruthy();
    expect(info.props.accessibilityState.expanded).toBe(true);
    await fireEvent(info, 'blur'); expect(screen.queryByText(text)).toBeNull();
    await fireEvent(info, 'hoverIn'); expect(screen.getByText(text)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(link); expect(mockPush).toHaveBeenCalledWith('/booster');
    expect(screen.getAllByRole('link', { name: label })).toHaveLength(1);
  });
  it('selects Schools on the directory path without selecting Local', async () => {
    mockPathname = '/local/directory';
    await render(<DesktopLeftRail />);
    expect(screen.getByLabelText('Schools').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByLabelText('Local').props.accessibilityState).toEqual({ selected: false });
  });
});
