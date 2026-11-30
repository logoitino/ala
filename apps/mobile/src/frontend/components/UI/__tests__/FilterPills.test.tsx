/** UX-23 indicator motion follows the live preference without changing filter selection, scrolling or haptics. */
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as Motion from 'react-native-reanimated';
import { FilterPills } from '../FilterPills';
import { SPRING_SHEET } from '@/theme/motion';
import { impactPress } from '@/lib/haptics';
let mockReduced = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
// Isolate indicator animation from the already-tested press feedback while retaining selection haptic timing.
jest.mock('../AnimatedButton', () => {
  const { Pressable, View } = require('react-native');
  return { AnimatedButton: (props: any) => <Pressable accessibilityRole={props.accessibilityRole} accessibilityLabel={props.accessibilityLabel} accessibilityState={props.accessibilityState} onPress={() => { require('@/lib/haptics').impactPress(props.haptic); props.onPress(); }}><View>{props.children}</View></Pressable> };
});
const items = [{ id: 'one', label: 'Athletes' }, { id: 'two', label: 'Schools' }];
const values: Array<{ value: number }> = [];
beforeEach(() => {
  jest.clearAllMocks(); values.length = 0; mockReduced = false;
  jest.spyOn(Motion, 'useSharedValue').mockImplementation(((initial: number) => {
    const ref = useRef({ value: initial }); if (!values.includes(ref.current)) values.push(ref.current); return ref.current;
  }) as typeof Motion.useSharedValue);
});
afterEach(() => jest.restoreAllMocks());
async function layout(label: string, x: number, width: number) {
  let node = screen.getByRole('tab', { name: label }).parent;
  while (node && typeof node.props.onLayout !== 'function') node = node.parent;
  expect(node).not.toBeNull();
  await fireEvent(node!, 'layout', { nativeEvent: { layout: { x, width, height: 44 } } });
}
it('settles first placement, selection, resized placement and deselection without motion when reduced', async () => {
  mockReduced = true;
  const spring = jest.spyOn(Motion, 'withSpring'), timing = jest.spyOn(Motion, 'withTiming'), change = jest.fn();
  const view = await render(<FilterPills items={items} value="one" onChange={change} />);
  await layout('Athletes', 0, 100); await layout('Schools', 106, 120);
  expect(values.map(v => v.value)).toEqual([0, 100, 1]);
  await view.rerender(<FilterPills items={items} value="two" onChange={change} />);
  expect(values.map(v => v.value)).toEqual([106, 120, 1]);
  await layout('Schools', 116, 170);
  expect(values.map(v => v.value)).toEqual([116, 170, 1]);
  await view.rerender(<FilterPills items={items} value={null} onChange={change} />);
  expect(values[2].value).toBe(0);
  expect(spring).not.toHaveBeenCalled(); expect(timing).not.toHaveBeenCalled(); expect(change).not.toHaveBeenCalled();
});
it('keeps ordinary springs but settles an already-mounted preference change immediately', async () => {
  const spring = jest.spyOn(Motion, 'withSpring'), timing = jest.spyOn(Motion, 'withTiming'), change = jest.fn();
  const view = await render(<FilterPills items={items} value="one" onChange={change} />);
  await layout('Athletes', 0, 100); await layout('Schools', 106, 120);
  await view.rerender(<FilterPills items={items} value="two" onChange={change} />);
  expect(spring).toHaveBeenCalledWith(106, SPRING_SHEET); expect(spring).toHaveBeenCalledWith(120, SPRING_SHEET);
  expect(timing).toHaveBeenCalledWith(1, { duration: 120 });
  // The animation mock normally lands immediately. Seed a real in-flight shape so a missing
  // preference dependency cannot falsely pass while the indicator is already at its target.
  values[0].value = 41; values[1].value = 108; values[2].value = 0.6;
  expect(values.map(v => v.value)).not.toEqual([106, 120, 1]);
  spring.mockClear(); timing.mockClear(); mockReduced = true;
  await view.rerender(<FilterPills items={items} value="two" onChange={change} />);
  expect(values.map(v => v.value)).toEqual([106, 120, 1]);
  expect(spring).not.toHaveBeenCalled(); expect(timing).not.toHaveBeenCalled(); expect(change).not.toHaveBeenCalled();
});
it.each([false, true])('retains selected id/null behavior and one selection haptic with allowDeselect=%s', async (allowDeselect) => {
  mockReduced = true; const change = jest.fn();
  await render(<FilterPills items={items} value="one" allowDeselect={allowDeselect} onChange={change} accessibilityLabel="Search filters" />);
  expect(screen.getByRole('tab', { name: 'Athletes' })).toBeSelected();
  await fireEvent.press(screen.getByRole('tab', { name: 'Athletes' }));
  expect(change).toHaveBeenLastCalledWith(allowDeselect ? null : 'one');
  expect(impactPress).toHaveBeenCalledTimes(1); expect(impactPress).toHaveBeenCalledWith('selection');
  await fireEvent.press(screen.getByRole('tab', { name: 'Schools' }));
  expect(change).toHaveBeenLastCalledWith('two');
  expect(change).toHaveBeenCalledTimes(2); expect(impactPress).toHaveBeenCalledTimes(2);
  let track = screen.getByRole('tab', { name: 'Athletes' }).parent;
  while (track && !track.props.horizontal) track = track.parent;
  expect(track?.props.horizontal).toBe(true);
  expect(StyleSheet.flatten(track?.props.contentContainerStyle).minHeight).toBe(44);
});
