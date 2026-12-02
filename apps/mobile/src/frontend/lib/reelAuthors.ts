/** UX-41: minimized uploader labels from an existing viewer-scoped RPC, never legacy credit or raw profiles. */
import { assertCurrent, createOfflineActorClient, type OfflineActor, type OfflineActorClient } from '@/lib/offlineActor';
import { callRpc } from '@/lib/rpc';

export type ReelUploader = { profileId:string; label:string; username:string|null; viewerUserId:string; isCurrent:()=>boolean };
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Serial <=50-ID chunks, <=200 unique IDs. Unknown/denied/ambiguous identities remain unavailable. */
/** `readCurrent` is the caller's list request/surface; a superseded read stops before any further identity RPC. */
export async function attachReelAuthors<T extends {uploaded_by?:string|null}>(rows:T[],context?:{actor:OfflineActor;client:OfflineActorClient},readCurrent?:()=>boolean):Promise<Array<T&{uploader:ReelUploader|null}>>{
  const none=()=>rows.map(row=>({...row,uploader:null}));
  if(!context||!readCurrent||!readCurrent())return none();
  const {actor}=context;assertCurrent(actor);
  const ids=[...new Set(rows.map(row=>row.uploaded_by).filter((id):id is string=>typeof id==='string'&&UUID.test(id)))].slice(0,200);
  if(!ids.length)return none();
  // The identity transport's final dispatch fence includes the caller's read; stored labels stay account-scoped.
  const fenced:OfflineActor={userId:actor.userId,isCurrent:()=>actor.isCurrent()&&readCurrent()};
  let client:OfflineActorClient;
  // Optional attribution never breaks already-playable rows; only true account invalidation propagates.
  try{client=await createOfflineActorClient(fenced);}catch{assertCurrent(actor);return none();}
  const authors=new Map<string,ReelUploader>();
  for(let start=0;start<ids.length;start+=50){
    assertCurrent(actor);if(!readCurrent())return none();const batch=ids.slice(start,start+50),requested=new Set(batch);
    try{
      const raw=await callRpc<unknown>('get_public_profiles',{profile_ids:batch,player_ids:null,handle:null},client);assertCurrent(actor);if(!readCurrent())return none();
      if(!Array.isArray(raw)||raw.length>50)continue;
      const counts=new Map<string,number>();for(const value of raw){if(value&&typeof value==='object'&&typeof value.id==='string')counts.set(value.id,(counts.get(value.id)??0)+1);}
      for(const value of raw){
        if(!value||typeof value!=='object'||typeof value.id!=='string'||!requested.has(value.id)||counts.get(value.id)!==1)continue;
        const relation=value.viewer_relation;
        if(relation!=='self'&&relation!=='friend'&&relation!=='stranger')continue;
        if(relation==='stranger'&&value.account_private!==false)continue;
        const username=typeof value.username==='string'?value.username.trim():'';
        const name=typeof value.full_name==='string'?value.full_name.trim().split(/\s+/)[0]:'';
        const label=username||name;
        if(!label||Array.from(label).length>80)continue;
        authors.set(value.id,{profileId:value.id,label,username:username||null,viewerUserId:actor.userId,isCurrent:()=>actor.isCurrent()});
      }
    }catch{assertCurrent(actor);if(!readCurrent())return none();/* Expected identity-read failure never falls back to broader or old credit data. */}
  }
  assertCurrent(actor);if(!readCurrent())return none();
  return rows.map(row=>({...row,uploader:row.uploaded_by?authors.get(row.uploaded_by)??null:null}));
}
