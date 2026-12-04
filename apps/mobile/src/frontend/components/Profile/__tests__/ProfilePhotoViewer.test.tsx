/** UX-34 tests the shared gallery presentation with synthetic photos; motion mocks do not prove native/OS delivery. */
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as Motion from 'react-native-reanimated';
import { ProfilePhotoViewer } from '../ProfilePhotoViewer';
import { SPRING_SHEET } from '@/theme/motion';
const values: Array<{ value: number }> = [];
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
const props = { uri: 'https://image.invalid/allowed.jpg', name: 'Fixture Profile', visible: true, reduceMotion: false, onClose: jest.fn(), onError: jest.fn() };
beforeEach(() => {
 jest.clearAllMocks(); values.length = 0;
 jest.spyOn(Motion, 'useSharedValue').mockImplementation(((initial: number) => {
  const ref = useRef({ value: initial }); if (!values.includes(ref.current)) values.push(ref.current); return ref.current;
 }) as typeof Motion.useSharedValue);
});
afterEach(() => jest.restoreAllMocks());
it.each([[288,420,256],[1200,700,560],[536,160,128],[20,20,0]])('contains the image inside the measured stage %s×%s', async (width,height,expected) => {
 await render(<ProfilePhotoViewer {...props}/>);
 await fireEvent(screen.getByTestId('profile-photo-stage'), 'layout', { nativeEvent: { layout: { width, height } } });
 const frame=StyleSheet.flatten(screen.getByTestId('profile-photo-frame').props.style);
 expect(frame.width).toBe(expected); expect(frame.height).toBe(expected);
 const image=screen.getByRole('image',{name:'Fixture Profile’s profile photo'});
 expect(image.props.resizeMode).toBe('contain'); expect(image.props.source).toEqual({uri:props.uri});
});
it('shows the full name in bounded scrolling text, exposes only the photo and controls, and never invents editing', async () => {
 const name='Fixture Long Family Name '.repeat(12); await render(<ProfilePhotoViewer {...props} name={name}/>);
 expect(screen.getByRole('header',{name}).props.numberOfLines).toBeUndefined();
 expect(StyleSheet.flatten(screen.getByTestId('profile-photo-name').props.style).maxHeight).toBe(96);
 expect(screen.queryByRole('button',{name:'Change profile photo'})).toBeNull();
 expect(screen.queryByTestId('profile-photo-ambience')).toBeNull();
 const ambience=screen.getByTestId('profile-photo-ambience',{includeHiddenElements:true}); expect(ambience.props.pointerEvents).toBe('none');
 const close=screen.getByRole('button',{name:'Close profile photo'}); expect(StyleSheet.flatten(close.props.style)).toMatchObject({minHeight:44,minWidth:44});
 await fireEvent.press(close); expect(props.onClose).toHaveBeenCalledTimes(1);
});
it('preserves exact owner Change and image-error callbacks as separate actions', async () => {
 const change=jest.fn(); await render(<ProfilePhotoViewer {...props} onChange={change}/>);
 await fireEvent.press(screen.getByRole('button',{name:'Change profile photo'})); expect(change).toHaveBeenCalledTimes(1);
 await fireEvent(screen.getByRole('image',{name:'Fixture Profile’s profile photo'}),'error'); expect(props.onError).toHaveBeenCalledTimes(1);
});
it('uses one settled entrance and two finite halo breaths, never an infinite photo loop', async () => {
 const spring=jest.spyOn(Motion,'withSpring'),repeat=jest.spyOn(Motion,'withRepeat'); await render(<ProfilePhotoViewer {...props}/>);
 expect(spring).toHaveBeenCalledWith(1,SPRING_SHEET);expect(spring).toHaveBeenCalledWith(0,SPRING_SHEET);
 expect(repeat).toHaveBeenCalledWith(expect.anything(),2,true);
});
it.each(['reduced','hidden'])('cancels seeded photo motion when %s changes and neutralizes all visual values',async reason=>{
 const cancel=jest.spyOn(Motion,'cancelAnimation');const view=await render(<ProfilePhotoViewer {...props}/>);
 values[0].value=.5;values[1].value=.93;values[2].value=10;values[3].value=.6;
 await view.rerender(<ProfilePhotoViewer {...props} visible={reason!=='hidden'} reduceMotion={reason==='reduced'}/>);
 expect(values.map(v=>v.value)).toEqual([1,1,0,.45]);for(const value of values)expect(cancel).toHaveBeenCalledWith(value);
 cancel.mockClear(); await view.unmount();for(const value of values)expect(cancel).toHaveBeenCalledWith(value);
});
it('never rewinds a measured open photo when unknown/reduced becomes motion-allowed',async()=>{
 const view=await render(<ProfilePhotoViewer {...props} reduceMotion/>);
 await fireEvent(screen.getByTestId('profile-photo-stage'),'layout',{nativeEvent:{layout:{width:288,height:420}}});
 const spring=jest.spyOn(Motion,'withSpring'),repeat=jest.spyOn(Motion,'withRepeat');spring.mockClear();repeat.mockClear();
 await view.rerender(<ProfilePhotoViewer {...props} reduceMotion={false}/>);
 expect(values.map(v=>v.value)).toEqual([1,1,0,.45]);expect(spring).not.toHaveBeenCalled();expect(repeat).not.toHaveBeenCalled();
});
it('opens static when Reduce Motion is already on without spring, lift or halo cycles',async()=>{
 const spring=jest.spyOn(Motion,'withSpring'),repeat=jest.spyOn(Motion,'withRepeat');await render(<ProfilePhotoViewer {...props} reduceMotion/>);
 expect(spring).not.toHaveBeenCalled();expect(repeat).not.toHaveBeenCalled();expect(values.map(v=>v.value)).toEqual([1,1,0,.45]);
});
