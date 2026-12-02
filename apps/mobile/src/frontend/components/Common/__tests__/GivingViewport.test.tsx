/** UX-33 source constraint regressions use synthetic recipients and no payment submission; browser/native fit is separate. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { useRef } from 'react';
import * as Motion from 'react-native-reanimated';
import { TipCheckout } from '@/components/TipCheckout';
import { MaloTipModal } from '@/components/TipSheetModal';
// UX-42: native sheet dock keeps its pre-density 6pt bottom clearance plus safe inset.
const original={window:Dimensions.get('window'),screen:Dimensions.get('screen')};
const mockPay=jest.fn();
jest.mock('@/hooks/useTipCheckout',()=>({useTipCheckout:()=>({startCheckout:mockPay,busy:false})}));
jest.mock('@/lib/payoutGate',()=>({fetchPayoutAllowed:async()=>true}));
jest.mock('@/context/AppRuntimeContext',()=>({useAppRuntime:()=>({live:{buttons:{MONETIZATION_TIPS_ENABLED:false},catalog:{maloAmounts:[5,10,25],maloFeeDollars:1}}})}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:24,bottom:34,left:0,right:0})}));
jest.mock('@/hooks/useAppViewport',()=>({useAppViewportWidth:()=>320}));
jest.mock('expo-blur',()=>({BlurView:require('react-native').View}));
jest.mock('@/components/Effects/CardShine',()=>({CardShine:()=>null}));
jest.mock('@/lib/haptics',()=>({impactPress:jest.fn()}));
const player={id:'fixture-player',name:'Fixture Recipient',backer_count:0}as any;
beforeEach(()=>{mockPay.mockReset().mockResolvedValue(undefined);jest.spyOn(Motion,'useSharedValue').mockImplementation(((initial:number)=>useRef({value:initial}).current)as typeof Motion.useSharedValue);});
afterEach(async()=>{await cleanup();Dimensions.set(original);jest.clearAllMocks();jest.restoreAllMocks();});
it.each([320,568,1000])('caps only the gift popup to available height, window=%s',async height=>{
 Dimensions.set({window:{width:320,height,scale:1,fontScale:1},screen:{width:320,height,scale:1,fontScale:1}});
 await render(<MaloTipModal player={player} onClose={jest.fn()}/>);
 let card=screen.getByText('Give to Fixture Recipient').parent;
 while(card&&typeof StyleSheet.flatten(card.props.style)?.maxHeight!=='number')card=card.parent;
 const available=Math.max(0,height-24-(34+6)-16);
 expect(StyleSheet.flatten(card?.props.style)).toMatchObject({maxHeight:available,height:Math.min(720,available)});
 expect(mockPay).not.toHaveBeenCalled();
});
function windowSize(height:number,fontScale=1){Dimensions.set({window:{width:320,height,scale:1,fontScale},screen:{width:320,height,scale:1,fontScale}});}
async function review(){await fireEvent.press(screen.getByLabelText('$5, +50 Aura Points ⚡'));await fireEvent.press(screen.getByLabelText('Next'));await fireEvent.press(screen.getByLabelText('Next'));}
it('keeps one checkout and exact Review draft through normal/short/large-text/normal resize',async()=>{
 windowSize(844);const view=await render(<MaloTipModal player={player} onClose={jest.fn()}/>);await review();
 for(const [height,fontScale]of[[320,1],[844,2],[844,1]]){
  await act(async()=>windowSize(height,fontScale));await view.rerender(<MaloTipModal player={player} onClose={jest.fn()}/>);
  expect(screen.getAllByLabelText('Send a gift · Pay $5.00')).toHaveLength(1);expect(screen.getByText('Your gift to Fixture Recipient')).toBeTruthy();
  const short=height-24-(34+6)-16<480||fontScale>1.3;
  expect(screen.getByTestId('gift-parent-scroll').props.scrollEnabled).toBe(short);
  expect(screen.getByTestId('gift-page-scroll').props.scrollEnabled).toBe(!short);
 }
 expect(mockPay).not.toHaveBeenCalled();
});
it('keeps mocked in-flight locks and original recipient through short-mode resize',async()=>{
 windowSize(844);let settle!:()=>void;mockPay.mockImplementation(()=>new Promise<void>(resolve=>{settle=resolve;}));const close=jest.fn();
 const view=await render(<MaloTipModal player={player} onClose={close}/>);await review();await fireEvent.press(screen.getByLabelText('Send a gift · Pay $5.00'));
 await waitFor(()=>expect(mockPay).toHaveBeenCalledTimes(1));await act(async()=>windowSize(320));
 await view.rerender(<MaloTipModal player={{...player,id:'different-fixture',name:'Replacement'}} onClose={close}/>);
 expect(screen.getByLabelText('Send a gift · Pay $5.00').props.accessibilityState.disabled).toBe(true);
 expect(screen.getByLabelText('Back').props.accessibilityState.disabled).toBe(true);expect(screen.getByText('Payment in progress…')).toBeTruthy();
 expect(screen.queryByText('Your gift to Replacement')).toBeNull();expect(mockPay).toHaveBeenCalledTimes(1);expect(close).not.toHaveBeenCalled();await act(async()=>settle());
});
it('keeps paid-but-not-recorded terminal through both mode transitions, never offering another charge',async()=>{
 windowSize(844);mockPay.mockImplementation(async args=>args.onPaid());const view=await render(<MaloTipModal player={player} onClose={jest.fn()}/>);await review();
 await fireEvent.press(screen.getByLabelText('Send a gift · Pay $5.00'));await waitFor(()=>expect(screen.getByText('Payment received')).toBeTruthy());
 for(const height of[320,844]){await act(async()=>windowSize(height));await view.rerender(<MaloTipModal player={player} onClose={jest.fn()}/>);expect(screen.getByText('Payment received')).toBeTruthy();expect(screen.queryByLabelText('Send a gift · Pay $5.00')).toBeNull();}
 expect(mockPay).toHaveBeenCalledTimes(1);
});
it('keeps exact Review copy and a bounded wrapping Pay label without starting payment',async()=>{
 await render(<TipCheckout player={player} embedded/>);
 await fireEvent.press(screen.getByLabelText('$5, +50 Aura Points ⚡'));
 await fireEvent.press(screen.getByLabelText('Next'));await fireEvent.press(screen.getByLabelText('Next'));
 const button=screen.getByLabelText('Send a gift · Pay $5.00');
 expect(StyleSheet.flatten(button.props.style)).toMatchObject({minWidth:0,minHeight:48,maxWidth:'100%'});
 const label=screen.getByText('Send a gift · Pay $5.00');
 expect(StyleSheet.flatten(label.props.style)).toMatchObject({minWidth:0,flexShrink:1,textAlign:'center'});
 expect(label.props.numberOfLines).toBeUndefined();
 expect(StyleSheet.flatten(button.parent!.props.style).flexWrap).toBe('wrap');
 expect(screen.getByText('Total you pay')).toBeTruthy();expect(mockPay).not.toHaveBeenCalled();
});
