/** Vault collections use exact current server metadata and actor-bound writes; no billing, URL or legacy playback authority. */
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '@/context/AuthContext';
import { offlineQueue } from '@/services/OfflineQueue';
import { type OfflineActor } from '@/lib/offlineActor';
import { KitBadge, KitButton } from '@/components/UI/Kit';
import { SheetRise } from '@/components/UI/SheetRise';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { useSheetFrame } from '@/hooks/useSheetFrame';
import { colors, radii } from '@/constants/theme';
import { FOCAL } from '@/theme/motion';
import { TYPE, figtree } from '@/theme/fonts';
import {
  fetchVaultLibrary, createVaultLibrary, updateVaultLibrary, saveVaultCollection, attachVaultItem, removeVaultMetadata,
  type VaultAudience, type VaultCollection, type VaultCollectionDraft, type VaultLibrarySnapshot,
} from '@/lib/vaultLibrary';

export type VaultOwnedClip = { id: string; title: string; uploadedBy?: string | null };
type Props = { ownerProfileId?: string; name: string; clips?: VaultOwnedClip[] };
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LABEL:Record<VaultAudience,string>={private:'Only me',preview:'Public preview',subscribers:'Subscribers'};
const HELP:Record<VaultAudience,string>={private:'Keep this collection private. A subscription does not reveal it.',preview:'Preview metadata uses only already-public, eligible clips. It does not open locked media.',subscribers:'Only this Vault’s subscribers can see published collection details. Protected playback is not configured yet.'};

function VaultChoice({label,selected,disabled=false,onPress}:{label:string;selected:boolean;disabled?:boolean;onPress:()=>void}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected,disabled}} disabled={disabled} haptic="selection" onPress={onPress} style={[styles.choice,selected&&styles.choiceSelected,disabled&&{opacity:0.55}]}><Text style={[styles.body,selected&&{color:colors.primary}]}>{label}</Text></Pressable>;
}

/** Ownership selects a metadata management mode, never a subscription or media entitlement. */
export function VaultLibraryPanel({ownerProfileId,name,clips=[]}:Props){
  const {user,profile,isGuest,isSessionCurrent}=useAuth();
  const admitted=Boolean(user && !isGuest && !user.is_anonymous && profile?.user_id===user.id && isSessionCurrent?.());
  const own=Boolean(admitted && ownerProfileId && profile?.id===ownerProfileId);
  const scope=useRef({owner:ownerProfileId,user:user?.id,profile:profile?.id,guard:isSessionCurrent,admitted,generation:0});
  if(scope.current.owner!==ownerProfileId || scope.current.user!==user?.id || scope.current.profile!==profile?.id || scope.current.guard!==isSessionCurrent || scope.current.admitted!==admitted)
    scope.current={owner:ownerProfileId,user:user?.id,profile:profile?.id,guard:isSessionCurrent,admitted,generation:scope.current.generation+1};
  const captured=scope.current;
  return <VaultSession key={captured.generation} ownerProfileId={ownerProfileId} name={name} clips={clips} own={own} admitted={admitted} surfaceCurrent={()=>scope.current===captured&&captured.admitted&&Boolean(captured.guard?.())}/>;
}
function VaultSession({ownerProfileId,name,clips,own,admitted,surfaceCurrent}:Props&{own:boolean;admitted:boolean;surfaceCurrent:()=>boolean}){
  const [selfView,setSelfView]=useState(false);
  const modeToken=useRef<object>({});
  const capturedMode=modeToken.current;
  const switchMode=(value:boolean)=>{if(!surfaceCurrent()||modeToken.current!==capturedMode||value===selfView)return;modeToken.current={};setSelfView(value);};
  const manage=own&&!selfView;
  return <View style={styles.panel}>
    <View style={styles.heading}><View style={styles.icon}><Ionicons name="albums-outline" size={22} color={colors.primary} accessible={false}/></View>
      <View style={styles.grow}><Text accessibilityRole="header" style={styles.title}>{own?'My Vault library':`${name}’s Vault library`}</Text><Text style={styles.body}>Your collection, your audience. Creator tools and viewing access are separate.</Text></View></View>
    <View style={styles.notice}><Text style={styles.body}>New subscription billing and protected playback are not configured. Existing one-time Exclusive purchases are separate and unchanged.</Text></View>
    {own?<View style={styles.choices}><VaultChoice label="Manage my library" selected={!selfView} onPress={()=>switchMode(false)}/><VaultChoice label="Your viewer access" selected={selfView} onPress={()=>switchMode(true)}/></View>:null}
    {ownerProfileId && UUID.test(ownerProfileId) && admitted
      ? <LibraryContent key={manage?'manage':'view'} ownerProfileId={ownerProfileId} name={name} clips={clips??[]} manage={manage} surfaceCurrent={()=>surfaceCurrent()&&modeToken.current===capturedMode}/>
      : <Text style={styles.body}>{admitted?'A shared Vault library is not available for this profile.':'Sign in with your current account to view Vault library information.'}</Text>}
  </View>;
}
type Editor={snapshot:VaultLibrarySnapshot;kind:'library'|'collection'|'attach'|'remove';collection?:VaultCollection;targetId?:string;removeKind?:'item'|'collection'|'library'};
function LibraryContent({ownerProfileId,name,clips,manage,surfaceCurrent}:{ownerProfileId:string;name:string;clips:VaultOwnedClip[];manage:boolean;surfaceCurrent:()=>boolean}){
  const {user,profile,isSessionCurrent}=useAuth();
  const alive=useRef(true),request=useRef(0),lock=useRef(false),confirmed=useRef<VaultLibrarySnapshot|null>(null),operation=useRef<object|null>(null);
  const [snapshot,setSnapshot]=useState<VaultLibrarySnapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState<string|null>(null),[editor,setEditor]=useState<Editor|null>(null);
  const editorRef=useRef(editor);editorRef.current=editor;
  const identity=useRef({userId:user?.id,profileId:profile?.id,guard:isSessionCurrent,ownerProfileId,manage});
  const captured=identity.current;
  const sameIdentity=captured.userId===user?.id&&captured.profileId===profile?.id&&captured.guard===isSessionCurrent&&captured.ownerProfileId===ownerProfileId&&captured.manage===manage;
  const current=()=>alive.current&&surfaceCurrent()&&sameIdentity&&Boolean(captured.userId && captured.profileId && captured.guard?.())&&(!manage||captured.profileId===ownerProfileId);
  const actor=(fence:()=>boolean):OfflineActor=>{if(!current()||!captured.userId)throw new Error('Reopen the Vault for the current account.');const value=offlineQueue.captureActor(captured.userId);if(!value)throw new Error('Reopen the Vault for the current account.');return {userId:value.userId,isCurrent:()=>value.isCurrent()&&current()&&fence()};};
  const owned=clips.filter(clip=>clip.uploadedBy===ownerProfileId&&UUID.test(clip.id));
  const ownedRef=useRef(owned);ownedRef.current=owned;
  const load=async()=>{
    if(!current()||lock.current)return;
    const seq=++request.current;confirmed.current=null;editorRef.current=null;setEditor(null);setLoading(true);setError(null);setSnapshot(null);setNotice(null);
    try{const found=await fetchVaultLibrary(ownerProfileId,manage,actor(()=>request.current===seq));if(current()&&request.current===seq){confirmed.current=found;setSnapshot(found);}}
    catch{if(current()&&request.current===seq)setError('The Vault library could not load. It may not be available on this version yet. Reload before editing.');}
    finally{if(current()&&request.current===seq)setLoading(false);}
  };
  useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;request.current++;confirmed.current=null;operation.current=null;editorRef.current=null;};},[]);
  const run=async(expected:VaultLibrarySnapshot,work:(actor:OfflineActor)=>Promise<VaultLibrarySnapshot>,recover=false)=>{
    if(!current()||lock.current||confirmed.current!==expected||expected.mode!=='manage'||(!recover&&!expected.operatingAllowed))return;
    lock.current=true;const token={expected};operation.current=token;confirmed.current=null;request.current++;setBusy(true);setNotice(null);
    try{const saved=await work(actor(()=>operation.current===token));if(current()&&operation.current===token){confirmed.current=saved;setSnapshot(saved);setEditor(null);editorRef.current=null;setNotice('Vault library changes confirmed. Source footage is unchanged.');}}
    catch{if(current()&&operation.current===token){setSnapshot(null);setError('The change was not confirmed. Copy your draft before closing; reload discards this draft and reads the current library.');}}
    finally{lock.current=false;if(current()&&operation.current===token){operation.current=null;setBusy(false);}}
  };
  const open=(kind:Editor['kind'],collection?:VaultCollection,targetId?:string,removeKind?:Editor['removeKind'])=>{
    if(!current()||editorRef.current||lock.current||!snapshot||confirmed.current!==snapshot||snapshot.mode!=='manage'||(kind!=='remove'&&!snapshot.operatingAllowed))return;
    const next={snapshot,kind,collection,targetId,removeKind};editorRef.current=next;setEditor(next);
  };
  const closeEditor=(shown:Editor)=>{if(current()&&!lock.current&&editorRef.current===shown){editorRef.current=null;setEditor(null);}};
  const shown=current()?snapshot:null;
  return <View style={styles.stack}>
    <KitButton label="Reload Vault library" variant="secondary" disabled={busy} onPress={()=>void load()}/>
    {notice?<Text accessibilityLiveRegion="polite" style={styles.success}>{notice}</Text>:null}
    {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:loading?<Text accessibilityLiveRegion="polite" style={styles.body}>Loading Vault library…</Text>:shown? <>
      {!shown.available?<View style={styles.empty}><Text style={styles.section}>Library unavailable</Text><Text style={styles.body}>This Vault is not shared with you right now. Private content and subscription details are not substituted.</Text></View>:<>
      <View style={styles.planRow}><View style={styles.plan}><Text style={styles.section}>{manage?'Own Vault creator plan':'Creator tools'}</Text><Text style={styles.body}>{manage?(shown.operatingAllowed?'Creator tools are available for this library.':'Creator operation is unavailable. Ownership alone does not enable publishing.'):'A creator plan operates the owner’s library; it does not give you viewing access.'}</Text></View>
        <View style={styles.plan}><Text style={styles.section}>{manage?'Viewing other Vaults':`Access to ${name}’s Vault`}</Text><Text style={styles.body}>{manage?'Subscribe to each person separately. You do not need a creator plan to view someone else’s Vault.':shown.viewerActive?'Your membership is current for this Vault. Protected playback remains unavailable.':'Only approved public preview metadata is available. A creator plan does not unlock this Vault.'}</Text></View></View>
      {manage?<><View style={styles.choices}><KitBadge label={shown.library?.paused?'Library paused':shown.operatingAllowed?'Creator operation available':'Recovery only'} tone={shown.operatingAllowed?'jade':'neutral'}/><KitBadge label={shown.library?.published?'Library published':'Private library'} /></View>
        {shown.library?.intro?<Text style={styles.body}>{shown.library.intro}</Text>:null}
        {shown.operatingAllowed?<View style={styles.choices}>{!shown.library?<KitButton label="Create my Vault library" onPress={()=>void run(shown,a=>createVaultLibrary(ownerProfileId,a))}/>:<><KitButton label="Edit library introduction" variant="secondary" onPress={()=>open('library')}/><KitButton label="New collection" disabled={shown.collections.length>=20} onPress={()=>open('collection')}/></>}</View>:null}
        {shown.library?.published?<KitButton label="Unpublish my library" variant="secondary" disabled={busy} onPress={()=>open('remove',undefined,shown.library!.id,'library')}/>:null}</>:null}
      {shown.collections.length===0?<View style={styles.empty}><Ionicons name="folder-open-outline" size={28} color={colors.textMuted} accessible={false}/><Text style={styles.section}>{manage?'Start with a collection':'No collection metadata shared'}</Text><Text style={styles.body}>{manage?'Organize eligible clips by game, season or training. Audience and publication are explicit choices.':'There are no shared collection details in this view. That does not imply the owner has no private content.'}</Text></View>:shown.collections.map(collection=><View key={collection.id} style={[styles.collection,{borderLeftColor:collection.audience==='preview'?colors.primary:collection.audience==='subscribers'?FOCAL.goldInk:colors.textMuted}]}>
        <View style={styles.choices}><KitBadge label={LABEL[collection.audience]} tone={collection.audience==='preview'?'jade':'neutral'}/>{manage?<KitBadge label={collection.published?'Published':'Draft'}/>:null}{manage&&collection.pinned?<KitBadge label="Pinned in management" tone="gold"/>:null}</View>
        <Text accessibilityRole="header" style={styles.section}>{collection.title}</Text>{collection.description?<Text style={styles.body}>{collection.description}</Text>:null}
        <Text style={styles.body}>{manage?`${collection.items.length} metadata attachments`:`${collection.items.length} public preview references`}</Text>
        {collection.items.map(item=><View key={item.id} style={styles.item}><Ionicons name="document-outline" size={18} color={colors.textMuted} accessible={false}/><Text style={[styles.body,styles.grow]}>{item.title??'Attachment no longer available'}</Text>{manage?<KitButton label="Detach" accessibilityLabel={`Detach metadata for ${item.title??'unavailable attachment'}`} size="sm" variant="ghost" disabled={busy} onPress={()=>open('remove',collection,item.id,'item')}/>:null}</View>)}
        <Text style={styles.hint}>Metadata only · no protected playback link</Text>
        {manage?<View style={styles.choices}>{shown.operatingAllowed?<><KitButton label="Edit collection" variant="secondary" disabled={busy} onPress={()=>open('collection',collection)}/><KitButton label="Add clip reference" variant="tint" disabled={busy||collection.items.length>=50} onPress={()=>open('attach',collection)}/></>:null}<KitButton label="Remove collection" variant="ghost" disabled={busy} onPress={()=>open('remove',collection,collection.id,'collection')}/></View>:null}
      </View>)}
      </>}
    </>:null}
    {editor&&current()?<VaultEditor key={`${editor.kind}:${editor.collection?.id??''}:${editor.snapshot.library?.revision??0}`} editor={editor} owned={owned} busy={busy} canSave={confirmed.current===editor.snapshot} onReload={()=>{if(current()&&!lock.current&&editorRef.current===editor)void load();}} onClose={()=>closeEditor(editor)}
      onLibrary={(intro,published)=>{if(editorRef.current===editor)void run(editor.snapshot,a=>updateVaultLibrary(ownerProfileId,editor.snapshot.library!.revision,intro,published,a));}}
      onCollection={draft=>{if(editorRef.current===editor)void run(editor.snapshot,a=>saveVaultCollection(ownerProfileId,editor.snapshot.library!.revision,draft,a));}}
      onAttach={(reelId,audience)=>{if(editorRef.current!==editor||!editor.collection||!ownedRef.current.some(row=>row.id===reelId))return;const used=new Set(editor.collection.items.map(item=>item.position));const slot=Array.from({length:50},(_,i)=>i).find(i=>!used.has(i));if(slot!==undefined)void run(editor.snapshot,a=>attachVaultItem(ownerProfileId,editor.snapshot.library!.revision,{collectionId:editor.collection!.id,reelId,audience,position:slot},a));}}
      onRemove={()=>{if(editorRef.current===editor&&editor.removeKind&&editor.targetId)void run(editor.snapshot,a=>removeVaultMetadata(ownerProfileId,editor.snapshot.library!.revision,editor.removeKind!,editor.targetId!,a),true);}}/>:null}
  </View>;
}
function VaultEditor({editor,owned,busy,canSave,onClose,onReload,onLibrary,onCollection,onAttach,onRemove}:{editor:Editor;owned:VaultOwnedClip[];busy:boolean;canSave:boolean;onClose:()=>void;onReload:()=>void;onLibrary:(intro:string,published:boolean)=>void;onCollection:(draft:VaultCollectionDraft)=>void;onAttach:(id:string,audience:VaultAudience)=>void;onRemove:()=>void}){
  const frame=useSheetFrame(),insets=useSafeAreaInsets(),{height}=useWindowDimensions();
  const bottom=typeof frame.dock.paddingBottom==='number'?frame.dock.paddingBottom:insets.bottom;
  const [title,setTitle]=useState(editor.collection?.title??''),[description,setDescription]=useState(editor.kind==='library'?editor.snapshot.library?.intro??'':editor.collection?.description??''),[audience,setAudience]=useState<VaultAudience>(editor.collection?.audience??'private'),[published,setPublished]=useState(editor.kind==='library'?editor.snapshot.library?.published??false:editor.collection?.published??false),[pinned,setPinned]=useState(editor.collection?.pinned??false),[reelId,setReelId]=useState('');
  const titleText=editor.kind==='library'?'Library introduction':editor.kind==='collection'?'Collection settings':editor.kind==='attach'?'Add clip metadata':'Confirm metadata removal';
  const disabled=busy||!canSave;
  const save=()=>{if(disabled)return;if(editor.kind==='library')onLibrary(description,published);else if(editor.kind==='collection'){const used=new Set(editor.snapshot.collections.map(row=>row.position));const position=editor.collection?.position??Array.from({length:20},(_,i)=>i).find(i=>!used.has(i));if(position!==undefined)onCollection({id:editor.collection?.id,title,description,audience,published,pinned,position});}else if(editor.kind==='attach')onAttach(reelId,audience);else onRemove();};
  return <Modal transparent visible animationType="none" onRequestClose={()=>{if(!busy)onClose();}}><View style={styles.modal}>
    <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Dismiss Vault editor" disabled={busy} haptic="none" onPress={onClose}/>
    <View pointerEvents="box-none" style={frame.dock}><SheetRise style={[frame.card,styles.editor,{maxHeight:Math.max(0,height-insets.top-bottom-16)}]}>
      <ScrollView testID="vault-editor-scroll" style={styles.editorScroll} contentContainerStyle={styles.editorContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={Platform.OS==='web'}>
        <Text accessibilityRole="header" style={styles.title}>{titleText}</Text>
        {!canSave&&!busy?<><Text accessibilityRole="alert" style={styles.error}>This draft is unconfirmed. Reload will discard it and fetch the current library; no automatic retry is performed.</Text><Text selectable style={styles.body}>{editor.kind==='collection'?`${title}\n${description}`:description}</Text><KitButton label="Discard draft and reload library" variant="secondary" onPress={onReload}/></>:null}
        {editor.kind==='remove'?<><Text style={styles.body}>{editor.removeKind==='library'?'Unpublish this library?':'Remove this metadata from your library?'}</Text><Text style={styles.body}>This does not delete the source footage, refund a subscription or change existing one-time purchases.</Text></>:<>
          {editor.kind==='collection'?<><Text style={styles.label}>Collection name</Text><TextInput accessibilityLabel="Vault collection name" value={title} onChangeText={setTitle} editable={!disabled} maxLength={120} style={styles.input}/></>:null}
          {editor.kind!=='attach'?<><Text style={styles.label}>{editor.kind==='library'?'Private management introduction':'Collection description'}</Text><TextInput accessibilityLabel="Vault description" multiline value={description} onChangeText={setDescription} editable={!disabled} maxLength={1000} style={[styles.input,styles.multiline]}/></>:null}
          {editor.kind==='attach'?<><Text style={styles.body}>Choose a clip you already own. Only its metadata is attached; the server rechecks ownership and rights.</Text>{owned.filter(row=>!editor.collection?.items.some(item=>item.reelId===row.id)).map(row=><VaultChoice key={row.id} label={row.title} selected={reelId===row.id} disabled={disabled} onPress={()=>setReelId(row.id)}/>)}{owned.length===0?<Text style={styles.body}>No currently owned clip references are available.</Text>:null}</>:null}
          {editor.kind!=='library'?<><Text style={styles.label}>Audience</Text><View style={styles.choices}>{(['private','preview','subscribers']as const).map(value=><VaultChoice key={value} label={LABEL[value]} selected={value===audience} disabled={disabled} onPress={()=>setAudience(value)}/>)}</View><Text style={styles.body}>{HELP[audience]}</Text></>:null}
          {editor.kind!=='attach'?<View style={styles.choices}><VaultChoice label={published?'Published':'Keep as draft'} selected={published} disabled={disabled} onPress={()=>setPublished(!published)}/>{editor.kind==='collection'?<VaultChoice label="Pin in management" selected={pinned} disabled={disabled} onPress={()=>setPinned(!pinned)}/>:null}</View>:null}
        </>}
        <KitButton label={busy?'Saving…':editor.kind==='remove'?'Confirm metadata removal':'Save Vault changes'} variant={editor.kind==='remove'?'destructive':'primary'} disabled={disabled||(editor.kind==='collection'&&!title.trim())||(editor.kind==='attach'&&!reelId)} onPress={save}/>
      </ScrollView>
      <KitButton label={busy?'Saving · please wait':'Cancel Vault editor'} variant="secondary" disabled={busy} block onPress={onClose}/>
    </SheetRise></View></View></Modal>;
}
const styles=StyleSheet.create({
  choice:{minHeight:44,maxWidth:'100%',paddingHorizontal:12,paddingVertical:9,borderRadius:radii.md,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,justifyContent:'center'},choiceSelected:{backgroundColor:FOCAL.mistJade,borderColor:colors.primary},
  panel:{gap:14,padding:16,borderRadius:radii.lg,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,width:'100%',maxWidth:960,alignSelf:'center'},
  heading:{flexDirection:'row',gap:12,alignItems:'flex-start'},icon:{padding:10,borderRadius:14,backgroundColor:FOCAL.mistJade},grow:{flex:1,minWidth:0},
  title:{...TYPE.title,...figtree('800'),color:colors.text},section:{...TYPE.section,...figtree('700'),color:colors.text},body:{...TYPE.body,...figtree('400'),color:colors.textMuted},hint:{...TYPE.caption,...figtree('400'),color:colors.textMuted},label:{...TYPE.body,...figtree('700'),color:colors.text},
  notice:{padding:12,borderRadius:radii.md,backgroundColor:FOCAL.mistSlate},stack:{gap:12},choices:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'},
  planRow:{flexDirection:'row',flexWrap:'wrap',gap:12},plan:{flexGrow:1,flexBasis:220,minWidth:0,padding:12,gap:8,borderRadius:radii.md,backgroundColor:FOCAL.mistJade},
  empty:{gap:8,padding:16,borderWidth:1,borderColor:colors.border,borderRadius:radii.md,backgroundColor:FOCAL.mistSlate},collection:{padding:14,gap:10,borderRadius:radii.lg,borderWidth:1,borderLeftWidth:3,borderColor:colors.border,backgroundColor:colors.surface},item:{flexDirection:'row',gap:8,alignItems:'center',flexWrap:'wrap'},
  success:{...TYPE.body,...figtree('600'),color:colors.primary},error:{...TYPE.body,...figtree('500'),color:colors.danger},
  modal:{flex:1,justifyContent:'flex-end',backgroundColor:colors.videoScrimSoft},editor:{gap:10,flexShrink:1,minHeight:0,backgroundColor:colors.surface},editorScroll:{flexGrow:0,flexShrink:1,minHeight:0},editorContent:{gap:12,paddingBottom:12},input:{minHeight:48,borderWidth:1,borderColor:colors.border,borderRadius:radii.md,padding:12,...TYPE.body,...figtree('400'),color:colors.text,backgroundColor:FOCAL.mistSlate},multiline:{minHeight:100,textAlignVertical:'top'},
});
