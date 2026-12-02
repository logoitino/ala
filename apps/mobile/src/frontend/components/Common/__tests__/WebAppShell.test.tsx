/**
 * WebAppShell: native pass-through; web ≥820 gets desktop rails after mount effects.
 * Tablet extras are mounted only while open, close on navigation, and reset when leaving tablet mode.
 * SSR / first-paint sameness is covered by deferring desktop on `layoutReady`.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, Text, StyleSheet } from 'react-native';
let mockPath = '/';
let mockLocal = true;
let mockMatchups = true;
let mockBoosters = true;
let mockReady = true;
let mockAge = false;
let mockBirth: object | null = null;
let mockAccount = 'one';
const mockRailRenders: Array<{ path: string; account: string }> = [];
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
jest.mock('@/context/AppRuntimeContext', () => ({ useAppRuntime: () => ({ live: { tabs: { local: mockLocal }, layouts: { liveMatches: mockMatchups, topBoosters: mockBoosters } } }) }));

import { WebAppShell } from '@/components/Common/WebAppShell';

jest.mock('@/components/Common/DesktopLeftRail', () => ({
  DesktopLeftRail: () => {
    const { Text } = require('react-native');
    return <Text>Left rail</Text>;
  },
}));

jest.mock('@/components/Common/DesktopRightRail', () => ({
  desktopExtrasPanels: (pathname: string, live: unknown) => jest.requireActual('@/components/Common/DesktopRightRail').desktopExtrasPanels(pathname, live),
  DesktopRightRail: ({ onNavigate }: { onNavigate?: () => void }) => {
    const { Text, Pressable } = require('react-native');
    mockRailRenders.push({ path: mockPath, account: mockAccount });
    return <><Text>Right rail</Text><Pressable accessibilityRole="button" accessibilityLabel="Choose extras destination" onPress={onNavigate} /></>;
  },
}));

let mockGuest=false;
jest.mock('@/context/AuthContext',()=>({useAuth:()=>({accountReady:mockReady&&!mockGuest,needsAgeConfirmation:mockAge,birthPrompt:mockBirth,isGuest:mockGuest,loading:false,session:mockGuest?null:{user:{id:mockAccount}}})}));
const windowDimensions = jest.spyOn(require('react-native'), 'useWindowDimensions');

function viewport(width: number) {
  windowDimensions.mockReturnValue({ width, height: 900, scale: 1, fontScale: 1 });
}

describe('WebAppShell', () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    viewport(1440);
    mockGuest=false; mockPath='/'; mockLocal=true; mockMatchups=true; mockBoosters=true;
    mockReady=true; mockAge=false; mockBirth=null; mockAccount='one';
  });

  it('passes children through on native', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    viewport(1440);
    await render(
      <WebAppShell>
        <Text>Home</Text>
      </WebAppShell>,
    );
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.queryByLabelText("Tapua'i web app")).toBeNull();
  });

  it('uses three-panel chrome on wide Expo web after mount', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    viewport(1440);
    await render(
      <WebAppShell>
        <Text>Home</Text>
      </WebAppShell>,
    );
    expect(await screen.findByLabelText("Tapua'i web app")).toBeTruthy();
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByText('Left rail')).toBeTruthy();
    expect(screen.getByText('Right rail')).toBeTruthy();
  });

  it('uses icon rail + extras toggle on tablet Expo web', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    viewport(900);
    await render(
      <WebAppShell>
        <Text>Home</Text>
      </WebAppShell>,
    );
    expect(await screen.findByLabelText("Tapua'i web app")).toBeTruthy();
    expect(screen.getByText('Left rail')).toBeTruthy();
    expect(screen.getByLabelText('Open extras panel')).toBeTruthy();
  });

  it('stays full-bleed on phone Expo web', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    viewport(390);
    await render(
      <WebAppShell>
        <Text>Home</Text>
      </WebAppShell>,
    );
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.queryByLabelText("Tapua'i web app")).toBeNull();
  });

  it('loads the tablet drawer on demand and closes it after navigation', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    viewport(900);
    await render(<WebAppShell><Text>Home</Text></WebAppShell>);
    expect(screen.queryByText('Right rail')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Open extras panel'));
    expect(await screen.findByText('Right rail')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Explore Tapua’i' })).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Choose extras destination'));
    expect(screen.queryByText('Right rail')).toBeNull();
  });

  it.each(['/local', '/local/index'])('reclaims right-side space on %s without an empty Extras affordance', async path => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    mockPath = path; viewport(1440);
    const view = await render(<WebAppShell><Text>Local content</Text></WebAppShell>);
    expect(screen.getByText('Left rail')).toBeTruthy(); expect(screen.queryByText('Right rail')).toBeNull();
    viewport(900); await view.rerender(<WebAppShell><Text>Local content</Text></WebAppShell>);
    expect(screen.queryByLabelText('Open extras panel')).toBeNull();
  });
  it('does not allocate empty extras when both panel flags or Local are off', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    viewport(1440); mockMatchups = false; mockBoosters = false;
    const view = await render(<WebAppShell><Text>Page</Text></WebAppShell>);
    expect(screen.queryByText('Right rail')).toBeNull();
    viewport(900); await view.rerender(<WebAppShell><Text>Page</Text></WebAppShell>);
    expect(screen.queryByLabelText('Open extras panel')).toBeNull();
    mockMatchups = true; mockBoosters = true; mockLocal = false;
    await view.rerender(<WebAppShell><Text>Page</Text></WebAppShell>);
    expect(screen.queryByLabelText('Open extras panel')).toBeNull();
  });
  it.each(['route', 'flags', 'account', 'setup', 'age', 'birth', 'guest'])('closes an open tablet drawer on %s change and does not revive it on return', async reason => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' }); viewport(900);
    const view = await render(<WebAppShell><Text>Page</Text></WebAppShell>);
    await fireEvent.press(screen.getByLabelText('Open extras panel'));
    expect(screen.getByText('Right rail')).toBeTruthy();
    if (reason === 'route') mockPath = '/local';
    if (reason === 'flags') { mockMatchups = false; mockBoosters = false; }
    if (reason === 'account') mockAccount = 'two';
    if (reason === 'setup') mockReady = false;
    if (reason === 'age') mockAge = true;
    if (reason === 'birth') mockBirth = {};
    if (reason === 'guest') mockGuest = true;
    await view.rerender(<WebAppShell><Text>Page</Text></WebAppShell>);
    expect(screen.queryByText('Right rail')).toBeNull();
    mockPath = '/'; mockMatchups = true; mockBoosters = true; mockAccount = 'one'; mockReady = true; mockAge = false; mockBirth = null; mockGuest = false;
    await view.rerender(<WebAppShell><Text>Page</Text></WebAppShell>);
    expect(screen.queryByText('Right rail')).toBeNull();
  });
  it.each(['route', 'account'])('never mounts the old drawer during the new eligible %s render', async reason => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' }); viewport(900);
    const view = await render(<WebAppShell><Text>Page</Text></WebAppShell>);
    await fireEvent.press(screen.getByLabelText('Open extras panel'));
    expect(screen.getByText('Right rail')).toBeTruthy();
    mockRailRenders.length = 0;
    if (reason === 'route') mockPath = '/activity'; else mockAccount = 'two';
    await view.rerender(<WebAppShell><Text>Page</Text></WebAppShell>);
    expect(mockRailRenders).toEqual([]);
    expect(screen.queryByText('Right rail')).toBeNull();
  });
  it('widens the desktop shell without changing tablet drawer width', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' }); viewport(1680);
    const view = await render(<WebAppShell><Text>Page</Text></WebAppShell>);
    let row = screen.getByText('Page').parent;
    while (row && !StyleSheet.flatten(row.props.style)?.maxWidth) row = row.parent;
    expect(StyleSheet.flatten(row?.props.style).maxWidth).toBe(1680);
    viewport(900); await view.rerender(<WebAppShell><Text>Page</Text></WebAppShell>);
    await fireEvent.press(screen.getByLabelText('Open extras panel'));
    let panel = screen.getByRole('header', { name: 'Explore Tapua’i' }).parent;
    while (panel && StyleSheet.flatten(panel.props.style)?.width !== 420) panel = panel.parent;
    expect(StyleSheet.flatten(panel?.props.style).width).toBe(420);
  });
  it('does not reopen an old drawer after switching through desktop mode', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    viewport(900);
    const view = await render(<WebAppShell><Text>Home</Text></WebAppShell>);
    await fireEvent.press(screen.getByLabelText('Open extras panel'));
    expect(await screen.findByText('Right rail')).toBeTruthy();
    viewport(1440);
    await view.rerender(<WebAppShell><Text>Home</Text></WebAppShell>);
    viewport(900);
    await view.rerender(<WebAppShell><Text>Home</Text></WebAppShell>);
    expect(screen.queryByText('Right rail')).toBeNull();
  });

});

it('guest web does not mount desktop discovery data or navigation rails',async()=>{Object.defineProperty(Platform,'OS',{configurable:true,value:'web'});viewport(1440);mockGuest=true;await render(<WebAppShell><Text>Preview</Text></WebAppShell>);expect(screen.getByText('Preview')).toBeTruthy();expect(screen.queryByText('Left rail')).toBeNull();expect(screen.queryByText('Right rail')).toBeNull();});
