/** Decorative foil regression; mocked preference/animation delivery is not device or screen-reader evidence. */
import { render, screen } from '@testing-library/react-native';
import { CardShine } from '@/components/Effects/CardShine';

let mockReduced=true;
const mockCancel=jest.fn();
const mockTiming=jest.fn((value:number,config:unknown)=>({value,config}));
const mockRepeat=jest.fn((..._args:unknown[])=>0);
jest.mock('@/hooks/useReduceMotion',()=>({useReduceMotion:()=>mockReduced}));
jest.mock('react-native-reanimated',()=>{
  const React=require('react'),{View}=require('react-native');
  return {__esModule:true,default:{View},Easing:{linear:'linear'},
    useSharedValue:(value:number)=>React.useRef({value}).current,
    useAnimatedStyle:(factory:()=>unknown)=>factory(),
    interpolate:(value:number,input:number[],output:number[])=>output[0]+value*(output[1]-output[0]),
    withTiming:(value:number,config:unknown)=>mockTiming(value,config),withRepeat:(...args:unknown[])=>mockRepeat(...args),
    cancelAnimation:(value:unknown)=>mockCancel(value)};
});
beforeEach(()=>{mockReduced=true;mockCancel.mockClear();mockTiming.mockClear();mockRepeat.mockClear();});
const hidden=(id:string)=>screen.getByTestId(id,{includeHiddenElements:true});
it('keeps unknown/reduced foil hidden, input-free and AT-hidden',async()=>{
  await render(<CardShine/>);
  expect(mockRepeat).not.toHaveBeenCalled();
  expect(hidden('card-shine').props.pointerEvents).toBe('none');
  expect(hidden('card-shine').props['aria-hidden']).toBe(true);
  expect(hidden('card-shine').props.importantForAccessibility).toBe('no-hide-descendants');
  expect(hidden('card-shine-sweep')).toHaveStyle({opacity:0});
});
it('preserves the normal sweep and cancels/hides on live reduced motion',async()=>{
  const view=await render(<CardShine/>);
  mockReduced=false;await view.rerender(<CardShine/>);
  expect(mockTiming).toHaveBeenLastCalledWith(1,{duration:3400,easing:'linear'});
  expect(mockRepeat).toHaveBeenLastCalledWith(expect.any(Object),-1,false);
  expect(hidden('card-shine-sweep')).toHaveStyle({opacity:1,width:46*2.4,height:160*1.8});
  mockCancel.mockClear();mockReduced=true;await view.rerender(<CardShine/>);
  expect(mockCancel).toHaveBeenCalled();expect(hidden('card-shine-sweep')).toHaveStyle({opacity:0});
});
it('cancels the active shared value on unmount independently of earlier preference cleanup',async()=>{
  mockReduced=false;const view=await render(<CardShine loopMs={2600} width={38}/>);
  mockCancel.mockClear();await view.unmount();expect(mockCancel).toHaveBeenCalledTimes(1);
});
it('keeps caller timing/tilt/tint roles and restarts only the changed loop',async()=>{
  mockReduced=false;const view=await render(<CardShine angle={24} loopMs={1700} tint="#AABBCC" width={12}/>);
  expect(mockTiming).toHaveBeenLastCalledWith(1,{duration:1700,easing:'linear'});
  mockCancel.mockClear();await view.rerender(<CardShine angle={24} loopMs={2400} tint="#AABBCC" width={12}/>);
  expect(mockCancel).toHaveBeenCalled();expect(mockTiming).toHaveBeenLastCalledWith(1,{duration:2400,easing:'linear'});
});
