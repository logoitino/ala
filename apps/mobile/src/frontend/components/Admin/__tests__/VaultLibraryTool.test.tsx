/** Admin Vault review checks read/pause scope and uncertainty; synthetic promises never touch memberships or production data. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { VaultLibraryTool } from '../VaultLibraryTool';
const O='11111111-1111-4111-8111-111111111111',L='22222222-2222-4222-8222-222222222222';
let mockOwner='admin-A';let mockGuard=()=>true;const mockRead=jest.fn(),mockPause=jest.fn(),mockHandlers=new Map<string,()=>void>();
jest.mock('@/context/AuthContext',()=>({useAuth:()=>({user:{id:mockOwner},profile:{id:'11111111-1111-4111-8111-111111111111',user_id:mockOwner},isAdmin:true,isSessionCurrent:mockGuard})}));
jest.mock('@/services/OfflineQueue',()=>({offlineQueue:{captureActor:(userId:string)=>({userId,isCurrent:()=>true})}}));
jest.mock('@/lib/vaultLibrary',()=>({fetchAdminVaultLibraries:(...args:unknown[])=>mockRead(...args),pauseAdminVaultLibrary:(...args:unknown[])=>mockPause(...args)}));
jest.mock('@/components/Admin/AdminChrome',()=>{const {Text,View,Pressable,TextInput}=require('react-native');return {
 AdminPanel:({children,title}:any)=><View><Text>{title}</Text>{children}</View>,AdminRow:({children,title}:any)=><View><Text>{title}</Text>{children}</View>,
 AdminEmpty:({text}:any)=><Text>{text}</Text>,AdminNotice:({text}:any)=>text?<Text>{text}</Text>:null,
 AdminField:({label,value,onChangeText}:any)=><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}/>,
 AdminBtn:({label,onPress,disabled}:any)=>{mockHandlers.set(label,onPress);return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}><Text>{label}</Text></Pressable>;}};});
const row={ownerProfileId:O,id:L,revision:1,paused:false,published:true,collectionsCount:1,itemsCount:0,creatorActive:false,pausedAt:null,pauseReason:null};
const page=(next:string|null=null)=>({enabled:false,billingConfigured:false,mediaReady:false,libraries:[row],nextOwnerProfileId:next});
beforeEach(()=>{jest.clearAllMocks();mockHandlers.clear();mockOwner='admin-A';mockGuard=()=>true;mockRead.mockResolvedValue(page());mockPause.mockResolvedValue({...row,paused:true,revision:2});});
it('reads readiness without paid grant controls and pauses only the current reviewed row',async()=>{
 await render(<VaultLibraryTool/>);await act(async()=>{});expect(screen.getByText(/Billing: not configured/)).toBeTruthy();
 await fireEvent.press(screen.getByLabelText(`Pause library ${L}`));await act(async()=>{});expect(mockPause).toHaveBeenCalledWith(O,row,'Operational review',expect.objectContaining({userId:'admin-A'}));
 expect(screen.getByText('Library paused. No membership or media permission was granted.')).toBeTruthy();
});
it('refuses a retained old-page Pause while a newer page loads and after it resolves',async()=>{
 mockRead.mockResolvedValueOnce(page(O));const view=await render(<VaultLibraryTool/>);await act(async()=>{});const pause=mockHandlers.get(`Pause library ${L}`)!;
 let settle!:(value:unknown)=>void;mockRead.mockImplementationOnce(()=>new Promise(done=>{settle=done;}));await fireEvent.press(screen.getByLabelText('Next Vault review page'));
 await act(async()=>pause());expect(mockPause).not.toHaveBeenCalled();await act(async()=>settle({...page(),libraries:[]}));await act(async()=>pause());expect(mockPause).not.toHaveBeenCalled();await view.unmount();
});
it('uncertain pause invalidates the page until a fresh read, not an automatic retry',async()=>{
 mockPause.mockRejectedValue(new Error('unknown outcome'));await render(<VaultLibraryTool/>);await act(async()=>{});const pause=mockHandlers.get(`Pause library ${L}`)!;
 await fireEvent.press(screen.getByLabelText(`Pause library ${L}`));await act(async()=>{});await act(async()=>pause());expect(mockPause).toHaveBeenCalledTimes(1);expect(screen.getAllByText('Pause was not confirmed. Reload before trying again.').length).toBeGreaterThan(0);
});
it('changing admin account clears outgoing rows and late replies',async()=>{
 let settle!:(value:unknown)=>void;mockRead.mockImplementationOnce(()=>new Promise(done=>{settle=done;}));const view=await render(<VaultLibraryTool/>);
 mockOwner='admin-B';mockGuard=()=>true;mockRead.mockResolvedValueOnce({...page(),libraries:[]});await view.rerender(<VaultLibraryTool/>);await act(async()=>settle(page()));expect(screen.queryByLabelText(`Pause library ${L}`)).toBeNull();
});
