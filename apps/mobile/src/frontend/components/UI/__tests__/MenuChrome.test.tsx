/** UX-30 preserves progress meaning and default geometry; large text gets whole, wrapping stages. */
import { cleanup, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { MenuBackdrop, MenuStepIndicator } from '../MenuChrome';
const originalDimensions = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(async () => { await cleanup(); Dimensions.set(originalDimensions); });
it.each([1, 1.3, 2])('retains stages and completion, fontScale=%s', async fontScale => {
  Dimensions.set({ window: { width: 320, height: 568, scale: 1, fontScale }, screen: { width: 320, height: 568, scale: 1, fontScale } });
  await render(<MenuStepIndicator labels={['Media', 'Details with full school identity', 'Review']} current={2} />);
  expect(screen.getByLabelText('Step 2 of 3: Details with full school identity')).toBeTruthy();
  expect(screen.getByText('✓')).toBeTruthy(); expect(screen.getByText('3')).toBeTruthy();
  const label = screen.getByText('Details with full school identity');
  expect(label.props.numberOfLines).toBeUndefined();
  const stage = StyleSheet.flatten(label.parent!.props.style);
  if (fontScale > 1.3) { expect(stage.flexBasis).toBe('100%'); expect(stage.flexShrink).toBe(0); expect(stage.flexGrow).toBe(0); }
  else { expect(stage.flex).toBe(1); expect(stage.flexBasis).toBeUndefined(); }
});
it('keeps the wash decorative and hidden without changing its placement', async () => {
  await render(<MenuBackdrop />);
  const root = screen.root;
  if (!root) throw new Error('Backdrop did not render');
  expect(root.props.pointerEvents).toBe('none'); expect(root.props.accessibilityElementsHidden).toBe(true); expect(root.props['aria-hidden']).toBe(true);
  expect(StyleSheet.flatten(root.props.style)).toMatchObject({ width: 160, height: 110, position: 'absolute', overflow: 'hidden' });
});
