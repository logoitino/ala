/** UX-41 identity reads use synthetic rows only and prove denied or stale identity never becomes attribution. */
import { attachReelAuthors } from '../reelAuthors';
const mockRpc=jest.fn();
jest.mock('@/lib/rpc',()=>({callRpc:(...args:unknown[])=>mockRpc(...args)}));
const mockClient=jest.fn();
jest.mock('@/lib/offlineActor',()=>({assertCurrent:(actor:{isCurrent:()=>boolean})=>{if(!actor.isCurrent())throw new Error('Account changed');},createOfflineActorClient:(...args:unknown[])=>mockClient(...args)}));
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const actor=(current=()=>true)=>({userId:'auth-A',isCurrent:current});
const row=(n:number,extra:Record<string,unknown>={})=>({id:id(n),username:`fan${n}`,full_name:`Private${n} Surname`,avatar_url:'https://private.invalid/a.jpg',viewer_relation:'stranger',account_private:false,...extra});
beforeEach(()=>{mockRpc.mockReset();mockClient.mockReset();mockClient.mockImplementation(async(fenced:{isCurrent:()=>boolean})=>({fenced}));});
it('admits only positive current relations and minimizes labels without media',async()=>{
 mockRpc.mockResolvedValue([row(1),row(2,{viewer_relation:'friend',username:null}),row(3,{viewer_relation:'self',account_private:true})]);
 const out=await attachReelAuthors([1,2,3].map(n=>({uploaded_by:id(n)})),{actor:actor(),client:{} as never},()=>true);
 expect(out.map(item=>item.uploader?.label)).toEqual(['fan1','Private2','fan3']);expect(JSON.stringify(out)).not.toContain('private.invalid');
});
it.each([['guest',false],['blocked',false],['admin',false],['guardian',false],[null,false],['stranger',true],['stranger',undefined]])('suppresses %s/private=%s even with visible-looking fields',async(relation,accountPrivate)=>{
 mockRpc.mockResolvedValue([row(1,{viewer_relation:relation,account_private:accountPrivate})]);
 expect((await attachReelAuthors([{uploaded_by:id(1)}],{actor:actor(),client:{} as never},()=>true))[0].uploader).toBeNull();
});
it('rejects unexpected and duplicate rows and caps serial chunks',async()=>{
 mockRpc.mockImplementation(async(_fn:string,args:{profile_ids:string[]})=>{const rows=args.profile_ids.slice(0,-2).map(value=>row(Number(value.slice(-12))));return [...rows,row(999),row(Number(args.profile_ids[0].slice(-12)))];});
 const out=await attachReelAuthors(Array.from({length:230},(_,i)=>({uploaded_by:id(i+1)})),{actor:actor(),client:{} as never},()=>true);
 expect(mockRpc).toHaveBeenCalledTimes(4);expect(mockRpc.mock.calls.every(call=>call[1].profile_ids.length<=50)).toBe(true);
 expect(out[0].uploader).toBeNull();expect(out[1].uploader?.label).toBe('fan2');expect(out[229].uploader).toBeNull();
});
it('without an originating actor performs no identity read or legacy fallback',async()=>{
 expect(await attachReelAuthors([{uploaded_by:id(1),uploader_name:'legacy'} as never])).toEqual([{uploaded_by:id(1),uploader_name:'legacy',uploader:null}]);expect(mockRpc).not.toHaveBeenCalled();
});
it('a response returned after account change is never attached',async()=>{
 let current=true;mockRpc.mockImplementation(async()=>{current=false;return [row(1)];});
 await expect(attachReelAuthors([{uploaded_by:id(1)}],{actor:actor(()=>current),client:{} as never},()=>true)).rejects.toThrow('Account changed');
});
it('a caller without a current list-read guard, or a superseded read, performs or commits no identity read',async()=>{
 expect((await attachReelAuthors([{uploaded_by:id(1)}],{actor:actor(),client:{} as never}))[0].uploader).toBeNull();expect(mockRpc).not.toHaveBeenCalled();
 let currentRead=true;mockRpc.mockImplementation(async()=>{currentRead=false;return [row(1)];});
 expect((await attachReelAuthors([{uploaded_by:id(1)}],{actor:actor(),client:{} as never},()=>currentRead))[0].uploader).toBeNull();
});
it('the identity transport dispatch fence includes the caller read, so a read superseded during token resolution sends nothing',async()=>{
 let currentRead=true,releaseToken!:()=>void;
 mockClient.mockImplementation((fenced:{isCurrent:()=>boolean})=>new Promise(resolve=>{releaseToken=()=>resolve({fenced});}));
 mockRpc.mockImplementation(async(_fn:string,_args:unknown,client:{fenced:{isCurrent:()=>boolean}})=>{if(!client.fenced.isCurrent())throw new Error('Account changed');return [row(1)];});
 const pending=attachReelAuthors([{uploaded_by:id(1)}],{actor:actor(),client:{} as never},()=>currentRead);
 currentRead=false;releaseToken();
 expect((await pending)[0].uploader).toBeNull();expect(mockRpc).not.toHaveBeenCalled();
 currentRead=true;mockClient.mockImplementation(async(fenced:{isCurrent:()=>boolean})=>({fenced}));mockRpc.mockResolvedValue([row(1)]);
 const kept=(await attachReelAuthors([{uploaded_by:id(1)}],{actor:actor(),client:{} as never},()=>currentRead))[0].uploader;currentRead=false;
 expect(kept?.isCurrent()).toBe(true);
});
it('optional identity transport failure or no author IDs leaves playable rows intact without an identity read',async()=>{
 mockClient.mockRejectedValue(new Error('token unavailable'));
 expect(await attachReelAuthors([{uploaded_by:id(1)}],{actor:actor(),client:{} as never},()=>true)).toEqual([{uploaded_by:id(1),uploader:null}]);
 mockClient.mockReset();expect(await attachReelAuthors([{uploaded_by:null}],{actor:actor(),client:{} as never},()=>true)).toEqual([{uploaded_by:null,uploader:null}]);
 expect(mockClient).not.toHaveBeenCalled();expect(mockRpc).not.toHaveBeenCalled();
});
