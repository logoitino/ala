/** UX-29 protects the shared canvas contract for fan tabs and role screens; explicit night media remains intentional. */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { ScreenShell } from '../ScreenShell';
import { TabScreen } from '../TabScreen';
import { colors } from '@/constants/theme';
let mockPath = '/local';
let mockBackground = colors.background;
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
jest.mock('@/context/AppRuntimeContext', () => ({ useAppRuntime: () => ({ live: { theme: { background: mockBackground } } }) }));
jest.mock('@/context/FanNavigationContext', () => ({ useFanDockHeight: () => 80 }));
jest.mock('@/services/supportRuntime', () => ({ supportFeatureForPath: () => 'fixture' }));
jest.mock('@/components/Common/FeatureBoundary', () => ({ FeatureBoundary: ({ children }: any) => children }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: require('react-native').View }, useReducedMotion: () => false, FadeIn: { duration: () => ({}) }, FadeOut: { duration: () => ({}) } }));
function shellStyle() {
  let shell = screen.getByText('Current screen').parent;
  while (shell && !shell.props.edges) shell = shell.parent;
  return StyleSheet.flatten(shell?.props.style);
}
beforeEach(() => { mockBackground = colors.background; });
it.each(['/local', '/activity', '/profile', '/receipts', '/drip', '/spotlight'])('uses the same published/default canvas for %s', async path => {
  mockPath = path; mockBackground = '#E9F0EC';
  await render(<TabScreen><Text>Current screen</Text></TabScreen>);
  expect(shellStyle().backgroundColor).toBe(mockBackground);
  expect(shellStyle().paddingBottom).toBe(80);
});
it.each(['/parent', '/booster', '/sponsor', '/operator', '/admin'])('preserves the same canvas contract on %s role screens', async path => {
  mockPath = path; mockBackground = '#E9F0EC';
  await render(<ScreenShell><Text>Current screen</Text></ScreenShell>);
  expect(shellStyle().backgroundColor).toBe(mockBackground);
});
it('preserves intentional full-height night media and explicit caller surfaces', async () => {
  mockPath = '/';
  const view = await render(<TabScreen dark><Text>Current screen</Text></TabScreen>);
  expect(shellStyle().backgroundColor).toBe(colors.night);
  expect(shellStyle().paddingBottom).toBe(0);
  await view.unmount();
  await render(<ScreenShell style={{ backgroundColor: colors.videoSurface }}><Text>Current screen</Text></ScreenShell>);
  expect(shellStyle().backgroundColor).toBe(colors.videoSurface);
});
