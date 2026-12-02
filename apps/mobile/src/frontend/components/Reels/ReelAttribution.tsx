/** UX-41 compact account-first attribution. Details never revive hidden tags, copy or a stale menu presentation. */
import { useLayoutEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { SheetRise } from '@/components/UI/SheetRise';
import { useSheetFrame } from '@/hooks/useSheetFrame';
import { colors, radii } from '@/constants/theme';
import { TYPE, figtree } from '@/theme/fonts';
import { FOCAL } from '@/theme/motion';
import type { ReelUploader } from '@/lib/reelAuthors';

type Props={reelId:string;uploader?:ReelUploader|null;viewerUserId?:string;active?:boolean;sessionCurrent?:()=>boolean;onOpenUploader?:(id:string)=>void;athleteName?:string;onOpenAthlete?:()=>void;caption?:string|null;storyNote?:string|null;context?:string|null;withAccounts?:string;onOpenRecognition?:()=>void;tone?:'video'|'page'};
export function ReelAttribution(props:Props){
  const {reelId,uploader,viewerUserId,active=true,sessionCurrent,onOpenUploader,athleteName,onOpenAthlete,caption,storyNote,context,withAccounts,onOpenRecognition,tone='video'}=props;
  // A fresh generation object per exact reel/viewer/author/focus/guard tuple; callback or copy rerenders keep it.
  const tuple=useRef<{reelId:string;viewerUserId?:string;uploader?:ReelUploader|null;active:boolean;sessionCurrent?:()=>boolean;generation:object}|null>(null);
  if(!tuple.current||tuple.current.reelId!==reelId||tuple.current.viewerUserId!==viewerUserId||tuple.current.uploader!==uploader||tuple.current.active!==active||tuple.current.sessionCurrent!==sessionCurrent)
    tuple.current={reelId,viewerUserId,uploader,active,sessionCurrent,generation:{}};
  const generation=tuple.current.generation;
  const latest=useRef(props);latest.current=props;
  const alive=useRef(true),presentation=useRef<{generation:object;token:object}|null>(null);
  if(presentation.current&&presentation.current.generation!==generation)presentation.current=null;
  useLayoutEffect(()=>{alive.current=true;return()=>{alive.current=false;presentation.current=null;};},[]);
  const [opened,setOpened]=useState<{generation:object;token:object}|null>(null);
  const current=(expected:object=generation)=>alive.current&&tuple.current?.generation===expected&&latest.current.active!==false&&(!latest.current.sessionCurrent||latest.current.sessionCurrent());
  const available=Boolean(uploader&&viewerUserId&&uploader.viewerUserId===viewerUserId&&uploader.isCurrent()&&(!sessionCurrent||sessionCurrent()));
  const name=available&&uploader?(uploader.username?`@${uploader.username.replace(/^@/,'')}`:uploader.label):'Account unavailable';
  const ink=tone==='video'?colors.onVideo:colors.text;
  const muted=tone==='video'?'rgba(255,255,255,0.82)':colors.textMuted;
  const open=()=>{if(!current(generation)||presentation.current)return;const next={generation,token:{}};presentation.current=next;setOpened(next);};
  const close=(token:object)=>{if(presentation.current?.token!==token)return;presentation.current=null;setOpened(null);};
  const details=opened&&opened.generation===generation&&presentation.current?.token===opened.token&&current(generation)?opened:null;
  const navigateUploader=()=>{const latestUploader=latest.current.uploader;if(current(generation)&&available&&latestUploader?.profileId===uploader?.profileId&&latestUploader?.viewerUserId===latest.current.viewerUserId&&latestUploader?.isCurrent())latest.current.onOpenUploader?.(latestUploader.profileId);};
  const navigateAthlete=()=>{if(current(generation))latest.current.onOpenAthlete?.();};
  return <View testID="reel-attribution" style={styles.root}>
    <Pressable accessibilityRole={available&&onOpenUploader?'link':undefined} accessibilityLabel={available?`Posted by ${name}. Open account`:'Posted by account unavailable'} disabled={!available||!onOpenUploader} onPress={navigateUploader} style={styles.identity}>
      <View accessible={false} style={[styles.icon,{backgroundColor:tone==='video'?colors.videoScrimSoft:FOCAL.mistJade}]}><Ionicons name="person-outline" size={17} color={ink}/></View>
      <Text style={[styles.name,{color:ink}]} numberOfLines={1}>{name}</Text>
    </Pressable>
    {caption?<Text testID="reel-compact-caption" style={[styles.caption,{color:ink}]} numberOfLines={2}>{caption}</Text>:null}
    {athleteName?<Pressable accessibilityRole={onOpenAthlete?'link':undefined} accessibilityLabel={`Featuring ${athleteName}. Open athlete`} disabled={!onOpenAthlete} onPress={navigateAthlete} style={styles.featuring}><Text style={[styles.secondary,{color:muted}]} numberOfLines={1}>Featuring {athleteName}</Text></Pressable>:null}
    {(caption||storyNote||context||withAccounts||onOpenRecognition)?<Pressable accessibilityRole="button" accessibilityLabel="More about this Highlight" onPress={open} style={styles.more}><Text style={[styles.secondary,{color:muted}]}>more</Text></Pressable>:null}
    {details?<AttributionDetails name={name} caption={caption} storyNote={storyNote} context={context} withAccounts={withAccounts} onClose={()=>close(details.token)} onRecognition={onOpenRecognition?()=>{if(current(details.generation)&&presentation.current?.token===details.token){close(details.token);latest.current.onOpenRecognition?.();}}:undefined}/>:null}
  </View>;
}
function AttributionDetails({name,caption,storyNote,context,withAccounts,onClose,onRecognition}:{name:string;caption?:string|null;storyNote?:string|null;context?:string|null;withAccounts?:string;onClose:()=>void;onRecognition?:()=>void}){
  const frame=useSheetFrame(),insets=useSafeAreaInsets(),{height}=useWindowDimensions();
  const bottom=typeof frame.dock.paddingBottom==='number'?frame.dock.paddingBottom:insets.bottom;
  return <Modal transparent animationType="none" visible onRequestClose={onClose}><View style={styles.modal}>
    <Pressable style={StyleSheet.absoluteFill} haptic="none" accessibilityLabel="Dismiss Highlight details" onPress={onClose}/>
    <View pointerEvents="box-none" style={frame.dock}><SheetRise active style={[frame.card,styles.sheet,{maxHeight:Math.max(0,height-insets.top-bottom-16)}]}>
      <ScrollView testID="reel-attribution-details-scroll" style={styles.scroll} contentContainerStyle={styles.detailsContent} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.detailsTitle}>Posted by {name}</Text>
        {caption?<Text selectable style={styles.detailsText}>{caption}</Text>:null}
        {storyNote?<Text selectable style={styles.detailsText}>{storyNote}</Text>:null}
        {withAccounts?<Text style={styles.detailsText}>With {withAccounts}</Text>:null}
        {context?<Text style={styles.detailsText}>{context}</Text>:null}
        {onRecognition?<Pressable accessibilityRole="button" accessibilityLabel="View uploader recognition" onPress={onRecognition} style={styles.close}><Text style={styles.closeText}>Uploader recognition</Text></Pressable>:null}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Close Highlight details" onPress={onClose} style={styles.close}><Text style={styles.closeText}>Close</Text></Pressable>
    </SheetRise></View></View></Modal>;
}
const styles=StyleSheet.create({root:{gap:2,width:'100%',minWidth:0},identity:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,maxWidth:'100%'},icon:{width:28,height:28,borderRadius:14,alignItems:'center',justifyContent:'center'},name:{...TYPE.body,...figtree('700'),flexShrink:1},caption:{...TYPE.body,...figtree('400'),lineHeight:20},secondary:{...TYPE.caption,...figtree('500')},featuring:{minHeight:44,justifyContent:'center',maxWidth:'100%'},more:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingRight:14},modal:{flex:1,backgroundColor:colors.videoScrimSoft},sheet:{flexShrink:1,minHeight:0,gap:10,backgroundColor:colors.surface,borderRadius:radii.lg},scroll:{flexGrow:0,flexShrink:1,minHeight:0},detailsContent:{gap:12,paddingBottom:12},detailsTitle:{...TYPE.section,...figtree('700'),color:colors.text},detailsText:{...TYPE.body,...figtree('400'),color:colors.text},close:{minHeight:44,paddingHorizontal:14,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:colors.border,borderRadius:radii.md,backgroundColor:FOCAL.mistJade},closeText:{...TYPE.body,...figtree('600'),color:colors.primary}});
