/** UX-31 preserves Close/drag authority while sharing live motion preferences with other controls. Mock responder delivery is not native gesture proof. */
import { useRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PanResponder, StyleSheet } from 'react-native';
import * as Motion from 'react-native-reanimated';
import { SheetHandle } from '../SheetHandle';
import { SPRING_SHEET } from '@/theme/motion';
let mockReduced = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));
let config: any;
const values: Array<{ value: number }> = [];
beforeEach(() => {
  jest.clearAllMocks(); mockReduced = false; values.length = 0;
  jest.spyOn(PanResponder, 'create').mockImplementation(c => { config = c; return { panHandlers: {} } as any; });
  jest.spyOn(Motion, 'useSharedValue').mockImplementation(((initial: number) => { const ref = useRef({ value: initial }); if (!values.includes(ref.current)) values.push(ref.current); return ref.current; }) as typeof Motion.useSharedValue);
});
afterEach(() => jest.restoreAllMocks());
it('retains Close,44pt targets and normal swipe threshold/rebound', async () => {
  const dismiss = jest.fn(), spring = jest.spyOn(Motion, 'withSpring');
  await render(<SheetHandle onDismiss={dismiss} />);
  const button = screen.getByRole('button', { name: 'Close' });
  expect(StyleSheet.flatten(button.props.style).minHeight).toBe(44);
  expect(config.onMoveShouldSetPanResponderCapture({}, { dy: 9, dx: 2 })).toBe(true);
  expect(config.onMoveShouldSetPanResponderCapture({}, { dy: 9, dx: 12 })).toBe(false);
  await act(async () => { config.onPanResponderMove({}, { dy: 40 }); config.onPanResponderRelease({}, { dy: 40, vy: 0.2 }); });
  expect(dismiss).not.toHaveBeenCalled(); expect(spring).toHaveBeenCalledWith(0, SPRING_SHEET);
  await act(async () => config.onPanResponderRelease({}, { dy: 57, vy: 0.1 })); expect(dismiss).toHaveBeenCalledTimes(1);
  await fireEvent.press(button); expect(dismiss).toHaveBeenCalledTimes(2);
});
it('reduced motion retains manual drag and dismissal without spring rebound', async () => {
  mockReduced = true; const spring = jest.spyOn(Motion, 'withSpring'), dismiss = jest.fn();
  await render(<SheetHandle onDismiss={dismiss} />);
  await act(async () => config.onPanResponderMove({}, { dy: 30 })); expect(values[0].value).toBe(30);
  await act(async () => config.onPanResponderRelease({}, { dy: 30, vy: 0.9 }));
  expect(dismiss).toHaveBeenCalledTimes(1); expect(values[0].value).toBe(0); expect(spring).not.toHaveBeenCalled();
  await act(async () => config.onPanResponderTerminate()); expect(spring).not.toHaveBeenCalled();
});
it('uses the updated preference in retained responder callbacks and cancels an in-flight drag', async () => {
  const spring = jest.spyOn(Motion, 'withSpring'), cancel = jest.spyOn(Motion, 'cancelAnimation'); const dismiss = jest.fn();
  const view = await render(<SheetHandle onDismiss={dismiss} />);
  const retained = config; values[0].value = 28; mockReduced = true;
  await view.rerender(<SheetHandle onDismiss={dismiss} />);
  expect(values[0].value).toBe(0); expect(cancel).toHaveBeenCalledWith(values[0]);
  spring.mockClear(); await act(async () => retained.onPanResponderRelease({}, { dy: 20, vy: 0.1 })); expect(spring).not.toHaveBeenCalled(); expect(dismiss).not.toHaveBeenCalled();
});
it('does not snap a reduced manual drag when an enabled parent callback changes identity', async () => {
  mockReduced=true; const first=jest.fn(), latest=jest.fn();
  const view=await render(<SheetHandle onDismiss={first} />); const retained=config;
  await act(async()=>retained.onPanResponderMove({}, {dy:35})); expect(values[0].value).toBe(35);
  await view.rerender(<SheetHandle onDismiss={latest} />);
  expect(values[0].value).toBe(35);
  await act(async()=>retained.onPanResponderRelease({}, {dy:57,vy:0.1}));
  expect(first).not.toHaveBeenCalled(); expect(latest).toHaveBeenCalledTimes(1); expect(values[0].value).toBe(0);
});
it('preserves strict distance/velocity edges and uses the latest dismiss callback in a retained responder', async () => {
  const first=jest.fn(), latest=jest.fn();
  const view=await render(<SheetHandle onDismiss={first} />); const retained=config;
  expect(retained.onMoveShouldSetPanResponderCapture({}, {dy:8,dx:0})).toBe(false);
  await act(async()=>retained.onPanResponderRelease({}, {dy:56,vy:0.8})); expect(first).not.toHaveBeenCalled();
  await view.rerender(<SheetHandle onDismiss={latest} />);
  await act(async()=>retained.onPanResponderRelease({}, {dy:57,vy:0.1})); expect(first).not.toHaveBeenCalled(); expect(latest).toHaveBeenCalledTimes(1);
  await view.rerender(<SheetHandle />); const spring=jest.spyOn(Motion,'withSpring');
  await act(async()=>{retained.onPanResponderMove({}, {dy:100}); retained.onPanResponderRelease({}, {dy:100,vy:2}); retained.onPanResponderTerminate();});
  expect(latest).toHaveBeenCalledTimes(1); expect(spring).not.toHaveBeenCalled(); expect(values[0].value).toBe(0);
});
it('removing dismissal leaves a noninteractive decorative handle and clears feedback', async () => {
  const view = await render(<SheetHandle onDismiss={jest.fn()} />); const retained = config; values[0].value = 22;
  await view.rerender(<SheetHandle />);
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull(); expect(values[0].value).toBe(0);
  expect(retained.onMoveShouldSetPanResponderCapture({}, { dy: 100, dx: 0 })).toBe(false);
});
