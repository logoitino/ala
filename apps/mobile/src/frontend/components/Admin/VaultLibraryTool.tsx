/** Vault operational review never grants memberships or playback; pause uses the exact current admin/profile and revision. */
import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { AdminBtn, AdminEmpty, AdminField, AdminNotice, AdminPanel, AdminRow } from '@/components/Admin/AdminChrome';
import { useAuth } from '@/context/AuthContext';
import { offlineQueue } from '@/services/OfflineQueue';
import { fetchAdminVaultLibraries, pauseAdminVaultLibrary, type VaultAdminPage, type VaultAdminRow } from '@/lib/vaultLibrary';
import { colors } from '@/constants/theme';
import { TYPE, figtree } from '@/theme/fonts';

export function VaultLibraryTool() {
  const { user, profile, isAdmin, isSessionCurrent } = useAuth();
  const lifetime=useRef({userId:user?.id,profileId:profile?.id,guard:isSessionCurrent,generation:0});
  if(lifetime.current.userId!==user?.id || lifetime.current.profileId!==profile?.id || lifetime.current.guard!==isSessionCurrent)lifetime.current={userId:user?.id,profileId:profile?.id,guard:isSessionCurrent,generation:lifetime.current.generation+1};
  if (!user || user.is_anonymous || !isAdmin || !profile || profile.user_id !== user.id || !isSessionCurrent?.()) return null;
  return <VaultLibraryReview key={`${user.id}:${profile.id}:${lifetime.current.generation}`} />;
}
function VaultLibraryReview() {
  const { user, profile, isAdmin, isSessionCurrent } = useAuth();
  const scopeRef = useRef({ userId:user?.id, profileId:profile?.id, guard:isSessionCurrent, isAdmin });
  if (scopeRef.current.userId!==user?.id || scopeRef.current.profileId!==profile?.id || scopeRef.current.guard!==isSessionCurrent || scopeRef.current.isAdmin!==isAdmin) scopeRef.current={userId:user?.id,profileId:profile?.id,guard:isSessionCurrent,isAdmin};
  const scope=scopeRef.current, alive=useRef(true), sequence=useRef(0), lock=useRef(false);
  const [state,setState]=useState<{scope:typeof scope;page:VaultAdminPage|null;loading:boolean;error:string|null}>({scope,page:null,loading:true,error:null});
  const [busy,setBusy]=useState<string|null>(null),[reason,setReason]=useState('Operational review'),[notice,setNotice]=useState<string|null>(null);
  const current=()=>alive.current && scopeRef.current===scope && scope.isAdmin && Boolean(scope.userId && scope.profileId) && Boolean(scope.guard?.());
  const pageRef=useRef<VaultAdminPage|null>(null);
  if (state.scope !== scope) pageRef.current=null;
  const shown=state.scope===scope && current()?state:{scope,page:null,loading:true,error:null};
  const actor=()=>{if(!current() || !scope.userId)throw new Error('Reopen the Vault review for the current account.');const value=offlineQueue.captureActor(scope.userId);if(!value)throw new Error('Reopen the Vault review for the current account.');return value;};
  const load=async(after:string|null=null)=>{
    if(!current() || lock.current || !scope.profileId)return;
    pageRef.current=null;
    const request=++sequence.current;setState({scope,page:null,loading:true,error:null});setNotice(null);
    try{const page=await fetchAdminVaultLibraries(scope.profileId,actor(),after);if(current() && sequence.current===request){pageRef.current=page;setState({scope,page,loading:false,error:null});}}
    catch{if(current() && sequence.current===request)setState({scope,page:null,loading:false,error:'Vault review could not load. Check the source update and retry.'});}
  };
  useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;sequence.current++;};},[scope]);
  const pause=async(row:VaultAdminRow)=>{
    if(!current() || lock.current || row.paused || !scope.profileId || !shown.page || pageRef.current!==shown.page || !shown.page.libraries.some(value=>value.id===row.id && value.revision===row.revision) || !reason.trim())return;
    const page=shown.page;
    pageRef.current=null;
    lock.current=true;sequence.current++;setBusy(row.id);setNotice(null);
    try{const saved=await pauseAdminVaultLibrary(scope.profileId,row,reason.trim(),actor());if(current()){
      const confirmed={...page,libraries:page.libraries.map(value=>value.id===saved.id?saved:value)};
      pageRef.current=confirmed;setState({scope,page:confirmed,loading:false,error:null});
      setNotice('Library paused. No membership or media permission was granted.');
    }}catch{if(current()){setState({scope,page:null,loading:false,error:'Pause was not confirmed. Reload before trying again.'});setNotice('Pause was not confirmed. Reload before trying again.');}}
    finally{lock.current=false;if(current())setBusy(null);}
  };
  return <AdminPanel title="Vault library readiness">
    <Text style={styles.copy}>Creator tools and viewing another Vault are separate memberships. This review cannot grant paid access, start billing or play private media.</Text>
    <AdminNotice text="New billing and protected playback are not configured. The foundation is default off; existing one-time purchases are unchanged." tone="warn" />
    <AdminBtn label="Reload Vault review" disabled={Boolean(busy)} onPress={()=>void load()} />
    <AdminNotice text={shown.error} tone="danger" />
    <AdminNotice text={notice} tone={notice?.includes('not confirmed')?'danger':'ok'} />
    {shown.loading?<AdminEmpty text="Loading Vault source…" />:shown.page?<>
      <Text style={styles.copy}>Library feature: {shown.page.enabled?'enabled':'paused'} · Billing: not configured · Protected playback: not configured</Text>
      <AdminField label="Library pause reason" value={reason} onChangeText={value=>{if(!lock.current)setReason(value.slice(0,160));}} editable={!busy} />
      {shown.page.libraries.length===0?<AdminEmpty text="No library rows in this review page." />:shown.page.libraries.map(row=><AdminRow key={row.id} title={`Vault library ${row.id}`} meta={`${row.published?'Published':'Private draft'} · ${row.paused?'Paused':'Not paused'} · ${row.collectionsCount} collections · ${row.itemsCount} attachments · creator membership ${row.creatorActive?'current':'not current'}`}>
        <AdminBtn label={row.paused?'Library paused':`Pause library ${row.id}`} disabled={Boolean(busy)||row.paused||!reason.trim()} onPress={()=>void pause(row)} />
      </AdminRow>)}
      {shown.page.nextOwnerProfileId?<AdminBtn label="Next Vault review page" disabled={Boolean(busy)} onPress={()=>{if(shown.page && pageRef.current===shown.page)void load(shown.page.nextOwnerProfileId);}} />:null}
    </>:null}
  </AdminPanel>;
}
const styles={copy:{...TYPE.body,...figtree('400'),color:colors.textMuted}};
