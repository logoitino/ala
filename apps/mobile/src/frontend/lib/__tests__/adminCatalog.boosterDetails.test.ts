/** Admin booster saves require a current actor and an exact server readback without erasing older editor links. */
import { fetchAdminBoosters, fetchAdminSchools, upsertBooster } from '../adminCatalog';
import type { OfflineActorClient } from '../offlineActor';
jest.mock('@/lib/admin', () => ({ fetchAdminSpotlightAwards: jest.fn() }));
jest.mock('@/lib/adminShop', () => ({ fetchAdminShopProducts: jest.fn(), slugify: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { from: jest.fn(() => { throw new Error('Global transport borrowed'); }) } }));
const id = '11111111-1111-4111-8111-111111111111';
const base = { business_name:'Business', amount_cents:0 };
let current = true;
const actor = { userId:id, isCurrent:() => current };
const mockBound = jest.fn();
jest.mock('@/lib/offlineActor', () => ({ createOfflineActorClient: (...args: unknown[]) => mockBound(...args), assertCurrent: (origin: { isCurrent: () => boolean }) => { if (!origin.isCurrent()) throw new Error('Account changed'); } }));
function client(reply: (payload: Record<string, unknown>) => Promise<unknown> | unknown) {
 let payload: Record<string, unknown> = {};
 const single = jest.fn(async () => reply(payload));
 const chain: { eq: jest.Mock; select: jest.Mock; single: jest.Mock } = { eq: jest.fn(() => chain), select: jest.fn(() => chain), single };
 const update = jest.fn((value: Record<string, unknown>) => { payload=value; return chain; });
 const insert = jest.fn((value: Record<string, unknown>) => { payload=value; return chain; });
 return { transport:{ from:jest.fn(() => ({update,insert})) } as unknown as OfflineActorClient, update, insert, single };
}
beforeEach(() => { current=true; mockBound.mockReset(); });
it('validates and confirms the exact normalized new fields through the captured client', async () => {
 const bound=client(payload=>({data:{id,...payload},error:null}));
 const row=await upsertBooster({...base,website_url:'https://EXAMPLE.com/business',contact_email:'HI@example.com'},bound.transport,actor);
 expect(row).toMatchObject({id,website_url:'https://example.com/business',contact_email:'hi@example.com'});
});
it('refuses new field writes without a current actor or before any invalid draft is sent', async () => {
 const bound=client(payload=>({data:{id,...payload},error:null}));
 await expect(upsertBooster({...base,website_url:'https://example.com'},bound.transport)).rejects.toThrow(/account|admin/i);
 await expect(upsertBooster({...base,website_url:'javascript:bad'},bound.transport,actor)).rejects.toThrow(/HTTPS/);
 current=false; await expect(upsertBooster({...base,website_url:null},bound.transport,actor)).rejects.toThrow(/account/i);
 expect(bound.insert).not.toHaveBeenCalled();
});
it('preserves untouched existing public fields when an older editor updates the row', async () => {
 const bound=client(payload=>({data:{id,...payload,website_url:'https://stored.example/'},error:null}));
 const row=await upsertBooster({...base,id},bound.transport);
 expect(row.website_url).toBe('https://stored.example/'); expect(bound.update.mock.calls[0][0]).not.toHaveProperty('website_url');
});
it.each(['different ID','different stored field','no row'])('does not claim success after %s', async variant => {
 const bound=client(payload=>({data:variant==='no row'?null:{id:variant==='different ID'?'22222222-2222-4222-8222-222222222222':id,...payload,website_url:variant==='different stored field'?'https://other.example/':payload.website_url},error:null}));
 await expect(upsertBooster({...base,id,website_url:'https://example.com'},bound.transport,actor)).rejects.toThrow(/confirm/i);
});
it('reports an unapplied column without retrying or discarding the requested link', async () => {
 const bound=client(()=>({data:null,error:{code:'PGRST204',message:'website_url is missing'}}));
 await expect(upsertBooster({...base,website_url:'https://example.com'},bound.transport,actor)).rejects.toThrow(/not available|update/i);
 expect(bound.insert).toHaveBeenCalledTimes(1); expect(bound.insert.mock.calls[0][0].website_url).toBe('https://example.com/');
});
it('drops an outgoing write receipt and never borrows another session during client creation', async () => {
 let finish!: (reply:unknown)=>void;
 const bound=client(()=>new Promise(done=>{finish=done;})); mockBound.mockResolvedValue(bound.transport);
 const pending=upsertBooster({...base,website_url:'https://example.com'},undefined,actor);
 const settlement=pending.catch(error=>error);
 await Promise.resolve(); await Promise.resolve(); expect(bound.single).toHaveBeenCalledTimes(1); current=false;
 finish({data:{id},error:null}); expect(await settlement).toMatchObject({message:expect.stringMatching(/account/i)});
 expect(mockBound).toHaveBeenCalledWith(actor);
});
it('refreshes both booster and school catalogs through the supplied account transport, including the old-column fallback', async () => {
 const order=jest.fn().mockReturnValueOnce({limit:async()=>({data:[{id,...base}],error:null})})
  .mockResolvedValueOnce({data:null,error:{code:'42703'}}).mockResolvedValueOnce({data:[{id,name:'School',level:'high_school'}],error:null});
 const transport={from:jest.fn(()=>({select:()=>({order})}))} as unknown as OfflineActorClient;
 expect(await fetchAdminBoosters(transport)).toEqual([{id,...base}]);
 expect(await fetchAdminSchools(transport)).toEqual([expect.objectContaining({id,name:'School'})]);
 expect(order).toHaveBeenCalledTimes(3);
});
it('does not dispatch an expired actor after delayed captured-client creation', async () => {
 let finish!: (value:OfflineActorClient)=>void; const bound=client(payload=>({data:{id,...payload},error:null}));
 mockBound.mockImplementationOnce(()=>new Promise(done=>{finish=done;}));
 const pending=upsertBooster({...base,contact_phone:'18085551234'},undefined,actor); const settlement=pending.catch(error=>error);
 current=false; finish(bound.transport); expect(await settlement).toMatchObject({message:expect.stringMatching(/account/i)});
 expect(bound.insert).not.toHaveBeenCalled();
});
