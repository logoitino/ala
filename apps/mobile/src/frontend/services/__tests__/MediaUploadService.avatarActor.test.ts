/** Avatar origin-account regression: injected bound clients prove file awaits never borrow global Storage/profile transport. */
import { createMediaUploadService } from '../MediaUploadService';

const mockSession = jest.fn();
const mockGlobalUpload = jest.fn(), mockGlobalUpdate = jest.fn();
const mockUpload = jest.fn(), mockUpdate = jest.fn(), mockBind = jest.fn();
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: {
 auth: {getSession: () => mockSession(), getUser: async () => ({data:{user:{id:'owner-a'}}})},
 storage: {from: () => ({upload: (...args: unknown[]) => {mockGlobalUpload(...args);return mockUpload(...args);},getPublicUrl: (path: string) => ({data:{publicUrl:`https://global.invalid/${path}`}})})}, from: () => ({update: (row: unknown) => {mockGlobalUpdate(row);return {eq: (column: string,id: string) => ({select:()=>({maybeSingle:()=>mockUpdate('profiles',row,column,id)})})};}}),
}}));
jest.mock('@/services/OfflineQueue', () => ({offlineQueue:{captureActor:()=>null}}));
jest.mock('@/lib/offlineActor', () => ({createOfflineActorClient: (...args: unknown[]) => mockBind(...args),
 assertCurrent: (actor: {userId: string; isCurrent: () => boolean}) => {if (!actor.userId || !actor.isCurrent()) throw new Error('Account changed');},
}));
const bound = { storage: {from: () => ({upload: (...args: unknown[]) => mockUpload(...args), getPublicUrl: (path: string) => ({data:{publicUrl:`https://media.invalid/avatars/${path}`}})})},
 from: (table: string) => ({update: (row: unknown) => ({eq: (column: string,id: string) => ({select:()=>({maybeSingle:()=>mockUpdate(table,row,column,id)})})})}) };
const originalFetch=global.fetch;
let current=true;
const actor=()=>({userId:'owner-a',isCurrent:()=>current});
const waitForCall=async(fn:()=>boolean)=>{for(let i=0;i<100;i++){if(fn())return;await Promise.resolve();}throw new Error('Expected media stage was not reached');};
const deferred=<T>()=>{let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>{resolve=done;});return {promise,resolve};};
beforeEach(()=>{jest.clearAllMocks();current=true;mockSession.mockResolvedValue({data:{session:{user:{id:'owner-a',is_anonymous:false},access_token:'token-a'}},error:null});
 mockBind.mockResolvedValue(bound);mockUpload.mockResolvedValue({error:null});mockUpdate.mockImplementation(async(_table: string,row:object,_column:string,id:string)=>({data:{user_id:id,...row},error:null}));
 global.fetch=jest.fn(async()=>({arrayBuffer:async()=>new ArrayBuffer(8)})) as unknown as typeof fetch;
});
afterEach(()=>{global.fetch=originalFetch;});
it('uses the originating client for default Storage and the exact owner profile update',async()=>{
 const origin=actor();const stored=await createMediaUploadService().uploadAvatar('file:///a.png',undefined,origin);
 expect(mockBind).toHaveBeenCalledWith(expect.objectContaining({userId:origin.userId,isCurrent:expect.any(Function)}));expect(mockUpload).toHaveBeenCalledWith(expect.stringMatching(/^owner-a\/\d+\.jpg$/),expect.any(ArrayBuffer),{contentType:'image/png',upsert:true});
 expect(mockUpdate).toHaveBeenCalledWith('profiles',{avatar_url:stored},'user_id','owner-a');expect(mockGlobalUpload).not.toHaveBeenCalled();expect(mockGlobalUpdate).not.toHaveBeenCalled();
});
it('keeps explicitly injected Storage while binding the profile update',async()=>{
 const upload=jest.fn(async()=>({data:null,error:null}));const storage={upload,publicUrl:()=> 'https://custom.invalid/avatar',sign:jest.fn(),list:jest.fn(),remove:jest.fn()};
 await createMediaUploadService(storage).uploadAvatar('file:///a.jpg',undefined,actor());expect(upload).toHaveBeenCalledTimes(1);expect(mockUpload).not.toHaveBeenCalled();expect(mockUpdate).toHaveBeenCalledWith('profiles',{avatar_url:'https://custom.invalid/avatar'},'user_id','owner-a');
});
it('does not dispatch Storage after the account changes during file reading',async()=>{
 const read=deferred<ArrayBuffer>();global.fetch=jest.fn(async()=>({arrayBuffer:()=>read.promise})) as unknown as typeof fetch;
 const work=createMediaUploadService().uploadAvatar('file:///a.jpg',undefined,actor());
 await waitForCall(()=>jest.mocked(global.fetch).mock.calls.length>0);current=false;read.resolve(new ArrayBuffer(8));
 await expect(work).rejects.toThrow(/account changed/i);expect(mockUpload).not.toHaveBeenCalled();expect(mockUpdate).not.toHaveBeenCalled();
});
it('does not update a profile after account switch while the originating upload finishes',async()=>{
 const pending=deferred<{error:null}>();mockUpload.mockReturnValueOnce(pending.promise);
 const work=createMediaUploadService().uploadAvatar('file:///a.jpg',undefined,actor());await waitForCall(()=>mockUpload.mock.calls.length>0);
 current=false;pending.resolve({error:null});await expect(work).rejects.toThrow(/account changed/i);expect(mockUpdate).not.toHaveBeenCalled();expect(mockGlobalUpload).not.toHaveBeenCalled();
});
it('checks again after progress callbacks before starting another mutation',async()=>{
 await expect(createMediaUploadService().uploadAvatar('file:///a.jpg',n=>{if(n===0.8)current=false;},actor())).rejects.toThrow(/account changed/i);expect(mockUpload).toHaveBeenCalledTimes(1);expect(mockUpdate).not.toHaveBeenCalled();
});
it.each(['mismatch','anonymous','missing','expired','token_expired'] as const)('refuses %s actor/session before reading bytes or mutating',async kind=>{
 if(kind==='mismatch')mockSession.mockResolvedValue({data:{session:{user:{id:'owner-b'},access_token:'token-b'}}});
 if(kind==='expired')current=false;
 if(kind==='token_expired')mockSession.mockResolvedValue({data:{session:{user:{id:'owner-a'},access_token:'token-a',expires_at:1}}});
 if(kind==='anonymous')mockSession.mockResolvedValue({data:{session:{user:{id:'owner-a',is_anonymous:true},access_token:'token-a'}}});
 await expect(createMediaUploadService().uploadAvatar('file:///a.jpg',undefined,kind==='missing'?undefined:actor())).rejects.toThrow();
 expect(global.fetch).not.toHaveBeenCalled();expect(mockBind).not.toHaveBeenCalled();expect(mockUpload).not.toHaveBeenCalled();expect(mockUpdate).not.toHaveBeenCalled();
});
