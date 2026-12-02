/** UX-30 protects short-menu source budgets and the existing deferred native-modal action sequence. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { ProfileMenuSheet } from '../ProfileMenuSheet';
// UX-42: native sheet dock keeps its pre-density 6pt bottom clearance plus safe inset.
const originalDimensions = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
let mockInsets = { top: 24, bottom: 34, left: 0, right: 0 };
let mockSettle: (() => void) | undefined;
const mockOpen = jest.fn(), mockClose = jest.fn((done?: () => void) => { mockSettle = done; });
jest.mock('@/hooks/useFanSheetMotion', () => ({ useFanSheetMotion: () => ({ sheetStyle: {}, backdropStyle: {}, playOpen: mockOpen, playClose: mockClose }) }));
jest.mock('@/hooks/useAppViewport', () => ({ useAppViewportWidth: () => 320 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => mockInsets }));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));
jest.mock('react-native/Libraries/Modal/Modal', () => ({ __esModule: true, default: function ModalFixture(props: any) { const { View } = require('react-native'); return <View {...props} testID="profile-native-modal-fixture">{props.children}</View>; } }));
beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); mockSettle = undefined; mockInsets = { top: 24, bottom: 34, left: 0, right: 0 }; });
afterEach(async () => { await cleanup(); jest.clearAllTimers(); jest.useRealTimers(); Dimensions.set(originalDimensions); });
function menuParts() {
  const sheet = screen.getByText('Settings').parent!;
  let list = screen.getByLabelText('Existing nested action').parent;
  while (list && !list.props.contentContainerStyle) list = list.parent;
  return { sheet: StyleSheet.flatten(sheet.props.style), list: StyleSheet.flatten(list?.props.style) };
}
it('subtracts the actual dock padding and has no forced list floor in a short viewport', async () => {
  Dimensions.set({ window: { width: 320, height: 320, scale: 1, fontScale: 1 }, screen: { width: 320, height: 320, scale: 1, fontScale: 1 } });
  await render(<ProfileMenuSheet visible onClose={jest.fn()} items={[{ id: 'nested', label: 'Existing nested action', onPress: jest.fn() }]} />);
  const parts = menuParts();
  expect(parts.sheet.maxHeight).toBe(320 - 24 - (34 + 6) - 16);
  expect(parts.list.maxHeight).toBe(Math.max(0, Math.min(320 * 0.52, 320 - 24 - (34 + 6) - 210)));
  expect(parts.list).toMatchObject({ flexShrink: 1, minHeight: 0 });
  expect(screen.getAllByRole('button', { name: 'Close' }).length).toBeGreaterThanOrEqual(1);
});
it('runs a selected nested action only once after animation and the current modal dismisses', async () => {
  const onClose = jest.fn(), after = jest.fn();
  await render(<ProfileMenuSheet visible onClose={onClose} items={[{ id: 'nested', label: 'Existing nested action', onPress: after }]} />);
  await fireEvent.press(screen.getByLabelText('Existing nested action'));
  await fireEvent.press(screen.getByLabelText('Existing nested action'));
  expect(mockClose).toHaveBeenCalledTimes(1); expect(after).not.toHaveBeenCalled(); expect(onClose).not.toHaveBeenCalled();
  await act(async () => mockSettle?.());
  expect(onClose).toHaveBeenCalledTimes(1); expect(after).not.toHaveBeenCalled();
  await fireEvent(screen.getByTestId('profile-native-modal-fixture'), 'dismiss');
  expect(after).toHaveBeenCalledTimes(1);
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(after).toHaveBeenCalledTimes(1); expect(onClose).toHaveBeenCalledTimes(1);
});
it('retains the platform fallback when no native dismiss callback arrives', async () => {
  const onClose = jest.fn(), after = jest.fn();
  await render(<ProfileMenuSheet visible onClose={onClose} items={[{ id: 'nested', label: 'Existing nested action', onPress: after }]} />);
  await fireEvent.press(screen.getByLabelText('Existing nested action'));
  expect(after).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(after).toHaveBeenCalledTimes(1); expect(onClose).toHaveBeenCalledTimes(1);
});
