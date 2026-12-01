/** UX-39 verifies single-body viewport contracts and preserved sponsor drafts/busy/payment guards on synthetic inputs. */
import { useRef } from 'react';
import * as Motion from 'react-native-reanimated';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SponsorshipModal } from '../SponsorshipModal';
import { SPONSOR_TIERS } from '@/data/sponsorships';
let mockHeight=568,mockBusy=false,mockReduce=true;
const mockPay=jest.fn(),mockWall=jest.fn(),mockClose=jest.fn();
jest.mock('react-native',()=>{const actual=jest.requireActual('react-native');const copy=Object.create(actual);Object.defineProperty(copy,'useWindowDimensions',{value:()=>({width:320,height:mockHeight,fontScale:1,scale:1})});return copy;});
jest.mock('@/hooks/useSheetFrame',()=>({useSheetFrame:()=>({dock:{paddingBottom:20},card:{paddingHorizontal:12,paddingVertical:8}})}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:12,bottom:10,left:0,right:0})}));
jest.mock('@/hooks/useReduceMotion',()=>({useReduceMotion:()=>mockReduce}));
jest.mock('@/context/AppRuntimeContext',()=>({useAppRuntime:()=>({live:{catalog:{sponsorTiers:[]}}})}));
jest.mock('@/context/SoftWallContext',()=>({useSoftWall:()=>({requireAuth:mockWall})}));
jest.mock('@/hooks/useTipCheckout',()=>({useTipCheckout:()=>({startCheckout:mockPay,busy:mockBusy})}));
jest.mock('@/components/Effects/CardShine',()=>({CardShine:()=>null}));
jest.mock('expo-blur',()=>({BlurView:require('react-native').View}));
jest.mock('@/lib/haptics',()=>({impactPress:jest.fn()}));
jest.mock('expo-haptics',()=>({impactAsync:jest.fn(async()=>undefined),ImpactFeedbackStyle:{Light:'light'}}));
beforeEach(()=>{jest.clearAllMocks();mockHeight=568;mockBusy=false;mockReduce=true;jest.spyOn(Motion,'useSharedValue').mockImplementation(((value:number)=>useRef({value}).current) as typeof Motion.useSharedValue);});
afterEach(()=>jest.restoreAllMocks());
const props={visible:true,onClose:mockClose,onSponsored:jest.fn(async()=>undefined),schoolOptions:['Fixture school']};
it.each([320,568,900])('bounds one scroll body at height%s and keeps Cancel outside it',async(height)=>{
 mockHeight=height;await render(<SponsorshipModal {...props}/>);const body=screen.getByTestId('sponsor-form-scroll');
 expect(StyleSheet.flatten(body.props.style)).toMatchObject({flexGrow:0,flexShrink:1,minHeight:0});
 let parent:any=body.parent;while(parent&&StyleSheet.flatten(parent.props.style)?.maxHeight===undefined)parent=parent.parent;
 expect(StyleSheet.flatten(parent.props.style).maxHeight).toBe(height-12-20-16);
 expect(within(body).getByText('Become a Team Sponsor')).toBeTruthy();expect(within(body).getByLabelText(/Complete Sponsorship/)).toBeTruthy();
 expect(within(body).queryByText('Cancel')).toBeNull();expect(screen.getByText('Cancel')).toBeTruthy();expect(mockPay).not.toHaveBeenCalled();
});
it('retains tier and form draft through short resize and motion preference changes',async()=>{
 const view=await render(<SponsorshipModal {...props}/>);await fireEvent.press(screen.getByLabelText(`${SPONSOR_TIERS[1].name}, $${SPONSOR_TIERS[1].dollars}`));
 const inputs=screen.getAllByDisplayValue('');await fireEvent.changeText(inputs[0],'Fixture shop');await fireEvent.changeText(inputs[2],'Fixture school');
 mockHeight=320;mockReduce=false;await view.rerender(<SponsorshipModal {...props}/>);
 expect(screen.getByDisplayValue('Fixture shop')).toBeTruthy();expect(screen.getByDisplayValue('Fixture school')).toBeTruthy();
 expect(screen.getByLabelText(`${SPONSOR_TIERS[1].name}, $${SPONSOR_TIERS[1].dollars}`).props.accessibilityState.selected).toBe(true);expect(mockPay).not.toHaveBeenCalled();
});
it('keeps payment-open Cancel disabled and backdrop dismissal refused',async()=>{
 mockBusy=true;await render(<SponsorshipModal {...props}/>);await fireEvent.press(screen.getByLabelText('Dismiss sponsorship'));
 expect(mockClose).not.toHaveBeenCalled();expect(screen.getByText('Finish payment to close')).toBeTruthy();expect(mockPay).not.toHaveBeenCalled();
});
it('preserves the validated tier amount and Aura in the original auth-gated checkout request',async()=>{
 await render(<SponsorshipModal {...props}/>);const inputs=screen.getAllByDisplayValue('');await fireEvent.changeText(inputs[0],'Fixture shop');await fireEvent.changeText(inputs[2],'Fixture school');
 await fireEvent.press(screen.getByLabelText(/Complete Sponsorship/));expect(mockPay).not.toHaveBeenCalled();mockWall.mock.calls[0][0].resume();
 expect(mockPay).toHaveBeenCalledWith(expect.objectContaining({tipAmount:SPONSOR_TIERS[0].dollars,auraPoints:SPONSOR_TIERS[0].auraPoints,coverFees:false,skipBacker:true}));
});
