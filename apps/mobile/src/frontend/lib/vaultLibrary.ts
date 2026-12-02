/** Vault library metadata validates exact server scope; it cannot issue paid access, URLs or legacy playback authority. */
import { callRpc } from '@/lib/rpc';
import { assertCurrent, createOfflineActorClient, type OfflineActor } from '@/lib/offlineActor';

export type VaultAudience = 'private' | 'preview' | 'subscribers';
export type VaultItem = { id: string; reelId: string | null; title: string | null; audience: VaultAudience; position: number; revision: number };
export type VaultCollection = { id: string; title: string; description: string; audience: VaultAudience; published: boolean; pinned: boolean; position: number; revision: number; items: VaultItem[] };
export type VaultLibrary = { id: string; intro: string | null; revision: number; paused: boolean; published: boolean };
export type VaultLibrarySnapshot = { ownerProfileId: string; available: boolean; mode: 'unavailable' | 'manage' | 'view'; library: VaultLibrary | null; creatorActive: boolean; viewerActive: boolean; operatingAllowed: boolean; collections: VaultCollection[] };
export type VaultAdminRow = { ownerProfileId: string; id: string; revision: number; paused: boolean; published: boolean; collectionsCount: number; itemsCount: number; creatorActive: boolean; pausedAt: string | null; pauseReason: string | null };
export type VaultAdminPage = { enabled: boolean; billingConfigured: false; mediaReady: false; libraries: VaultAdminRow[]; nextOwnerProfileId: string | null };
export type VaultCollectionDraft = { id?: string; title: string; description: string; audience: VaultAudience; published: boolean; pinned: boolean; position: number };
export type VaultItemDraft = { collectionId: string; reelId: string; audience: VaultAudience; position: number };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = () => new Error('Could not confirm the Vault library. Reload before making changes.');
const uuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw fail();
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== keys.length || keys.some(key => !Object.hasOwn(row, key))) throw fail();
  return row;
}
function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || Array.from(value).length > max) throw fail();
  return value;
}
function nullableText(value: unknown, max: number): string | null { return value === null ? null : text(value, max); }
function integer(value: unknown, max = Number.MAX_SAFE_INTEGER): number { if (!Number.isSafeInteger(value) || Number(value) < 0 || Number(value) > max) throw fail(); return Number(value); }
function boolean(value: unknown): boolean { if (typeof value !== 'boolean') throw fail(); return value; }
function audience(value: unknown): VaultAudience { if (value !== 'private' && value !== 'preview' && value !== 'subscribers') throw fail(); return value; }
function identity(value: unknown): string { if (!uuid(value)) throw fail(); return value; }

/** No omitted fields or extra URL/credential data may enter the participant state. */
export function parseVaultLibrary(raw: unknown, ownerProfileId: string, manage: boolean): VaultLibrarySnapshot {
  const row = object(raw, ['owner_profile_id','available','mode','library','collections','creator_active','viewer_active','operating_allowed']);
  if (!uuid(ownerProfileId) || row.owner_profile_id !== ownerProfileId || (row.mode !== 'unavailable' && row.mode !== 'manage' && row.mode !== 'view')) throw fail();
  const available = boolean(row.available), creatorActive = boolean(row.creator_active), viewerActive = boolean(row.viewer_active);
  const mode = row.mode as VaultLibrarySnapshot['mode'];
  const operatingAllowed=boolean(row.operating_allowed);
  if(operatingAllowed && (mode!=='manage' || !creatorActive))throw fail();
  if ((mode === 'manage' && !manage) || (mode === 'view' && manage) || available !== (mode !== 'unavailable')) throw fail();
  let library: VaultLibrary | null = null;
  if (row.library !== null) {
    const source = object(row.library, ['id','intro','revision','paused','published']);
    library = { id:identity(source.id), intro:nullableText(source.intro,1000), revision:integer(source.revision), paused:boolean(source.paused), published:boolean(source.published) };
    if (mode === 'view' && (library.intro !== null || library.paused || !library.published || library.revision !== 0)) throw fail();
  }
  if (!Array.isArray(row.collections) || row.collections.length > 20) throw fail();
  const collections: VaultCollection[] = row.collections.map((value, visiblePosition) => {
    const source = object(value, ['id','title','description','audience','published','pinned','position','revision','items']);
    const kind = audience(source.audience), published = boolean(source.published), revision = integer(source.revision);
    if (!library || revision !== library.revision || !Array.isArray(source.items) || source.items.length > 50) throw fail();
    if (mode === 'view' && (!published || kind === 'private' || (kind === 'subscribers' && !viewerActive))) throw fail();
    if (mode === 'view' && kind === 'subscribers' && source.items.length > 0) throw fail();
    if (mode === 'view' && (source.position !== visiblePosition || source.pinned !== false)) throw fail();
    const items: VaultItem[] = source.items.map((value, visibleItemPosition) => {
      const item = object(value,['id','reel_id','title','audience','position','revision']);
      const itemAudience = audience(item.audience), itemRevision = integer(item.revision);
      if (itemRevision !== revision || (mode === 'view' && itemAudience !== 'preview')) throw fail();
      if (mode === 'view' && item.position !== visibleItemPosition) throw fail();
      return { id:identity(item.id), reelId:item.reel_id === null && mode === 'manage' ? null : identity(item.reel_id), title:nullableText(item.title,120), audience:itemAudience, position:integer(item.position,49), revision:itemRevision };
    });
    if (new Set(items.map(item=>item.id)).size !== items.length || new Set(items.filter(item=>item.reelId !== null).map(item=>item.reelId)).size !== items.filter(item=>item.reelId !== null).length) throw fail();
    return { id:identity(source.id), title:text(source.title,120), description:text(source.description,1000), audience:kind, published, pinned:boolean(source.pinned), position:integer(source.position,19), revision, items };
  });
  if (new Set(collections.map(collection=>collection.id)).size !== collections.length || collections.filter(collection=>collection.pinned).length > 1) throw fail();
  if ((!available && (library !== null || collections.length > 0 || creatorActive || viewerActive)) || (!library && collections.length > 0) || (mode === 'view' && !library)) throw fail();
  if(operatingAllowed && library?.paused)throw fail();
  return { ownerProfileId, available, mode, library, creatorActive, viewerActive, operatingAllowed, collections };
}

/** Originating credentials are captured once; every request and result stays within its account lifetime. */
async function request(actor: OfflineActor, fn: string, args: Record<string, unknown>): Promise<unknown> {
  assertCurrent(actor);
  const client = await createOfflineActorClient(actor);
  assertCurrent(actor);
  const raw = await callRpc(fn,args,client);
  assertCurrent(actor);
  return raw;
}
export async function fetchVaultLibrary(ownerProfileId: string, manage: boolean, actor: OfflineActor): Promise<VaultLibrarySnapshot> {
  if (!uuid(ownerProfileId)) throw fail();
  return parseVaultLibrary(await request(actor,'get_vault_library',{p_owner_profile_id:ownerProfileId,p_manage:manage}),ownerProfileId,manage);
}
async function mutation(actor: OfflineActor, actorProfileId: string, ownerProfileId: string, fn: string, args: Record<string, unknown>, expectedRevision?: number): Promise<VaultLibrarySnapshot> {
  if (!uuid(actorProfileId) || actorProfileId !== ownerProfileId) throw fail();
  const result = parseVaultLibrary(await request(actor,fn,{p_expected_actor_profile_id:actorProfileId,p_owner_profile_id:ownerProfileId,...args}),ownerProfileId,true);
  if (result.mode !== 'manage' || !result.library || (expectedRevision !== undefined && result.library.revision !== expectedRevision + 1)) throw fail();
  return result;
}
export function createVaultLibrary(ownerProfileId: string, actor: OfflineActor): Promise<VaultLibrarySnapshot> {
  return mutation(actor,ownerProfileId,ownerProfileId,'create_vault_library',{});
}
export async function updateVaultLibrary(ownerProfileId: string, expectedRevision: number, intro: string, published: boolean, actor: OfflineActor): Promise<VaultLibrarySnapshot> {
  integer(expectedRevision); text(intro,1000); boolean(published);
  const result=await mutation(actor,ownerProfileId,ownerProfileId,'update_vault_library',{p_expected_revision:expectedRevision,p_intro:intro,p_published:published},expectedRevision);
  if(result.library?.intro!==intro.replace(/^ +| +$/g,'') || result.library.published!==published)throw fail();
  return result;
}
export async function saveVaultCollection(ownerProfileId: string, expectedRevision: number, draft: VaultCollectionDraft, actor: OfflineActor): Promise<VaultLibrarySnapshot> {
  integer(expectedRevision); text(draft.title,120); text(draft.description,1000); audience(draft.audience); boolean(draft.published); boolean(draft.pinned); integer(draft.position,19);
  if (!draft.title.replace(/^ +| +$/g,'') || (draft.id !== undefined && !uuid(draft.id))) throw fail();
  const result=await mutation(actor,ownerProfileId,ownerProfileId,'upsert_vault_collection',{p_expected_revision:expectedRevision,p_collection_id:draft.id??null,p_title:draft.title,p_description:draft.description,p_audience:draft.audience,p_published:draft.published,p_pinned:draft.pinned,p_position:draft.position},expectedRevision);
  const saved=result.collections.find(row=>draft.id?row.id===draft.id:row.position===draft.position);
  if(!saved || saved.title!==draft.title.replace(/^ +| +$/g,'') || saved.description!==draft.description.replace(/^ +| +$/g,'') || saved.audience!==draft.audience || saved.published!==draft.published || saved.pinned!==draft.pinned || saved.position!==draft.position)throw fail();
  return result;
}
export async function attachVaultItem(ownerProfileId: string, expectedRevision: number, draft: VaultItemDraft, actor: OfflineActor): Promise<VaultLibrarySnapshot> {
  integer(expectedRevision); identity(draft.collectionId); identity(draft.reelId); audience(draft.audience); integer(draft.position,49);
  const result=await mutation(actor,ownerProfileId,ownerProfileId,'attach_vault_item',{p_expected_revision:expectedRevision,p_collection_id:draft.collectionId,p_reel_id:draft.reelId,p_audience:draft.audience,p_position:draft.position},expectedRevision);
  const saved=result.collections.find(row=>row.id===draft.collectionId)?.items.find(row=>row.reelId===draft.reelId);
  if(!saved || saved.audience!==draft.audience || saved.position!==draft.position)throw fail();
  return result;
}
export async function removeVaultMetadata(ownerProfileId: string, expectedRevision: number, kind: 'item'|'collection'|'library', targetId: string, actor: OfflineActor): Promise<VaultLibrarySnapshot> {
  integer(expectedRevision); identity(targetId);
  if (!['item','collection','library'].includes(kind)) throw fail();
  const result=await mutation(actor,ownerProfileId,ownerProfileId,'remove_vault_metadata',{p_expected_revision:expectedRevision,p_kind:kind,p_target_id:targetId},expectedRevision);
  if((kind==='library' && (result.library?.id!==targetId || result.library.published)) || (kind==='collection' && result.collections.some(row=>row.id===targetId)) || (kind==='item' && result.collections.some(row=>row.items.some(item=>item.id===targetId))))throw fail();
  return result;
}

/** Admin review is bounded metadata only; there is no membership grant or media access function here. */
export function parseVaultAdmin(raw: unknown): VaultAdminPage {
  const page = object(raw,['enabled','billing_configured','media_ready','libraries','next_owner_profile_id']);
  if (page.billing_configured !== false || page.media_ready !== false || !Array.isArray(page.libraries) || page.libraries.length > 30) throw fail();
  const libraries = page.libraries.map(value => {
    const row = object(value,['owner_profile_id','id','revision','paused','published','collections_count','items_count','creator_active','paused_at','pause_reason']);
    return {ownerProfileId:identity(row.owner_profile_id),id:identity(row.id),revision:integer(row.revision),paused:boolean(row.paused),published:boolean(row.published),collectionsCount:integer(row.collections_count,20),itemsCount:integer(row.items_count,1000),creatorActive:boolean(row.creator_active),pausedAt:nullableText(row.paused_at,100),pauseReason:nullableText(row.pause_reason,160)};
  });
  if (new Set(libraries.map(row=>row.id)).size !== libraries.length) throw fail();
  return {enabled:boolean(page.enabled),billingConfigured:false,mediaReady:false,libraries,nextOwnerProfileId:page.next_owner_profile_id===null?null:identity(page.next_owner_profile_id)};
}
export async function fetchAdminVaultLibraries(actorProfileId: string, actor: OfflineActor, after?: string | null): Promise<VaultAdminPage> {
  identity(actorProfileId); if(after)identity(after);
  return parseVaultAdmin(await request(actor,'admin_list_vault_libraries',{p_expected_actor_profile_id:actorProfileId,p_limit:30,p_after_owner_profile_id:after??null}));
}
export async function pauseAdminVaultLibrary(actorProfileId: string, row: VaultAdminRow, reason: string, actor: OfflineActor): Promise<VaultAdminRow> {
  identity(actorProfileId);identity(row.ownerProfileId);integer(row.revision);text(reason,160);if(reason.trim().length<5)throw fail();
  const raw = object(await request(actor,'admin_pause_vault_library',{p_expected_actor_profile_id:actorProfileId,p_owner_profile_id:row.ownerProfileId,p_expected_revision:row.revision,p_reason:reason}),['owner_profile_id','id','revision','paused']);
  if(raw.owner_profile_id!==row.ownerProfileId || raw.id!==row.id || raw.paused!==true || raw.revision!==row.revision+1)throw fail();
  return {...row,paused:true,revision:Number(raw.revision)};
}
