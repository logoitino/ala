/** Vault participant tests use synthetic snapshots; no hosted writes, payment or media access are executed. */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { VaultLibraryPanel } from '../VaultLibraryPanel';
import type { VaultLibrarySnapshot } from '@/lib/vaultLibrary';
const O='11111111-1111-4111-8111-111111111111',P='22222222-2222-4222-8222-222222222222',L='33333333-3333-4333-8333-333333333333',C='44444444-4444-4444-8444-444444444444',R='55555555-5555-4555-8555-555555555555';
let mockAuth:any, mockHeight=568;
const mockRead=jest.fn(),mockCreate=jest.fn(),mockUpdate=jest.fn(),mockSave=jest.fn(),mockAttach=jest.fn(),mockRemove=jest.fn(),mockHandlers=new Map<string,()=>void>();
jest.mock('react-native',()=>{const real=jest.requireActual('react-native');const result=Object.create(real);Object.defineProperty(result,'useWindowDimensions',{value:()=>({height:mockHeight,width:320,scale:1,fontScale:1})});return result;});
jest.mock('@/components/UI/HapticPressable',()=>{const actual=jest.requireActual('@/components/UI/HapticPressable');return {HapticPressable:(props:any)=>{mockHandlers.set(props.accessibilityLabel,props.onPress);return <actual.HapticPressable {...props}/>;}};});
jest.mock('@/context/AuthContext',()=>({useAuth:()=>mockAuth}));
jest.mock('@/services/OfflineQueue',()=>({offlineQueue:{captureActor:(userId:string)=>({userId,isCurrent:()=>true})}}));
jest.mock('@/hooks/useSheetFrame',()=>({useSheetFrame:()=>({dock:{paddingBottom:20},card:{padding:12}})}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:12,bottom:0,left:0,right:0})}));
jest.mock('@/components/UI/SheetRise',()=>({SheetRise:require('react-native').View}));
jest.mock('@expo/vector-icons/Ionicons',()=> 'Ionicons');
jest.mock('@/lib/vaultLibrary',()=>({fetchVaultLibrary:(...args:unknown[])=>mockRead(...args),createVaultLibrary:(...args:unknown[])=>mockCreate(...args),updateVaultLibrary:(...args:unknown[])=>mockUpdate(...args),saveVaultCollection:(...args:unknown[])=>mockSave(...args),attachVaultItem:(...args:unknown[])=>mockAttach(...args),removeVaultMetadata:(...args:unknown[])=>mockRemove(...args)}));
jest.mock('@/components/UI/Kit',()=>{const {Text,View,Pressable}=require('react-native');return {
 KitBadge:({label}:any)=><View><Text>{label}</Text></View>,
 KitButton:({label,accessibilityLabel,onPress,disabled}:any)=>{mockHandlers.set(accessibilityLabel??label,onPress);return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel??label} onPress={onPress} disabled={disabled}><Text>{label}</Text></Pressable>;},
 KitChip:({label,onPress,selected,disabled}:any)=>{mockHandlers.set(label,onPress);return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected}} onPress={onPress} disabled={disabled}><Text>{label}</Text></Pressable>;}};});
function data(owner=O,manage=true,allowed=true):VaultLibrarySnapshot{return {ownerProfileId:owner,available:true,mode:manage?'manage':'view',creatorActive:allowed,viewerActive:!manage,operatingAllowed:manage&&allowed,library:{id:L,intro:manage?'Fixture introduction':null,revision:manage?1:0,paused:false,published:true},collections:[{id:C,title:'Fixture collection',description:'Real metadata',audience:'preview',published:true,pinned:false,position:0,revision:manage?1:0,items:[]}]};}
const props={ownerProfileId:O,name:'Fixture Owner',clips:[{id:R,title:'Owned clip',uploadedBy:O},{id:P,title:'Other clip',uploadedBy:P}]};
beforeEach(()=>{jest.clearAllMocks();mockHandlers.clear();mockHeight=568;mockAuth={user:{id:'auth-A',is_anonymous:false},profile:{id:O,user_id:'auth-A'},isGuest:false,isSessionCurrent:()=>true};mockRead.mockImplementation(async(owner:string,manage:boolean)=>data(owner,manage));mockSave.mockImplementation(async()=>({...data(),library:{...data().library!,revision:2},collections:[{...data().collections[0],revision:2}]}));});
it('reads own management with canonical profile and keeps viewing independent',async()=>{
 await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});expect(mockRead).toHaveBeenCalledWith(O,true,expect.objectContaining({userId:'auth-A'}));
 await fireEvent.press(screen.getByLabelText('Your viewer access'));await act(async()=>{});expect(mockRead).toHaveBeenLastCalledWith(O,false,expect.any(Object));expect(screen.queryByLabelText('New collection')).toBeNull();
 expect(screen.getByText(/Your membership is current for this Vault/)).toBeTruthy();
});
it('a viewer needs no creator plan and sees metadata only, not a protected playback action',async()=>{
 mockRead.mockResolvedValue({...data(P,false,false),viewerActive:true});await render(<VaultLibraryPanel {...props} ownerProfileId={P}/>);await act(async()=>{});
 expect(screen.getByText('Fixture collection')).toBeTruthy();expect(screen.queryByLabelText('New collection')).toBeNull();expect(screen.getByText('Metadata only · no protected playback link')).toBeTruthy();
});
it.each([undefined,'not-a-profile'])('missing/invalid target%s performs no query or viewer-ID fallback',async(ownerProfileId)=>{
 await render(<VaultLibraryPanel {...props} ownerProfileId={ownerProfileId}/>);expect(mockRead).not.toHaveBeenCalled();
});
it('clears outgoing data and ignores a delayed prior account reply',async()=>{
 let finish!:(value:VaultLibrarySnapshot)=>void;mockRead.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));const view=await render(<VaultLibraryPanel {...props}/>);
 mockAuth={...mockAuth,user:{id:'auth-B'},profile:{id:P,user_id:'auth-B'},isSessionCurrent:()=>true};mockRead.mockResolvedValueOnce({...data(O,false),collections:[]});await view.rerender(<VaultLibraryPanel {...props}/>);
 await act(async()=>finish(data()));expect(screen.queryByText('Fixture introduction')).toBeNull();expect(screen.queryByLabelText('New collection')).toBeNull();
});
it('server operating permission—not creator status alone—gates writes while recovery remains available',async()=>{
 mockRead.mockResolvedValue({...data(),operatingAllowed:false,creatorActive:true});await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});
 expect(screen.queryByLabelText('New collection')).toBeNull();await fireEvent.press(screen.getByLabelText('Unpublish my library'));expect(screen.getByText('Unpublish this library?')).toBeTruthy();expect(mockRemove).not.toHaveBeenCalled();
});
it('a current collection editor has one finite scroll with Cancel outside, and uses exact CAS on Save',async()=>{
 await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});await fireEvent.press(screen.getByLabelText('Edit collection'));
 const scroll=screen.getByTestId('vault-editor-scroll');expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({flexShrink:1,minHeight:0});
 let p:any=scroll.parent;while(p&&StyleSheet.flatten(p.props.style)?.maxHeight===undefined)p=p.parent;expect(StyleSheet.flatten(p.props.style).maxHeight).toBe(520);
 expect(within(scroll).queryByLabelText('Cancel Vault editor')).toBeNull();await fireEvent.press(screen.getByLabelText('Save Vault changes'));await act(async()=>{});
 expect(mockSave).toHaveBeenCalledWith(O,1,expect.objectContaining({id:C,title:'Fixture collection',audience:'preview',position:0}),expect.objectContaining({userId:'auth-A'}));
});
it('a retained save after editor dismissal cannot dispatch',async()=>{
 await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});await fireEvent.press(screen.getByLabelText('Edit collection'));const save=mockHandlers.get('Save Vault changes')!;
 await fireEvent.press(screen.getByLabelText('Cancel Vault editor'));await act(async()=>save());expect(mockSave).not.toHaveBeenCalled();
});
it('uncertain writes invalidate permission and require Reload rather than repeat or optimistic success',async()=>{
 mockSave.mockRejectedValue(new Error('unknown outcome'));await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});await fireEvent.press(screen.getByLabelText('Edit collection'));
 const save=mockHandlers.get('Save Vault changes')!;await fireEvent.press(screen.getByLabelText('Save Vault changes'));await act(async()=>{});await act(async()=>save());expect(mockSave).toHaveBeenCalledTimes(1);expect(screen.getByText(/The change was not confirmed/)).toBeTruthy();
});
it('attachment choices include only already-owned source IDs, no URL or broad search',async()=>{
 await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});await fireEvent.press(screen.getByLabelText('Add clip reference'));expect(screen.getByLabelText('Owned clip')).toBeTruthy();expect(screen.queryByLabelText('Other clip')).toBeNull();expect(mockAttach).not.toHaveBeenCalled();
});
it('mode switch immediately invalidates a pending surface actor before deferred dispatch',async()=>{
 let proceed!:()=>void;const dispatch=jest.fn();mockSave.mockImplementation((_owner,_rev,_draft,actor)=>new Promise(resolve=>{proceed=()=>{if(actor.isCurrent())dispatch();resolve(data());};}));
 await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});await fireEvent.press(screen.getByLabelText('Edit collection'));await fireEvent.press(screen.getByLabelText('Save Vault changes'));
 await fireEvent.press(screen.getByLabelText('Your viewer access'));await act(async()=>proceed());expect(dispatch).not.toHaveBeenCalled();expect(mockRead).toHaveBeenLastCalledWith(O,false,expect.any(Object));
});
it('uncertainty provides an explicit discard-and-reload action inside the editor',async()=>{
 mockSave.mockRejectedValue(new Error('unknown outcome'));await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});await fireEvent.press(screen.getByLabelText('Edit collection'));await fireEvent.press(screen.getByLabelText('Save Vault changes'));await act(async()=>{});
 expect(within(screen.getByTestId('vault-editor-scroll')).getByLabelText('Discard draft and reload library')).toBeTruthy();await fireEvent.press(screen.getByLabelText('Discard draft and reload library'));await act(async()=>{});
 expect(screen.queryByLabelText('Vault collection name')).toBeNull();expect(mockRead).toHaveBeenCalledTimes(2);expect(mockSave).toHaveBeenCalledTimes(1);
});
it('an old mode switch cannot invalidate the new viewer read or Reload',async()=>{
 await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});const stale=mockHandlers.get('Your viewer access')!;
 await fireEvent.press(screen.getByLabelText('Your viewer access'));await act(async()=>stale());
 const before=mockRead.mock.calls.length;await fireEvent.press(screen.getByLabelText('Reload Vault library'));await act(async()=>{});expect(mockRead).toHaveBeenCalledTimes(before+1);expect(mockRead).toHaveBeenLastCalledWith(O,false,expect.any(Object));
});
it('switching to actual viewer mode unmounts a management draft and fences its retained callback',async()=>{
 await render(<VaultLibraryPanel {...props}/>);await act(async()=>{});await fireEvent.press(screen.getByLabelText('Edit collection'));const save=mockHandlers.get('Save Vault changes')!;
 await fireEvent.press(screen.getByLabelText('Your viewer access'));await act(async()=>save());expect(mockSave).not.toHaveBeenCalled();expect(screen.queryByLabelText('Vault collection name')).toBeNull();
});
