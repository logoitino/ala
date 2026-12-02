/** UX-24 compact recovery hierarchy and bounded labels retain fan/admin eligibility and original actions. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { EmptyState } from '../EmptyState';
import { SECTION_HEADING, TYPE, FONT } from '@/theme/fonts';
import { impactPress } from '@/lib/haptics';
let mockAdmin = false;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isAdmin: mockAdmin }) }));
jest.mock('@/hooks/useViewerSport', () => ({ useViewerSport: () => 'football' }));
jest.mock('@/components/Effects/SportField', () => ({ SportField: () => null }));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
beforeEach(() => { jest.clearAllMocks(); mockAdmin = false; });
const fanLabel = 'Try loading the current Highlights again';
const adminLabel = 'Open the existing Highlights review desk';
function assertAction(label: string) {
  const button = screen.getByRole('button', { name: label });
  const target = StyleSheet.flatten(button.props.style);
  expect(target.maxWidth).toBe('100%'); expect(target.minWidth).toBeGreaterThanOrEqual(44); expect(target.minHeight).toBeGreaterThanOrEqual(44);
  const text = screen.getByText(label), ink = StyleSheet.flatten(text.props.style);
  expect(text.props.numberOfLines).toBeUndefined(); expect(text.props.adjustsFontSizeToFit).not.toBe(true);
  expect(ink.textAlign).toBe('center'); expect(ink.flexShrink).toBe(1); expect(ink.maxWidth).toBe('100%');
}
it('uses shared compact section hierarchy while retaining complete ordinary title and supporting copy', async () => {
  const view = await render(<EmptyState compact title="Highlights are unavailable" lede="Your previous choices are preserved. Try again when you are ready." />);
  const heading = StyleSheet.flatten(screen.getByRole('header', { name: 'Highlights are unavailable' }).props.style);
  expect(heading.fontFamily).toBe(SECTION_HEADING.fontFamily); expect(heading.fontSize).toBe(TYPE.section.fontSize);
  expect(screen.getByText('Your previous choices are preserved. Try again when you are ready.').props.numberOfLines).toBeUndefined();
  await view.rerender(<EmptyState title="Highlights are unavailable" />);
  const ordinary = StyleSheet.flatten(screen.getByRole('header', { name: 'Highlights are unavailable' }).props.style);
  expect(ordinary.fontFamily).toBe(FONT.extrabold); expect(ordinary.fontSize).toBe(TYPE.title.fontSize);
});
it('bounds long fan/admin labels and dispatches only the original action and desk route', async () => {
  mockAdmin = true; const action = jest.fn();
  await render(<EmptyState compact title="Missing source" actionLabel={fanLabel} onAction={action} adminHref="/admin/highlights" adminLabel={adminLabel} />);
  assertAction(fanLabel); assertAction(adminLabel);
  await fireEvent.press(screen.getByRole('button', { name: fanLabel }));
  expect(action).toHaveBeenCalledTimes(1); expect(mockPush).not.toHaveBeenCalled(); expect(impactPress).toHaveBeenLastCalledWith('medium');
  await fireEvent.press(screen.getByRole('button', { name: adminLabel }));
  expect(mockPush).toHaveBeenCalledTimes(1); expect(mockPush).toHaveBeenCalledWith('/admin/highlights'); expect(impactPress).toHaveBeenLastCalledWith('light');
});
it('keeps the admin route absent for fans and omits a fan button without both label and callback', async () => {
  const view = await render(<EmptyState title="Unavailable" actionLabel={fanLabel} adminHref="/admin/highlights" adminLabel={adminLabel} />);
  expect(screen.queryByRole('button', { name: fanLabel })).toBeNull(); expect(screen.queryByRole('button', { name: adminLabel })).toBeNull();
  await view.rerender(<EmptyState title="Unavailable" onAction={jest.fn()} />);
  expect(screen.queryByRole('button')).toBeNull(); expect(mockPush).not.toHaveBeenCalled();
});
