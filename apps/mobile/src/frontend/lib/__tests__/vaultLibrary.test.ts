/** Vault DTO and actor tests use synthetic metadata; no paid grant or backend write occurs. */
import { createVaultLibrary, fetchVaultLibrary, parseVaultLibrary, parseVaultAdmin, saveVaultCollection, attachVaultItem, removeVaultMetadata } from '../vaultLibrary';
const O='11111111-1111-4111-8111-111111111111', L='22222222-2222-4222-8222-222222222222', C='33333333-3333-4333-8333-333333333333', I='44444444-4444-4444-8444-444444444444', R='55555555-5555-4555-8555-555555555555';
const mockRpc=jest.fn(),mockClient=jest.fn();
jest.mock('@/lib/rpc',()=>({callRpc:(...args:unknown[])=>mockRpc(...args)}));
jest.mock('@/lib/offlineActor',()=>({assertCurrent:(actor:{isCurrent:()=>boolean})=>{if(!actor.isCurrent())throw new Error('Account changed');},createOfflineActorClient:(...args:unknown[])=>mockClient(...args)}));
const snapshot=(mode='manage',requestedRevision=1)=>{const revision=mode==='view'?0:requestedRevision;return {owner_profile_id:O,available:true,mode,creator_active:true,viewer_active:false,operating_allowed:mode==='manage',library:{id:L,intro:mode==='view'?null:'Intro',revision,paused:false,published:true},collections:[{id:C,title:'Collection',description:'About',audience:'preview',published:true,pinned:false,position:0,revision,items:[{id:I,reel_id:R,title:'Public play',audience:'preview',position:0,revision}]}]};};
beforeEach(()=>{jest.clearAllMocks();mockClient.mockResolvedValue({bound:'actor'});});
it('accepts only complete bounded metadata in the exact owner/mode',()=>{
 expect(parseVaultLibrary(snapshot(),O,true).collections[0].items[0].reelId).toBe(R);
 expect(()=>parseVaultLibrary(snapshot(),R,true)).toThrow();expect(()=>parseVaultLibrary(snapshot(),O,false)).toThrow();
 expect(()=>parseVaultLibrary({...snapshot(),media_url:'https://private.invalid'},O,true)).toThrow();
 const bad=snapshot();bad.collections[0].position=20;expect(()=>parseVaultLibrary(bad,O,true)).toThrow();
});
it('refuses protected item references even for a subscribed viewer, and private collections entirely',()=>{
 const raw=snapshot('view');raw.viewer_active=true;raw.collections[0].items[0].audience='subscribers';expect(()=>parseVaultLibrary(raw,O,false)).toThrow();
 raw.collections[0].items[0].audience='preview';raw.collections[0].audience='subscribers';expect(()=>parseVaultLibrary(raw,O,false)).toThrow();
 raw.collections[0].items=[];expect(parseVaultLibrary(raw,O,false).collections[0].items).toEqual([]);
 raw.collections[0].audience='private';expect(()=>parseVaultLibrary(raw,O,false)).toThrow();
});
it('unknown/denied state cannot carry memberships or hidden library data',()=>{
 const raw={owner_profile_id:O,available:false,mode:'unavailable',creator_active:false,viewer_active:false,operating_allowed:false,library:null,collections:[]};
 expect(parseVaultLibrary(raw,O,false).available).toBe(false);expect(()=>parseVaultLibrary({...raw,viewer_active:true},O,false)).toThrow();
 expect(()=>parseVaultLibrary({...raw,mode:{toString:()=> 'unavailable'}},O,false)).toThrow();
});
it('rejects an outgoing actor after an awaited read rather than publishing its reply',async()=>{
 let current=true;mockRpc.mockImplementation(async()=>{current=false;return snapshot();});
 await expect(fetchVaultLibrary(O,true,{userId:'auth',isCurrent:()=>current})).rejects.toThrow('Account changed');
});
it('checks the exact saved collection postcondition and unchanged expected actor/revision',async()=>{
 const draft={id:C,title:'Collection',description:'About',audience:'preview' as const,published:true,pinned:false,position:0};
 mockRpc.mockResolvedValue(snapshot('manage',2));await saveVaultCollection(O,1,draft,{userId:'auth',isCurrent:()=>true});
 expect(mockRpc).toHaveBeenCalledWith('upsert_vault_collection',expect.objectContaining({p_expected_actor_profile_id:O,p_expected_revision:1,p_collection_id:C}),expect.any(Object));
 const mismatch=snapshot('manage',2);mismatch.collections[0].audience='private';mockRpc.mockResolvedValue(mismatch);
 await expect(saveVaultCollection(O,1,draft,{userId:'auth',isCurrent:()=>true})).rejects.toThrow('Could not confirm');
});
it('checks attachment identity and recovery unpublish receipt without granting access',async()=>{
 mockRpc.mockResolvedValue(snapshot('manage',2));await attachVaultItem(O,1,{collectionId:C,reelId:R,audience:'preview',position:0},{userId:'auth',isCurrent:()=>true});
 const hidden=snapshot('manage',2);hidden.collections[0].items=[];mockRpc.mockResolvedValue(hidden);
 await expect(attachVaultItem(O,1,{collectionId:C,reelId:R,audience:'preview',position:0},{userId:'auth',isCurrent:()=>true})).rejects.toThrow();
 hidden.library.published=false;mockRpc.mockResolvedValue(hidden);await removeVaultMetadata(O,1,'library',L,{userId:'auth',isCurrent:()=>true});
});
it('matches SQL btrim normalization without discarding tabs or Unicode whitespace from confirmed drafts',async()=>{
 const draft={id:C,title:' \tCollection\u00a0 ',description:' \tAbout\u00a0 ',audience:'preview' as const,published:true,pinned:false,position:0};
 const raw=snapshot('manage',2);raw.collections[0].title='\tCollection\u00a0';raw.collections[0].description='\tAbout\u00a0';mockRpc.mockResolvedValue(raw);
 await expect(saveVaultCollection(O,1,draft,{userId:'auth',isCurrent:()=>true})).resolves.toMatchObject({ownerProfileId:O});
});
it('keeps recovery metadata distinct from current operating permission',()=>{
 const raw=snapshot();raw.operating_allowed=false;raw.creator_active=false;expect(parseVaultLibrary(raw,O,true).operatingAllowed).toBe(false);
 raw.operating_allowed=true;expect(()=>parseVaultLibrary(raw,O,true)).toThrow();
 const view=snapshot('view');view.operating_allowed=true;expect(()=>parseVaultLibrary(view,O,false)).toThrow();
});
it('refuses global revisions, hidden slot gaps or management pins in viewer projections',()=>{
 const raw=snapshot('view');expect(parseVaultLibrary(raw,O,false).library?.revision).toBe(0);
 raw.library.revision=17;raw.collections[0].revision=17;raw.collections[0].items[0].revision=17;expect(()=>parseVaultLibrary(raw,O,false)).toThrow();
 const gap=snapshot('view');gap.collections[0].position=3;expect(()=>parseVaultLibrary(gap,O,false)).toThrow();
 gap.collections[0].position=0;gap.collections[0].items[0].position=4;expect(()=>parseVaultLibrary(gap,O,false)).toThrow();
 const pin=snapshot('view');pin.collections[0].pinned=true;expect(()=>parseVaultLibrary(pin,O,false)).toThrow();
});
it('fences the deferred client-acquisition boundary before dispatch after a surface change',async()=>{
 let active=true,resolve!:(value:unknown)=>void;mockClient.mockReturnValueOnce(new Promise(done=>{resolve=done;}));
 const pending=createVaultLibrary(O,{userId:'auth',isCurrent:()=>active});active=false;resolve({bound:'old surface'});
 await expect(pending).rejects.toThrow('Account changed');expect(mockRpc).not.toHaveBeenCalled();
});
it('admin source flags cannot fabricate billing or playback readiness',()=>{
 const raw={enabled:false,billing_configured:false,media_ready:false,libraries:[],next_owner_profile_id:null};
 expect(parseVaultAdmin(raw).billingConfigured).toBe(false);expect(()=>parseVaultAdmin({...raw,billing_configured:true})).toThrow();
});
