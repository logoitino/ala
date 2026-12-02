/** UX-25 shares exact welcome art while reduced/hidden presentations avoid decorative loops. */
import { useRef } from 'react';
import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';
import * as Motion from 'react-native-reanimated';
import { WelcomeBackdrop } from '../WelcomeBackdrop';
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Defs: 'Defs', LinearGradient: 'LinearGradient', Rect: 'Rect', Stop: 'Stop' }));
let mockStill = true;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockStill }));
const values: Array<{ value: number }> = [];
beforeEach(() => {
  jest.clearAllMocks(); values.length = 0; mockStill = true;
  jest.spyOn(Motion, 'useSharedValue').mockImplementation(((initial: number) => { const ref = useRef({ value: initial }); if (!values.includes(ref.current)) values.push(ref.current); return ref.current; }) as typeof Motion.useSharedValue);
});
afterEach(() => jest.restoreAllMocks());
it('is decorative, clipped, input-transparent and initially still at the two original positions', async () => {
  const repeat = jest.spyOn(Motion, 'withRepeat');
  await render(<WelcomeBackdrop />);
  const wall = screen.getByTestId('welcome-story-backdrop', { includeHiddenElements: true });
  expect(wall.props.pointerEvents).toBe('none'); expect(wall.props.accessibilityElementsHidden).toBe(true); expect(wall.props['aria-hidden']).toBe(true);
  expect(values.map(v => v.value)).toEqual([0, -1072]);
  expect(repeat).not.toHaveBeenCalled();
});
it('uses the original40s opposite trajectories and cancels both when motion is reduced or the backdrop unmounts', async () => {
  mockStill = false;
  const timing = jest.spyOn(Motion, 'withTiming'), repeat = jest.spyOn(Motion, 'withRepeat'), cancel = jest.spyOn(Motion, 'cancelAnimation');
  const view = await render(<WelcomeBackdrop />);
  expect(timing).toHaveBeenCalledWith(-1072, expect.objectContaining({ duration: 40000 }));
  expect(timing).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 40000 }));
  expect(repeat).toHaveBeenCalledTimes(2);
  mockStill = true; await view.rerender(<WelcomeBackdrop />);
  expect(cancel).toHaveBeenCalledWith(values[0]); expect(cancel).toHaveBeenCalledWith(values[1]);
  repeat.mockClear(); await view.rerender(<WelcomeBackdrop />); expect(repeat).not.toHaveBeenCalled();
  mockStill = false; await view.rerender(<WelcomeBackdrop />); cancel.mockClear();
  await view.unmount(); expect(cancel).toHaveBeenCalledWith(values[0]); expect(cancel).toHaveBeenCalledWith(values[1]);
});
it('keeps SVG gradient identifiers separate across simultaneously mounted visual instances', async () => {
  await render(<View><WelcomeBackdrop /><WelcomeBackdrop /></View>);
  const ids: string[] = [];
  function collect(node: any) { if (!node || typeof node === 'string') return; if (typeof node.props?.id === 'string') ids.push(node.props.id); for (const child of node.children ?? []) collect(child); }
  collect(screen.root);
  expect(ids.length).toBeGreaterThan(2);
  const surfaces: any[] = [];
  function svgNodes(node: any) { if (!node || typeof node === 'string') return; if (node.type === 'Svg') surfaces.push(node); for (const child of node.children ?? []) svgNodes(child); }
  svgNodes(screen.root);
  expect(surfaces).toHaveLength(34);
  for (const surface of surfaces) { expect(surface.props.width).toBe('100%'); expect(surface.props.height).toBe('100%'); }
  expect(new Set(ids).size).toBe(ids.length);
});
