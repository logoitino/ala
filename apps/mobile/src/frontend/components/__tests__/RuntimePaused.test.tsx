/** UX-29 preserves the inherited canvas and opaque recovery card; web/native/operator copy and existing return actions remain. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, View } from 'react-native';
import { FOCAL } from '@/theme/motion';
import { RuntimePaused } from '@/components/RuntimePaused';

const mockReplace = jest.fn(), mockPush = jest.fn();
let mockAdmin = false;
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, push: mockPush }) }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isAdmin: mockAdmin }) }));
jest.mock('@/context/AppRuntimeContext', () => ({ useAppRuntime: () => ({ live: {} }) }));
jest.mock('@/lib/runtime', () => ({ firstEnabledFanHref: () => '/activity' }));
jest.mock('@/hooks/useViewerSport', () => ({ useViewerSport: () => 'football' }));
jest.mock('@/components/Effects/SportField', () => ({ SportField: () => null }));
const original = Platform.OS;
afterEach(() => { Object.defineProperty(Platform, 'OS', { configurable: true, value: original }); mockAdmin = false; jest.clearAllMocks(); });
const setPlatform = (os: string) => Object.defineProperty(Platform, 'OS', { configurable: true, value: os });

it('inherits a custom parent canvas while keeping the original opaque readable recovery card', async () => {
  setPlatform('web');
  const background = FOCAL.videoBase;
  await render(<View style={{ backgroundColor: background }}><RuntimePaused title="Paused feature" lede="Publish in Features" /></View>);
  const copy = screen.getByRole('header', { name: 'Paused feature' });
  let card = copy.parent;
  while (card && !StyleSheet.flatten(card.props.style)?.backgroundColor) card = card.parent;
  expect(StyleSheet.flatten(card?.props.style).backgroundColor).toBe(FOCAL.mistGold);
  let scroll = copy.parent;
  while (scroll && !scroll.props.contentContainerStyle) scroll = scroll.parent;
  expect(StyleSheet.flatten(scroll?.props.style).backgroundColor).toBeUndefined();
  let parentCanvas = scroll?.parent;
  while (parentCanvas && !StyleSheet.flatten(parentCanvas.props.style)?.backgroundColor) parentCanvas = parentCanvas.parent;
  expect(StyleSheet.flatten(parentCanvas?.props.style).backgroundColor).toBe(background);
  const content = StyleSheet.flatten(scroll?.props.contentContainerStyle);
  expect(content.backgroundColor).toBeUndefined(); expect(content.flexGrow).toBe(1);
  expect(content.height).toBeUndefined();
  expect(screen.queryByLabelText('Open Features')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Return to app'));
  expect(mockReplace).toHaveBeenCalledWith('/activity');
});
it('gives web fans a clear recovery action without exposing operator guidance', async () => {
  setPlatform('web');
  await render(<RuntimePaused title="Drip is paused" lede="Publish in Features" />);
  expect(screen.getByText('This part of Tapua’i is currently unavailable. Please check back later.')).toBeTruthy();
  expect(screen.queryByText('Publish in Features')).toBeNull();
  expect(screen.queryByLabelText('Open Features')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Return to app'));
  expect(mockReplace).toHaveBeenCalledWith('/activity');
});

it('retains the operator instruction and existing desk action on web', async () => {
  setPlatform('web'); mockAdmin = true;
  await render(<RuntimePaused title="Drip is paused" lede="Publish in Features" />);
  expect(screen.getByText('Publish in Features')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Open Features'));
  expect(mockPush).toHaveBeenCalledWith('/admin/features');
});

it.each(['ios', 'android'])('retains the original %s fan copy and action', async os => {
  setPlatform(os);
  await render(<RuntimePaused title="Drip is paused" lede="Publish in Features" />);
  expect(screen.getByText('This surface is off right now. It comes back after Admin publishes it live.')).toBeTruthy();
  expect(screen.getByLabelText('Back to Home')).toBeTruthy();
});
