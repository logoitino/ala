/** UX-30 keeps explicit reaction feedback and actions while honoring reduced motion and interrupted presses. */
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import * as Motion from 'react-native-reanimated';
import { AnimatedPressable } from '../AnimatedPressable';
import { impactPress } from '@/lib/haptics';
import { SPRING_BOUNCE, SPRING_CARD } from '@/theme/motion';
let mockReduced = false;
let mockPressProps: { onPressOut?: () => void } | null = null;
// Capture the wrapper's actual configured edge, without relying on removed RNTL unsafe queries.
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({ __esModule: true, default: function PressableFixture(props: any) {
  mockPressProps = props; const { View } = require('react-native'); return <View accessible {...props}>{props.children}</View>;
} }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
const values: Array<{ value: number }> = [];
beforeEach(() => {
  jest.clearAllMocks(); mockReduced = false; mockPressProps = null; values.length = 0;
  jest.spyOn(Motion, 'useSharedValue').mockImplementation(((initial: number) => {
    const ref = useRef({ value: initial }); if (!values.includes(ref.current)) values.push(ref.current); return ref.current;
  }) as typeof Motion.useSharedValue);
});
afterEach(() => jest.restoreAllMocks());
it.each([true, false])('preserves normal explicit feedback, overshoot=%s, and outer/inner action contracts', async overshoot => {
  const timing = jest.spyOn(Motion, 'withTiming'), spring = jest.spyOn(Motion, 'withSpring'), sequence = jest.spyOn(Motion, 'withSequence');
  const onPress = jest.fn();
  await render(<AnimatedPressable scaleTo={0.94} overshoot={overshoot} haptic="selection" accessibilityRole="link" accessibilityLabel="Choose" accessibilityState={{ selected: true }} style={{ minHeight: 44, width: 200 }} contentStyle={{ backgroundColor: '#FFFFFF' }} onPress={onPress}><Text>Choose</Text></AnimatedPressable>);
  const button = screen.getByRole('link', { name: 'Choose' });
  await fireEvent(button, 'pressIn'); expect(timing).toHaveBeenCalledWith(0.94, { duration: 70 }); expect(timing).toHaveBeenCalledWith(0.86, { duration: 70 });
  await fireEvent(button, 'pressOut'); expect(spring).toHaveBeenCalledWith(1, SPRING_CARD);
  if (overshoot) { expect(spring).toHaveBeenCalledWith(1.15, SPRING_BOUNCE); expect(sequence).toHaveBeenCalled(); } else expect(sequence).not.toHaveBeenCalled();
  await fireEvent.press(button, { nativeEvent: { locationX: 2, locationY: 3 } });
  expect(onPress).toHaveBeenCalledTimes(1); expect(onPress).toHaveBeenCalledWith(expect.objectContaining({ nativeEvent: expect.objectContaining({ locationX: 2, locationY: 3 }) }));
  expect(impactPress).toHaveBeenCalledWith('selection'); expect(button.props.accessibilityState).toEqual({ selected: true, disabled: false });
  expect(StyleSheet.flatten(button.props.style)).toEqual({ minHeight: 44, width: 200 });
  let inner = screen.getByText('Choose').parent;
  while (inner && !StyleSheet.flatten(inner.props.style)?.backgroundColor) inner = inner.parent;
  expect(StyleSheet.flatten(inner?.props.style).backgroundColor).toBe('#FFFFFF');
});
it('preserves the default reaction scale while motion is allowed', async () => {
  const timing = jest.spyOn(Motion, 'withTiming');
  await render(<AnimatedPressable accessibilityLabel="Reaction"><Text>React</Text></AnimatedPressable>);
  await fireEvent(screen.getByLabelText('Reaction'), 'pressIn'); expect(timing).toHaveBeenCalledWith(0.88, { duration: 70 });
});
it('does not animate under reduced motion, but preserves activation and haptics', async () => {
  mockReduced = true;
  const timing = jest.spyOn(Motion, 'withTiming'), spring = jest.spyOn(Motion, 'withSpring'), sequence = jest.spyOn(Motion, 'withSequence');
  const onPress = jest.fn(); await render(<AnimatedPressable accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedPressable>);
  const button = screen.getByLabelText('Choose'); await fireEvent(button, 'pressIn'); expect(values.map(v => v.value)).toEqual([1, 0.86]);
  await fireEvent(button, 'pressOut'); await fireEvent.press(button);
  expect(values.map(v => v.value)).toEqual([1, 1]); expect(timing).not.toHaveBeenCalled(); expect(spring).not.toHaveBeenCalled(); expect(sequence).not.toHaveBeenCalled();
  expect(onPress).toHaveBeenCalledTimes(1); expect(impactPress).toHaveBeenCalledTimes(1);
});
it.each(['preference', 'disabled'])('cancels in-flight feedback on %s and a late pressOut never restarts it', async reason => {
  const cancel = jest.spyOn(Motion, 'cancelAnimation'), spring = jest.spyOn(Motion, 'withSpring');
  const onPress = jest.fn(); const view = await render(<AnimatedPressable accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedPressable>);
  values[0].value = 0.91; values[1].value = 0.73;
  if (reason === 'preference') mockReduced = true;
  await view.rerender(<AnimatedPressable disabled={reason === 'disabled'} accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedPressable>);
  expect(values.map(v => v.value)).toEqual([1, 1]); expect(cancel).toHaveBeenCalledWith(values[0]); expect(cancel).toHaveBeenCalledWith(values[1]);
  spring.mockClear(); expect(typeof mockPressProps?.onPressOut).toBe('function'); mockPressProps?.onPressOut?.(); expect(spring).not.toHaveBeenCalled(); expect(values.map(v => v.value)).toEqual([1, 1]);
  if (reason === 'disabled') { await fireEvent.press(screen.getByLabelText('Choose')); expect(onPress).not.toHaveBeenCalled(); expect(impactPress).not.toHaveBeenCalled(); }
});
