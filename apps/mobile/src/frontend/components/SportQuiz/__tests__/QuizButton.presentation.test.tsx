/** UX-32 preserves quiz answer/navigation callbacks and game colors while clearing only interrupted visual feedback. */
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import * as Motion from 'react-native-reanimated';
import { QuizButton } from '../QuizButton';
import { SPRING_BOUNCE } from '@/theme/motion';
let mockReduced=false;let mockProps:any;const values:Array<{value:number}>=[];
jest.mock('../QuizFx',()=>({useQuizFx:()=>({reduceMotion:mockReduced})}));
jest.mock('react-native/Libraries/Components/Pressable/Pressable',()=>{
 const Actual=jest.requireActual('react-native/Libraries/Components/Pressable/Pressable').default;
 return {__esModule:true,default:(props:any)=>{mockProps=props;return <Actual {...props}/>;}};
});
beforeEach(()=>{jest.clearAllMocks();mockReduced=false;values.length=0;jest.spyOn(Motion,'useSharedValue').mockImplementation(((initial:number)=>{const r=useRef({value:initial});if(!values.includes(r.current))values.push(r.current);return r.current;})as typeof Motion.useSharedValue);});
const originalOS = Platform.OS;
afterEach(()=>{jest.restoreAllMocks();Object.defineProperty(Platform,'OS',{configurable:true,value:originalOS});});
it.each([false,true])('retains normal quiz squish and callback, big=%s',async big=>{
 const spring=jest.spyOn(Motion,'withSpring'),press=jest.fn();await render(<QuizButton label="Answer" big={big} onPress={press}/>);
 await fireEvent(screen.getByRole('button',{name:'Answer'}),'pressIn');expect(spring).toHaveBeenCalledWith(big ? 0.94 : 0.96,SPRING_BOUNCE);
 await fireEvent(screen.getByRole('button',{name:'Answer'}),'pressOut');expect(spring).toHaveBeenCalledWith(1,SPRING_BOUNCE);
 await fireEvent.press(screen.getByRole('button',{name:'Answer'}));expect(press).toHaveBeenCalledTimes(1);
});
it.each(['reduced','disabled'])('neutralizes in-flight quiz feedback on %s, without changing action eligibility',async reason=>{
 const cancel=jest.spyOn(Motion,'cancelAnimation'),spring=jest.spyOn(Motion,'withSpring'),press=jest.fn();
 const view=await render(<QuizButton label="Next" onPress={press}/>);values[0].value=.91;if(reason==='reduced')mockReduced=true;
 await view.rerender(<QuizButton label="Next" disabled={reason==='disabled'} onPress={press}/>);
 expect(values[0].value).toBe(1);expect(cancel).toHaveBeenCalledWith(values[0]);spring.mockClear();mockProps.onPressOut();expect(spring).not.toHaveBeenCalled();
 if(reason==='disabled'){await fireEvent.press(screen.getByRole('button',{name:'Next'}));expect(press).not.toHaveBeenCalled();}else{await fireEvent.press(screen.getByRole('button',{name:'Next'}));expect(press).toHaveBeenCalledTimes(1);}
});
it('retains selected text, quiet roles and the content-led target',async()=>{
 await render(<QuizButton label="Long option kept complete" selected quiet big onPress={jest.fn()}/>);
 const button=screen.getByRole('button',{name:'Long option kept complete'});expect(button.props.accessibilityState).toEqual({disabled:false,selected:true});
 expect(screen.getByText('✓ Long option kept complete').props.numberOfLines).toBeUndefined();expect(StyleSheet.flatten(button.props.style).minHeight).toBe(52);
});
it('exposes web choice selection and clearing without declaring unrelated actions toggles', async () => {
 Object.defineProperty(Platform,'OS',{configurable:true,value:'web'});
 const press=jest.fn(),view=await render(<QuizButton label="More time" selected onPress={press}/>);
 expect(mockProps['aria-pressed']).toBe(true);
 await view.rerender(<QuizButton label="More time" selected={false} onPress={press}/>);
 expect(mockProps['aria-pressed']).toBe(false);
 await view.rerender(<QuizButton label="Next" onPress={press}/>);
 expect(mockProps['aria-pressed']).toBeUndefined();
 await fireEvent.press(screen.getByRole('button',{name:'Next'}));expect(press).toHaveBeenCalledTimes(1);
});
