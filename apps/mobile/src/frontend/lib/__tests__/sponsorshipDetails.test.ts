/** The action recheck is one exact active read with the original actor token, including legacy nullable rows. */
import { fetchSponsorshipForAction, fetchActiveSponsorships } from '../sponsorships';
import { createOfflineActorClient } from '../offlineActor';
const mockSelect=jest.fn(),mockEq=jest.fn(),mockSingle=jest.fn(),mockOrder=jest.fn(),mockLimit=jest.fn();
const mockClient={from:jest.fn(()=>({select:mockSelect}))};
jest.mock('@/lib/offlineActor',()=>({createOfflineActorClient:jest.fn(async()=>mockClient),assertCurrent:(actor:any)=>{if(!actor.isCurrent())throw new Error('expired');},isOfflineActorChanged:()=>false}));
jest.mock('@/lib/supabase',()=>({isSupabaseConfigured:true,supabase:{}}));
let current=true;
const actor={userId:'origin',isCurrent:()=>current};
const id='30000000-0000-4000-8000-000000000001';
const row={id,business_name:'Fixture',tier:'silver',status:'active',website_url:'https://example.com/',school_team:'School A'};
beforeEach(()=>{jest.clearAllMocks();current=true;const chain={eq:mockEq,maybeSingle:mockSingle,order:mockOrder,limit:mockLimit};mockSelect.mockReturnValue(chain);mockEq.mockReturnValue(chain);mockOrder.mockReturnValue(chain);mockSingle.mockResolvedValue({data:row,error:null});mockLimit.mockResolvedValue({data:[row],error:null});});
it('checks the exact active row and retains validated optional details',async()=>{const result=await fetchSponsorshipForAction(id,actor);expect(createOfflineActorClient).toHaveBeenCalledWith(actor);expect(mockSelect).toHaveBeenCalledWith('*');expect(mockEq.mock.calls).toEqual([['id',id],['status','active']]);expect(result).toEqual(expect.objectContaining({website_url:row.website_url,public_profile_id:null}));});
it('does not dispatch invalid listing IDs',async()=>{expect(await fetchSponsorshipForAction('demo-fixture',actor)).toBeNull();expect(createOfflineActorClient).not.toHaveBeenCalled();});
it('does not expose a delayed result after actor expiry',async()=>{let finish!:(value:any)=>void;mockSingle.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));const read=fetchSponsorshipForAction(id,actor);await Promise.resolve();current=false;finish({data:row,error:null});await expect(read).rejects.toThrow('expired');});
it('treats missing or denied listings as unavailable without a broad fallback',async()=>{mockSingle.mockResolvedValue({data:null,error:null});expect(await fetchSponsorshipForAction(id,actor)).toBeNull();mockSingle.mockResolvedValue({data:null,error:{code:'42501'}});await expect(fetchSponsorshipForAction(id,actor)).rejects.toThrow('unavailable');expect(mockClient.from).toHaveBeenCalledTimes(2);});
it('keeps old listings readable and invalid optional links fail closed',async()=>{mockLimit.mockResolvedValue({data:[{...row,website_url:'http://localhost',contact_email:'evil\n@example.com'}],error:null});const result=await fetchActiveSponsorships(actor);expect(result?.[0]).toEqual(expect.objectContaining({business_name:'Fixture',website_url:null,contact_email:null}));});
