/** Real Supabase SDK/header regressions: originating media token and actor survive storage/row fallbacks without borrowing B. */
import {createMediaUploadService,insertReelRow} from '../MediaUploadService';
import {createPhotoStory} from '@/lib/photoStories';
import {cleanupFailedPhotoStory,queuedPhotoStoryCleanups} from '@/lib/photoStoryCleanup';
const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222';
const mockSession=jest.fn();
let mockCurrent=true;
jest.mock('@/lib/supabase',()=>({isSupabaseConfigured:true,supabase:{auth:{getSession:()=>mockSession()},rpc:(fn:string,args:Record<string,unknown>)=>{const {createClient}=jest.requireActual('@supabase/supabase-js');return createClient('https://media-test.invalid','public-test-key',{accessToken:async()=> 'test-account-b-token',auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}).rpc(fn,args);},storage:{from:()=>{throw new Error('Mutable global Storage used');}},from:()=>{throw new Error('Mutable global rows used');}}}));
jest.mock('@/services/OfflineQueue',()=>({offlineQueue:{captureActor:(expected?:string)=>expected&&expected!=='11111111-1111-4111-8111-111111111111'?null:{userId:'11111111-1111-4111-8111-111111111111',isCurrent:()=>mockCurrent}}}));
jest.mock('expo-file-system', () => ({
 FileMode: {ReadOnly:'r'}, File: jest.fn().mockImplementation(() => {
  let offset=0;
  return {open:()=>({size:mockNativeJpeg.byteLength,get offset(){return offset;},close:jest.fn(),readBytes:async(length:number)=>{
   const bytes=mockNativeJpeg.slice(offset,offset+length);offset+=bytes.byteLength;return bytes;
  }})};
 }),
}));
const originalFetch=global.fetch,originalUrl=process.env.EXPO_PUBLIC_SUPABASE_URL,originalKey=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const session=(id=A,token='test-account-a-token')=>({data:{session:{user:{id,is_anonymous:false},access_token:token}},error:null});
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const mockNativeJpeg=new Uint8Array([255,216,255,192,0,17,8,0,1,0,1,3,1,34,0,2,17,1,3,17,1,255,218,0,12,3,1,0,2,17,3,17,0,63,0,1,255,217]);
let calls:{url:string;headers:Headers;body:unknown}[];
let handler:(url:string,options?:RequestInit)=>Promise<Response>;
beforeEach(()=>{mockCurrent=true;calls=[];mockSession.mockReset().mockResolvedValue(session());
 process.env.EXPO_PUBLIC_SUPABASE_URL='https://media-test.invalid';process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY='public-test-key';
 handler=async()=>json({});global.fetch=jest.fn(async(input:RequestInfo|URL,options?:RequestInit)=>{
  const url=String(input);if(url.startsWith('file:'))return {arrayBuffer:async()=>mockNativeJpeg.buffer} as Response;
  calls.push({url,headers:new Headers(options?.headers),body:options?.body});return handler(url,options);
 }) as typeof fetch;
});
afterEach(()=>{global.fetch=originalFetch;if(originalUrl===undefined)delete process.env.EXPO_PUBLIC_SUPABASE_URL;else process.env.EXPO_PUBLIC_SUPABASE_URL=originalUrl;if(originalKey===undefined)delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY=originalKey;});
const assertA=()=>{expect(calls.length).toBeGreaterThan(0);for(const call of calls){expect(call.headers.get('Authorization')).toBe('Bearer test-account-a-token');expect(call.headers.get('apikey')).toBe('public-test-key');}};
it('uses the real SDK A token for avatar storage and profile update even if the ambient getter later exposes B',async()=>{
 handler=async(url,options)=>{if(url.includes('/storage/')){mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json({});}return json({user_id:A,...JSON.parse(String(options?.body))});};
 await createMediaUploadService().uploadAvatar('file:///avatar.png',undefined,{userId:A,isCurrent:()=>mockCurrent});assertA();
 expect(calls).toHaveLength(2);expect(calls[1].url).toContain(`/rest/v1/profiles?user_id=eq.${A}`);expect(mockSession).toHaveBeenCalledTimes(2);
});
it('uses one A client across public video bucket fallback and reel write',async()=>{
 handler=async(url,options)=>{if(url.includes('/storage/v1/object/reels/')){mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json({message:'Bucket not found'},404);}
 if(url.includes('/rest/v1/reels'))return json({id:A,...JSON.parse(String(options?.body))});return json({});};
 await createMediaUploadService().uploadHighlight({uri:'file:///video.mp4',title:'A clip',durationMs:1000,compressed:true,expectedUserId:A});assertA();
 expect(calls).toHaveLength(3);expect(calls[1].url).toContain('/game_highlights/reels/');expect(mockSession).toHaveBeenCalledTimes(2);
});
it('retains A credentials through the existing legacy-column reel fallback',async()=>{
 handler=async(_url,options)=>{if(calls.length===1){mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json({message:'column category missing'},400);}
 return json({id:A,...JSON.parse(String(options?.body))});};
 await insertReelRow({video_url:'https://media.invalid/video',title:'A clip',player_id:null,game_id:null,is_exclusive:false,is_vault_only:false,category:'game_play'},{expectedUserId:A});
 assertA();expect(calls).toHaveLength(2);expect(JSON.parse(String(calls[1].body))).not.toHaveProperty('category');
});
it('refuses an account switch before a legacy-column retry can dispatch',async()=>{
 handler=async()=>{mockCurrent=false;mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json({message:'column category missing'},400);};
 await expect(insertReelRow({video_url:'https://media.invalid/video',title:'A clip',player_id:null,game_id:null,is_exclusive:false,is_vault_only:false,category:'game_play'},{expectedUserId:A})).rejects.toThrow(/account changed/i);
 assertA();expect(calls).toHaveLength(1);
});
it('keeps the story photo on the originating A token and legacy path',async()=>{
 await createMediaUploadService().uploadStoryPhoto('file:///story.jpg',B,2,A);assertA();expect(calls).toHaveLength(1);expect(calls[0].url).toContain(`/reels/${A}/stories/${B}/2-`);
});
it('does not dispatch avatar HTTP after the actor changes during the local byte read',async()=>{
 let release!:(value:ArrayBuffer)=>void;const read=new Promise<ArrayBuffer>(done=>{release=done;});
 global.fetch=jest.fn(async()=>({arrayBuffer:()=>{mockCurrent=false;mockSession.mockResolvedValue(session(B,'test-account-b-token'));release(mockNativeJpeg.buffer);return read;}})) as unknown as typeof fetch;
 await expect(createMediaUploadService().uploadAvatar('file:///avatar.jpg',undefined,{userId:A,isCurrent:()=>mockCurrent})).rejects.toThrow(/account changed/i);expect(calls).toHaveLength(0);
});


it.each(['empty','foreign','mismatch'] as const)('refuses %s avatar profile readback without reporting a save',async kind=>{
 const progress=jest.fn();handler=async(url,options)=>url.includes('/storage/')?json({}):json(kind==='empty'?null:{user_id:kind==='foreign'?B:A,avatar_url:kind==='mismatch'?'https://wrong.invalid/photo':JSON.parse(String(options?.body)).avatar_url});
 await expect(createMediaUploadService().uploadAvatar('file:///avatar.jpg',progress,{userId:A,isCurrent:()=>mockCurrent})).rejects.toThrow(/confirm.*photo/i);
 assertA();expect(progress).not.toHaveBeenCalledWith(1);
});


const storyInput=()=>({photos:[{uri:'file:///story.jpg'}],title:'A story',playerId:B,category:'game_play' as const,rightsVersion:'test-rights',expectedUserId:A});
it('shares the initiating A client across story insert, photo upload and final publication',async()=>{
 handler=async(url,options)=>{if(url.includes('/rest/v1/reels')){mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json({id:B,...JSON.parse(String(options?.body)),photo_count:0});}
 if(url.includes('/rpc/set_reel_photos'))return json(1);return json({});};
 const row=await createPhotoStory(storyInput());expect(row.photo_count).toBe(1);assertA();expect(calls).toHaveLength(3);expect(mockSession).toHaveBeenCalledTimes(2);
});
it('keeps lost-publish committed row and cover readback on the same A client',async()=>{
 handler=async(url,options)=>{if(url.includes('/rpc/set_reel_photos')){mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json({code:'55000',message:'already published'},400);}
 if(url.includes('/rest/v1/reel_photos'))return json({image_path:`${A}/stories/${B}/0-1700000000000.jpg`});
 if(url.includes('/rest/v1/reels')&&!options?.body)return json({id:B,media_type:'photo_story',photo_count:1,is_removed:false});
 if(url.includes('/rest/v1/reels'))return json({id:B,...JSON.parse(String(options?.body)),photo_count:0});return json({});};
 await expect(createPhotoStory(storyInput())).rejects.toMatchObject({name:'PhotoStoryAlreadyPublishedError',reel:expect.objectContaining({id:B,photo_count:1})});assertA();expect(calls).toHaveLength(5);expect(mockSession).toHaveBeenCalledTimes(2);
});
it('refuses departed actor before a lost-publish response can trigger readback',async()=>{
 handler=async(url,options)=>{if(url.includes('/rpc/set_reel_photos')){mockCurrent=false;mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json({code:'55000',message:'already published'},400);}
 if(url.includes('/rest/v1/reels'))return json({id:B,...JSON.parse(String(options?.body)),photo_count:0});return json({});};
 await expect(createPhotoStory(storyInput())).rejects.toThrow(/account changed/i);assertA();expect(calls).toHaveLength(3);
});
it('keeps cleanup claim, listing, removal and finalization on A despite an ambient B getter',async()=>{
 handler=async url=>{if(url.includes('/rpc/begin_')){mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json({status:'pending',prefix:`${A}/stories/${B}/`});}
 if(url.includes('/storage/v1/object/list'))return json([{id:A,name:'0-1700000000000.jpg'}]);if(url.includes('/rpc/finish_'))return json({status:'discarded'});return json({});};
 await expect(cleanupFailedPhotoStory(B,A)).resolves.toBe('discarded');assertA();expect(calls).toHaveLength(4);expect(mockSession).toHaveBeenCalledTimes(2);
});
it('leaves cleanup intent pending and never removes/finalizes after actor departure during list',async()=>{
 handler=async url=>{if(url.includes('/rpc/begin_'))return json({status:'pending',prefix:`${A}/stories/${B}/`});
 mockCurrent=false;mockSession.mockResolvedValue(session(B,'test-account-b-token'));return json([{id:A,name:'0-1700000000000.jpg'}]);};
 await expect(cleanupFailedPhotoStory(B,A)).rejects.toThrow(/account changed/i);assertA();expect(calls).toHaveLength(2);await expect(queuedPhotoStoryCleanups(A)).resolves.toContain(B);
});
it('captures the story actor before an unresolved initiating session read and never adopts B',async()=>{
 let release!:(value:ReturnType<typeof session>)=>void;mockSession.mockReturnValueOnce(new Promise(done=>{release=done;}));
 const work=createPhotoStory(storyInput());expect(mockSession).toHaveBeenCalledTimes(1);mockCurrent=false;release(session(B,'test-account-b-token'));
 await expect(work).rejects.toThrow(/account changed/i);expect(calls).toHaveLength(0);
});
