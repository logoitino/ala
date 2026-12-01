/** UX-39 Booster peek identity/navigation uses current synthetic board rows, never labels or backend writes. */
import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { TopAuraBoosters } from '../TopAuraBoosters';
import { auraTierForPoints } from '@/lib/aura';
let mockRows:any[]=[];const mockPush=jest.fn();let mockAccount:any;
const mockHandlers=new Map<string,()=>void>();
jest.mock('@/components/UI/AnimatedButton',()=>{const actual=jest.requireActual('@/components/UI/AnimatedButton');return {AnimatedButton:(props:any)=>{mockHandlers.set(props.accessibilityLabel,props.onPress);return <actual.AnimatedButton {...props}/>;}};});
jest.mock('@/data/devPersonas',()=>({DEV_PERSONAS:[{id:'dev-rookie_sam'},{id:'33333333-3333-4333-8333-333333333333'}]}));
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const row=(id:string,name:string,points=20)=>({id,full_name:name,username:name.toLowerCase(),aura_points:points,current_tier:auraTierForPoints(points)});
jest.mock('expo-router',()=>({useRouter:()=>({push:mockPush})}));
jest.mock('@/hooks/useAuraBoosters',()=>({useAuraBoosters:()=>({boosters:mockRows})}));
jest.mock('@/context/AuthContext',()=>({useOptionalAuth:()=>mockAccount}));
jest.mock('@/components/UI/SheetRise',()=>({SheetRise:require('react-native').View}));
jest.mock('@/hooks/useSheetFrame',()=>({useSheetFrame:()=>({dock:{paddingBottom:20},card:{}})}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:12,bottom:10,left:0,right:0})}));
jest.mock('@/hooks/useReduceMotion',()=>({useReduceMotion:()=>true}));
jest.mock('@/lib/haptics',()=>({impactPress:jest.fn()}));
jest.mock('@expo/vector-icons/Ionicons',()=> 'Ionicons');
beforeEach(()=>{jest.clearAllMocks();mockHandlers.clear();mockRows=[row(A,'Fixture Alpha'),row(B,'Fixture Beta')];mockAccount={user:{id:'owner-A'},isSessionCurrent:()=>true};});
const open=async()=>{await fireEvent.press(screen.getByLabelText(/^1\. Fixture Alpha/));};
it('keeps passive no-provider peeks but does not manufacture route admission',async()=>{
 mockAccount=null;await render(<TopAuraBoosters/>);await open();expect(screen.getByLabelText('Close booster profile')).toBeTruthy();expect(screen.queryByLabelText('Browse all Highlights')).toBeNull();expect(screen.queryByLabelText('View profile · Fixture Alpha')).toBeNull();
});
it('keeps taps live after Strict Mode effect remount checks',async()=>{
 await render(<StrictMode><TopAuraBoosters/></StrictMode>);await open();expect(screen.getByLabelText('Close booster profile')).toBeTruthy();
});
it('does not let a retained Close or profile link from Alpha dismiss or route a newer Beta peek',async()=>{
 await render(<TopAuraBoosters/>);await open();const close=mockHandlers.get('Close booster profile')!,link=mockHandlers.get('View profile · Fixture Alpha')!;
 await fireEvent.press(screen.getByLabelText(/^2\. Fixture Beta/));await act(async()=>{close();link();});expect(screen.getByLabelText('View profile · Fixture Beta')).toBeTruthy();expect(mockPush).not.toHaveBeenCalled();
});
it('excludes exact seeded UUID demo IDs rather than trusting their UUID shape',async()=>{
 mockRows=[row('33333333-3333-4333-8333-333333333333','Fixture UUID Demo')];await render(<TopAuraBoosters/>);await fireEvent.press(screen.getByLabelText(/^1\. Fixture UUID Demo/));expect(screen.queryByLabelText('View profile · Fixture UUID Demo')).toBeNull();
});
it('keeps the selected person after rank reorder and routes the current real profile ID',async()=>{
 const view=await render(<TopAuraBoosters/>);await open();mockRows=[mockRows[1],mockRows[0]];await view.rerender(<TopAuraBoosters/>);
 expect(screen.getAllByText('Fixture Alpha')).toHaveLength(2);expect(screen.getByLabelText("View profile · Fixture Alpha")).toBeTruthy();
 await fireEvent.press(screen.getByLabelText("View profile · Fixture Alpha"));expect(mockPush).toHaveBeenCalledWith({pathname:'/user/[id]',params:{id:A,kind:'profile'}});expect(screen.queryByLabelText('Close booster profile')).toBeNull();
});
it('closes a missing selection and does not revive it when the row reappears',async()=>{
 const view=await render(<TopAuraBoosters/>);await open();const rows=mockRows;mockRows=[rows[1]];await view.rerender(<TopAuraBoosters/>);expect(screen.queryByLabelText('Close booster profile')).toBeNull();
 mockRows=rows;await view.rerender(<TopAuraBoosters/>);expect(screen.queryByLabelText('Close booster profile')).toBeNull();expect(mockPush).not.toHaveBeenCalled();
});
it('keeps demo personas peekable but never creates a guessed account profile destination',async()=>{
 mockRows=[row('dev-rookie_sam','Fixture Demo')];await render(<TopAuraBoosters/>);await fireEvent.press(screen.getByLabelText(/^1\. Fixture Demo/));expect(screen.queryByLabelText("View profile · Fixture Demo")).toBeNull();
 await fireEvent.press(screen.getByLabelText('Browse all Highlights'));expect(mockPush).toHaveBeenCalledWith('/');
});
it('invalidates an open peek across account change and retains bounded scroll with fixed Close',async()=>{
 const view=await render(<TopAuraBoosters/>);await open();const body=screen.getByTestId('booster-peek-scroll');expect(StyleSheet.flatten(body.props.style)).toMatchObject({minHeight:0,flexShrink:1});
 mockAccount={user:{id:'owner-B'},isSessionCurrent:()=>true};await view.rerender(<TopAuraBoosters/>);expect(screen.queryByLabelText('Close booster profile')).toBeNull();expect(mockPush).not.toHaveBeenCalled();
});
