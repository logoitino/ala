/** OS motion preferences must preserve button actions and disabled behavior without scale animations. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Motion from 'react-native-reanimated';

import { AnimatedButton } from '../AnimatedButton';
import { Text } from 'react-native';
import { useRef } from 'react';
import { SPRING_SHEET } from '@/theme/motion';
import { impactPress } from '@/lib/haptics';
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
beforeEach(() => jest.clearAllMocks());

afterEach(() => jest.restoreAllMocks());

it('keeps the action usable with Reduce Motion and skips spring feedback', async () => {
  jest.spyOn(Motion, 'useReducedMotion').mockReturnValue(true);
  const spring = jest.spyOn(Motion, 'withSpring');
  const onPress = jest.fn();
  await render(<AnimatedButton accessibilityLabel="Share story" onPress={onPress}><Text>Share</Text></AnimatedButton>);
  const button = screen.getByRole('button', { name: 'Share story' });
  await fireEvent(button, 'pressIn');
  await fireEvent(button, 'pressOut');
  await fireEvent.press(button);
  expect(spring).not.toHaveBeenCalled();
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('retains feedback with ordinary motion and blocks a disabled action', async () => {
  jest.spyOn(Motion, 'useReducedMotion').mockReturnValue(false);
  const spring = jest.spyOn(Motion, 'withSpring');
  const onPress = jest.fn();
  const view = await render(<AnimatedButton accessibilityLabel="Share story" onPress={onPress}><Text>Share</Text></AnimatedButton>);
  await fireEvent(screen.getByRole('button', { name: 'Share story' }), 'pressIn');
  expect(spring).toHaveBeenCalled();
  await view.rerender(<AnimatedButton disabled accessibilityLabel="Share story" onPress={onPress}><Text>Share</Text></AnimatedButton>);
  await fireEvent.press(screen.getByRole('button', { name: 'Share story' }));
  expect(onPress).not.toHaveBeenCalled();
});

it('UX-22 settles action feedback without reaction overshoot and preserves an explicit scale override', async () => {
  jest.spyOn(Motion, 'useReducedMotion').mockReturnValue(false);
  const spring = jest.spyOn(Motion, 'withSpring');
  const onPress = jest.fn();
  await render(<AnimatedButton scaleTo={0.94} haptic="selection" accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedButton>);
  const button = screen.getByRole('button', { name: 'Choose' });
  await fireEvent(button, 'pressIn');
  expect(spring).toHaveBeenCalledWith(0.94, SPRING_SHEET);
  await fireEvent(button, 'pressOut');
  expect(spring).toHaveBeenCalledWith(1, SPRING_SHEET);
  await fireEvent.press(button);
  expect(impactPress).toHaveBeenCalledWith('selection');
  expect(onPress).toHaveBeenCalledTimes(1);
});
it('UX-22 disabling mid-press resets feedback, blocks activation and re-enables neutral', async () => {
  jest.spyOn(Motion, 'useReducedMotion').mockReturnValue(false);
  const values: Array<{ value: number }> = [];
  jest.spyOn(Motion, 'useSharedValue').mockImplementation(((initial: number) => {
    const ref = useRef({ value: initial });
    if (!values.includes(ref.current)) values.push(ref.current);
    return ref.current;
  }) as typeof Motion.useSharedValue);
  const cancel = jest.spyOn(Motion, 'cancelAnimation');
  const onPress = jest.fn();
  const view = await render(<AnimatedButton accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedButton>);
  await fireEvent(screen.getByRole('button', { name: 'Choose' }), 'pressIn');
  expect(values.map(value => value.value)).toEqual([0.97, 0.82]);
  await view.rerender(<AnimatedButton disabled accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedButton>);
  expect(values.map(value => value.value)).toEqual([1, 1]);
  expect(cancel).toHaveBeenCalledWith(values[0]);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  expect(onPress).not.toHaveBeenCalled();
  expect(impactPress).not.toHaveBeenCalled();
  await view.rerender(<AnimatedButton accessibilityLabel="Choose" onPress={onPress}><Text>Choose</Text></AnimatedButton>);
  expect(values.map(value => value.value)).toEqual([1, 1]);
});
