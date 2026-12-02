/** UX-41 compact presentation: account first, no public tag workflow, and details bound to the current reel. */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { ReelAttribution } from '../ReelAttribution';
const mockHandlers=new Map<string,()=>void>();
jest.mock('@/components/UI/HapticPressable',()=>{const actual=jest.requireActual('@/components/UI/HapticPressable');return {HapticPressable:(props:any)=>{if(props.accessibilityLabel)mockHandlers.set(props.accessibilityLabel,props.onPress);return <actual.HapticPressable {...props}/>;}};});
jest.mock('@/hooks/useSheetFrame',()=>({useSheetFrame:()=>({dock:{paddingBottom:12},card:{padding:12}})}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
jest.mock('@/components/UI/SheetRise',()=>({SheetRise:require('react-native').View}));
jest.mock('@expo/vector-icons/Ionicons',()=> 'Ionicons');
const uploader={profileId:'11111111-1111-4111-8111-111111111111',label:'tray',username:'tray',viewerUserId:'auth-A',isCurrent:()=>true};
it('shows the current uploader first and omits placeholder tag states',async()=>{
 const open=jest.fn();await render(<ReelAttribution reelId="r1" uploader={uploader} viewerUserId="auth-A" onOpenUploader={open} caption="test1"/>);
 expect(screen.getByText('@tray')).toBeTruthy();expect(screen.getByTestId('reel-compact-caption').props.numberOfLines).toBe(2);
 expect(screen.queryByText(/Not tagged|Tag pending/)).toBeNull();await fireEvent.press(screen.getByLabelText('Posted by @tray. Open account'));expect(open).toHaveBeenCalledWith(uploader.profileId);
});
it('fails closed for another viewer and keeps unavailable identity unlinked',async()=>{
 const open=jest.fn();await render(<ReelAttribution reelId="r1" uploader={uploader} viewerUserId="auth-B" onOpenUploader={open}/>);
 expect(screen.getByText('Account unavailable')).toBeTruthy();await fireEvent.press(screen.getByLabelText('Posted by account unavailable'));expect(open).not.toHaveBeenCalled();
});
it('places full caption and context in one bounded details sheet and closes it on reel change',async()=>{
 const view=await render(<ReelAttribution reelId="r1" uploader={uploader} viewerUserId="auth-A" caption="A long Highlight description" context="School · Aura"/>);
 await fireEvent.press(screen.getByLabelText('More about this Highlight'));const scroll=screen.getByTestId('reel-attribution-details-scroll');
 expect(within(scroll).getByText('A long Highlight description')).toBeTruthy();expect(within(scroll).queryByLabelText('Close Highlight details')).toBeNull();
 await view.rerender(<ReelAttribution reelId="r2" uploader={uploader} viewerUserId="auth-A" caption="Next"/>);await act(async()=>{});expect(screen.queryByTestId('reel-attribution-details-scroll')).toBeNull();
});
it('only a confirmed athlete name passed by caller appears as secondary context',async()=>{
 await render(<ReelAttribution reelId="r1" uploader={null} athleteName="Jordan"/>);expect(screen.getByText('Featuring Jordan')).toBeTruthy();
});
it('keeps details open through same-reel rerenders but never revives them after A to B to A',async()=>{
 const view=await render(<ReelAttribution reelId="A" uploader={uploader} viewerUserId="auth-A" caption="First" onOpenAthlete={()=>undefined}/>);
 await fireEvent.press(screen.getByLabelText('More about this Highlight'));
 await view.rerender(<ReelAttribution reelId="A" uploader={uploader} viewerUserId="auth-A" caption="First" onOpenAthlete={()=>undefined}/>);
 expect(screen.getByTestId('reel-attribution-details-scroll')).toBeTruthy();
 await view.rerender(<ReelAttribution reelId="B" uploader={uploader} viewerUserId="auth-A" caption="Second"/>);
 await view.rerender(<ReelAttribution reelId="A" uploader={uploader} viewerUserId="auth-A" caption="First"/>);
 expect(screen.queryByTestId('reel-attribution-details-scroll')).toBeNull();
});
it('without a viewer or with an expired identity shows unavailable and no link',async()=>{
 const open=jest.fn();const view=await render(<ReelAttribution reelId="r1" uploader={uploader} onOpenUploader={open}/>);expect(screen.getByText('Account unavailable')).toBeTruthy();
 await view.rerender(<ReelAttribution reelId="r1" uploader={{...uploader,isCurrent:()=>false}} viewerUserId="auth-A" onOpenUploader={open}/>);expect(screen.getByText('Account unavailable')).toBeTruthy();
 await fireEvent.press(screen.getByLabelText('Posted by account unavailable'));expect(open).not.toHaveBeenCalled();
});
it('a retained A action cannot run again after A to B to A, and a guard change closes open details',async()=>{
 const openA=jest.fn(),guard1=()=>true,guard2=()=>true;
 const view=await render(<ReelAttribution reelId="A" uploader={uploader} viewerUserId="auth-A" sessionCurrent={guard1} onOpenUploader={openA} caption="One"/>);
 const retained=mockHandlers.get('Posted by @tray. Open account')!;const retainedMore=mockHandlers.get('More about this Highlight')!;
 await view.rerender(<ReelAttribution reelId="B" uploader={uploader} viewerUserId="auth-A" sessionCurrent={guard1} onOpenUploader={openA} caption="Two"/>);
 await view.rerender(<ReelAttribution reelId="A" uploader={uploader} viewerUserId="auth-A" sessionCurrent={guard1} onOpenUploader={openA} caption="One"/>);
 await act(async()=>{retained();retainedMore();});expect(openA).not.toHaveBeenCalled();expect(screen.queryByTestId('reel-attribution-details-scroll')).toBeNull();
 await fireEvent.press(screen.getByLabelText('More about this Highlight'));expect(screen.getByTestId('reel-attribution-details-scroll')).toBeTruthy();
 await view.rerender(<ReelAttribution reelId="A" uploader={uploader} viewerUserId="auth-A" sessionCurrent={guard2} onOpenUploader={openA} caption="One"/>);
 expect(screen.queryByTestId('reel-attribution-details-scroll')).toBeNull();
 await view.rerender(<ReelAttribution reelId="A" uploader={uploader} viewerUserId="auth-A" sessionCurrent={()=>false} onOpenUploader={openA} caption="One"/>);
 expect(screen.getByText('Account unavailable')).toBeTruthy();
});
