/** UX-37 tests live popup-motion cleanup and stable child actions, not OS delivery or native frame timing. */
import { useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import * as Motion from 'react-native-reanimated';
import { SheetRise } from '../SheetRise';
import { SPRING_SHEET } from '@/theme/motion';
let mockReduced = false;
const values: Array<{ value: number }> = [];
const frames = new Map<number, FrameRequestCallback>();
let nextFrame = 0;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));
beforeEach(() => {
  jest.clearAllMocks(); mockReduced = false; values.length = 0; frames.clear(); nextFrame = 0;
  jest.spyOn(Motion, 'useSharedValue').mockImplementation(((initial: number) => {
    const ref = useRef({ value: initial }); if (!values.includes(ref.current)) values.push(ref.current); return ref.current;
  }) as typeof Motion.useSharedValue);
  jest.spyOn(global, 'requestAnimationFrame').mockImplementation(callback => { frames.set(++nextFrame, callback); return nextFrame; });
  jest.spyOn(global, 'cancelAnimationFrame').mockImplementation(id => { if (typeof id === 'number') frames.delete(id); });
});
afterEach(() => jest.restoreAllMocks());
const content = <Text>Current popup</Text>;
it('uses the original lift/spring/fade only on a known allowed opening', async () => {
  const spring = jest.spyOn(Motion, 'withSpring'), timing = jest.spyOn(Motion, 'withTiming');
  const view = await render(<SheetRise active={false}>{content}</SheetRise>);
  await view.rerender(<SheetRise active>{content}</SheetRise>);
  expect(values.map(v => v.value)).toEqual([28, 0]); expect(frames.size).toBe(1);
  await act(async () => { for (const callback of frames.values()) callback(0); frames.clear(); });
  expect(spring).toHaveBeenCalledWith(0, SPRING_SHEET); expect(timing).toHaveBeenCalledWith(1, { duration: 180 });
});
it('never rewinds active content when unknown/reduced resolves to allowed', async () => {
  mockReduced = true;
  const view = await render(<SheetRise>{content}</SheetRise>);
  const spring = jest.spyOn(Motion, 'withSpring'), timing = jest.spyOn(Motion, 'withTiming');
  mockReduced = false; await view.rerender(<SheetRise>{content}</SheetRise>);
  expect(values.map(v => v.value)).toEqual([0, 1]); expect(frames.size).toBe(0);
  expect(spring).not.toHaveBeenCalled(); expect(timing).not.toHaveBeenCalled();
});
it.each(['reduced', 'inactive'] as const)('cancels pending frames and animations on %s before reopening', async reason => {
  const cancel = jest.spyOn(Motion, 'cancelAnimation');
  const view = await render(<SheetRise>{content}</SheetRise>);
  expect(frames.size).toBe(1);
  if (reason === 'reduced') mockReduced = true;
  await view.rerender(<SheetRise active={reason !== 'inactive'}>{content}</SheetRise>);
  expect(frames.size).toBe(0); for (const value of values) expect(cancel).toHaveBeenCalledWith(value);
  if (reason === 'reduced') expect(values.map(v => v.value)).toEqual([0, 1]);
  mockReduced = false;
  await view.rerender(<SheetRise active={false}>{content}</SheetRise>);
  await view.rerender(<SheetRise active>{content}</SheetRise>);
  expect(frames.size).toBe(1);
});
it('cancels a pending frame and active motion specifically on unmount', async () => {
  const cancel = jest.spyOn(Motion, 'cancelAnimation');
  const view = await render(<SheetRise>{content}</SheetRise>);
  cancel.mockClear(); await view.unmount();
  expect(frames.size).toBe(0); for (const value of values) expect(cancel).toHaveBeenCalledWith(value);
});
it('keeps child state and immediate actions stable through motion preference changes', async () => {
  const press = jest.fn();
  function StatefulReview() {
    const [count,setCount]=useState(0);
    return <Pressable accessibilityRole="button" accessibilityLabel="Continue review" onPress={()=>{setCount(n=>n+1);press();}}><Text>{`Review ${count}`}</Text></Pressable>;
  }
  const view = await render(<SheetRise><StatefulReview/></SheetRise>);
  await fireEvent.press(screen.getByLabelText('Continue review'));
  mockReduced = true; await view.rerender(<SheetRise><StatefulReview/></SheetRise>);
  expect(screen.getByText('Review 1')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Continue review')); expect(press).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Review 2')).toBeTruthy();
  expect(values.map(v => v.value)).toEqual([0, 1]);
});
