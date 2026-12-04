/** UX-31 aligns primary controls with the live motion preference while preserving normal feedback and hit semantics. */
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Motion from 'react-native-reanimated';
import { AnimatedButton } from '../AnimatedButton';
import { Text } from 'react-native';
import { SPRING_SHEET } from '@/theme/motion';
import { impactPress } from '@/lib/haptics';
let mockReduced = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
beforeEach(() => { jest.clearAllMocks(); mockReduced = false; });
afterEach(() => jest.restoreAllMocks());
it('keeps the action usable with Reduce Motion and skips spring feedback', async () => {
  mockReduced = true;
  const spring = jest.spyOn(Motion, 'withSpring'); const onPress = jest.fn();
  await render(<AnimatedButton accessibilityLabel="Share story" onPress={onPress}><Text>Share</Text></AnimatedButton>);
  const button = screen.getByRole('button', { name: 'Share story' });
  await fireEvent(button, 'pressIn'); await fireEvent(button, 'pressOut'); await fireEvent.press(button);
  expect(spring).not.toHaveBeenCalled(); expect(onPress).toHaveBeenCalledTimes(1);
});
it('retains ordinary feedback and blocks a disabled action', async () => {
  const spring = jest.spyOn(Motion, 'withSpring'), onPress = jest.fn();
  const view = await render(<AnimatedButton accessibilityLabel="Share story" onPress={onPress}><Text>Share</Text></AnimatedButton>);
  await fireEvent(screen.getByRole('button', { name: 'Share story' }), 'pressIn');
  expect(spring).toHaveBeenCalledWith(0.97, SPRING_SHEET); expect(spring).toHaveBeenCalledWith(0.82, SPRING_SHEET);
  await view.rerender(<AnimatedButton disabled accessibilityLabel="Share story" onPress={onPress}><Text>Share</Text></AnimatedButton>);
  await fireEvent.press(screen.getByRole('button', { name: 'Share story' })); expect(onPress).not.toHaveBeenCalled();
});
it('settles without overshoot and preserves explicit scale and haptic overrides', async () => {
  const spring = jest.spyOn(Motion, 'withSpring'), onPress = jest.fn();
  await render(<AnimatedButton scaleTo={0.94} haptic="selection" accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedButton>);
  const button = screen.getByRole('button', { name: 'Choose' });
  await fireEvent(button, 'pressIn'); expect(spring).toHaveBeenCalledWith(0.94, SPRING_SHEET);
  await fireEvent(button, 'pressOut'); expect(spring).toHaveBeenCalledWith(1, SPRING_SHEET);
  await fireEvent.press(button); expect(impactPress).toHaveBeenCalledWith('selection'); expect(onPress).toHaveBeenCalledTimes(1);
});
it.each(['disabled', 'preference'])('cancels seeded in-flight feedback when %s changes while mounted', async reason => {
  const values: Array<{ value: number }> = [];
  jest.spyOn(Motion, 'useSharedValue').mockImplementation(((initial: number) => { const ref = useRef({ value: initial }); if (!values.includes(ref.current)) values.push(ref.current); return ref.current; }) as typeof Motion.useSharedValue);
  const cancel = jest.spyOn(Motion, 'cancelAnimation'), spring = jest.spyOn(Motion, 'withSpring'), onPress = jest.fn();
  const view = await render(<AnimatedButton accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedButton>);
  values[0].value = 0.93; values[1].value = 0.7;
  if (reason === 'preference') mockReduced = true;
  await view.rerender(<AnimatedButton disabled={reason === 'disabled'} accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedButton>);
  expect(values.map(v => v.value)).toEqual([1, 1]); expect(cancel).toHaveBeenCalledWith(values[0]); expect(cancel).toHaveBeenCalledWith(values[1]);
  spring.mockClear(); await fireEvent(screen.getByRole('button', { name: 'Choose' }), 'pressOut'); expect(spring).not.toHaveBeenCalled();
  if (reason === 'disabled') { await fireEvent.press(screen.getByLabelText('Choose')); expect(onPress).not.toHaveBeenCalled(); expect(impactPress).not.toHaveBeenCalled(); }
  await view.rerender(<AnimatedButton accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedButton>);
  expect(values.map(v => v.value)).toEqual([1, 1]);
});
