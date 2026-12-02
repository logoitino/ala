/** UX-24 dark empty-feed recovery keeps existing Beyond/upload actions and readable bounded labels. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { HomeFeedEmpty } from '../HomeFeedEmpty';
import { DEFAULT_APP_RUNTIME } from '@/lib/runtime';
import { impactPress } from '@/lib/haptics';
import type { useRouter } from 'expo-router';
jest.mock('@expo/vector-icons/Ionicons', () => 'Ionicons');
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
const upload = jest.fn(), push = jest.fn();
const router = { push } as unknown as ReturnType<typeof useRouter>;
const runtime = { ...DEFAULT_APP_RUNTIME, tabs: { ...DEFAULT_APP_RUNTIME.tabs, upload: true } };
beforeEach(() => jest.clearAllMocks());
it('keeps Beyond recovery actions parent-bounded and dispatches existing handlers and haptics', async () => {
  await render(<HomeFeedEmpty emptyCopy="No workout or service clips yet." feedFilter="beyond" runtime={runtime} openUpload={upload} router={router} />);
  const button = screen.getByRole('button', { name: 'Share a clip' });
  const link = screen.getByRole('link', { name: 'Open Beyond the Game' });
  for (const control of [button, link]) {
    const box = StyleSheet.flatten(control.props.style);
    expect(box.maxWidth).toBe('100%'); expect(box.minHeight).toBeGreaterThanOrEqual(44); expect(box.minWidth).toBeGreaterThanOrEqual(44);
    const text = screen.getByText(control.props.accessibilityLabel);
    const style = StyleSheet.flatten(text.props.style);
    expect(style.textAlign).toBe('center'); expect(style.flexShrink).toBe(1); expect(style.maxWidth).toBe('100%');
    expect(text.props.numberOfLines).toBeUndefined(); expect(text.props.adjustsFontSizeToFit).not.toBe(true);
  }
  await fireEvent.press(button); expect(upload).toHaveBeenCalledTimes(1); expect(impactPress).toHaveBeenLastCalledWith('light');
  await fireEvent.press(link); expect(push).toHaveBeenCalledTimes(1); expect(push).toHaveBeenCalledWith('/beyond'); expect(impactPress).toHaveBeenLastCalledWith('selection');
});
it('Upload pause hides only Share and other feed filters do not acquire extra actions', async () => {
  const view = await render(<HomeFeedEmpty emptyCopy="Current recovery copy" feedFilter="beyond" runtime={{ ...runtime, tabs: { ...runtime.tabs, upload: false } }} openUpload={upload} router={router} />);
  expect(screen.queryByRole('button', { name: 'Share a clip' })).toBeNull(); expect(screen.getByRole('link', { name: 'Open Beyond the Game' })).toBeTruthy();
  await view.rerender(<HomeFeedEmpty emptyCopy="Current recovery copy" feedFilter="home" runtime={runtime} openUpload={upload} router={router} />);
  expect(screen.getByRole('header', { name: 'Current recovery copy' })).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull(); expect(screen.queryByRole('link')).toBeNull();
  expect(upload).not.toHaveBeenCalled(); expect(push).not.toHaveBeenCalled();
});
