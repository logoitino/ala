/** UX-22 tab entry fades without moving content, changing the dock, or bypassing feature containment. */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { TabScreen } from '../TabScreen';
let mockReduced = false;
const mockBoundary = jest.fn();
jest.mock('expo-router', () => ({ usePathname: () => '/activity' }));
jest.mock('@/context/AppRuntimeContext', () => ({ useAppRuntime: () => ({ live: { theme: { background: '#F7F6F2' } } }) }));
jest.mock('@/context/FanNavigationContext', () => ({ useFanDockHeight: () => 118 }));
jest.mock('@/services/supportRuntime', () => ({ supportFeatureForPath: () => 'activity' }));
jest.mock('@/components/Common/FeatureBoundary', () => ({ FeatureBoundary: (props: { children: React.ReactNode }) => { mockBoundary(props); return props.children; } }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true, default: { View: require('react-native').View }, useReducedMotion: () => mockReduced,
  FadeIn: { duration: (duration: number) => ({ kind: 'fade-in', duration }) },
  FadeOut: { duration: (duration: number) => ({ kind: 'fade-out', duration }) },
  FadeInDown: { duration: () => { throw new Error('Tab entry must not translate'); } },
}));
it.each([false, true])('fades in place with reduced motion=%s and retains feature/dock contracts', async (reduced) => {
  mockReduced = reduced;
  await render(<TabScreen><Text>Current tab</Text></TabScreen>);
  let scene = screen.getByText('Current tab').parent;
  while (scene && !scene.props.entering) scene = scene.parent;
  expect(scene?.props.entering).toEqual({ kind: 'fade-in', duration: reduced ? 80 : 160 });
  expect(scene?.props.exiting).toEqual({ kind: 'fade-out', duration: 100 });
  let shell = scene?.parent;
  while (shell && !shell.props.edges) shell = shell.parent;
  expect(shell?.props.edges).toEqual(['top', 'left', 'right']);
  expect(StyleSheet.flatten(shell?.props.style).paddingBottom).toBe(118);
  expect(mockBoundary).toHaveBeenLastCalledWith(expect.objectContaining({ feature: 'activity', resetKey: '/activity' }));
});
it('keeps dark media full-height without a top safe-area inset', async () => {
  await render(<TabScreen dark><Text>Dark media</Text></TabScreen>);
  let shell = screen.getByText('Dark media').parent;
  while (shell && !shell.props.edges) shell = shell.parent;
  expect(shell?.props.edges).toEqual(['left', 'right']);
  expect(StyleSheet.flatten(shell?.props.style).paddingBottom).toBe(0);
});
