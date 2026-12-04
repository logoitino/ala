/** QUIZ-02 visible journey with real screen/hook/SDK; synthetic database responses, external context/navigation only. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SportQuizPreparation } from '@/components/SportQuiz/SportQuizPreparation';
import { SportQuizScreen } from '@/components/SportQuiz/SportQuizScreen';
import { SportQuizInvitation } from '@/components/SportQuiz/SportQuizInvitation';
import {quizSnapshot,quizStart,quizCompletion,quizReceipt,quizHistory} from '@/lib/__fixtures__/timedSportQuizFixtures';
import {AppState,BackHandler,Platform,type AppStateStatus} from 'react-native';
let mockFocused=true;
let mockLifecycle:((state:AppStateStatus)=>void)[]=[];
import type { UserRole } from '@/types/database';
let mockAuth={ user:{ id:'auth-a' },profile:{ id:'profile-a',user_id:'auth-a',age_blocked_at:null as string|null },role:'parent' as UserRole,isGuest:false,loading:false };
jest.mock('@/context/AuthContext', () => ({ useAuth:() => mockAuth }));
jest.mock('@/context/AppRuntimeContext', () => ({ useAppRuntime:() => ({ live:{ theme:{ background:'#F3FAF6', surface:'#FFFFFF' }, tabs:{ home:true, activity:true, spotlight:true, profile:true, upload:true } } }) }));
jest.mock('@/context/UploadSheetContext', () => ({ useUploadSheet:() => ({ openUpload:jest.fn() }) }));
jest.mock('@expo/vector-icons/Ionicons', () => 'Ionicons');
jest.mock('@/services/SupportSignalManager', () => ({ supportSignals:{ capture:jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView:require('react-native').View,useSafeAreaInsets:() => ({ top:0,bottom:0,left:0,right:0 }) }));
const mockRouter={ back:jest.fn(),replace:jest.fn(),push:jest.fn(),canGoBack:jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter:() => mockRouter,usePathname:() => '/sport-quiz',useIsFocused:()=>mockFocused }));
let mockNonce=0;jest.mock('expo-crypto',()=>({randomUUID:()=>`00000000-0000-0000-0000-${String(++mockNonce).padStart(12,'0')}`,getRandomValues:(bytes:Uint8Array)=>{bytes.fill(42);return bytes;}}));

const mockClient={current:quizSnapshot,completed:false,calls:[] as {fn:string,args:Record<string,unknown>}[],handler:null as null|((fn:string,args:Record<string,unknown>)=>Promise<unknown>),async rpc(fn:string,args:Record<string,unknown>){this.calls.push({fn,args});if(this.handler)return{data:await this.handler(fn,args),error:null};let data:unknown=this.current;if(fn==='quiz_history')data=quizHistory(this.completed);if(fn==='quiz_start'){data=quizStart(String(args.p_request_id),args.p_duration_seconds as 30|90);this.current={...this.current,week_spent:true,attempt:(data as ReturnType<typeof quizStart>).attempt};}if(fn==='quiz_answer'){data=quizCompletion(String(args.p_request_id),Number(args.p_option));this.completed=true;this.current={...this.current,history_version:2,history_count:1,badge_count:1,attempt:(data as ReturnType<typeof quizCompletion>).attempt};}if(fn==='quiz_preferences'){this.current={...this.current,preferences:{...this.current.preferences,...args.p_payload as object,version:this.current.preferences.version+1}};data={...quizReceipt('preferences',String(args.p_request_id)),preferences:this.current.preferences};}if(fn==='quiz_skip'){this.current={...this.current,week_spent:true,attempt:{...quizStart().attempt!,status:'skipped'}};data={...quizReceipt('skip',String(args.p_request_id),'skipped'),attempt:this.current.attempt};}if(fn==='quiz_end')data=quizReceipt('end',String(args.p_request_id),'ended');return{data,error:null};}};
jest.mock('@/lib/supabase',()=>({get supabase(){return mockClient;},isSupabaseConfigured:true}));
beforeEach(()=>{jest.clearAllMocks();mockNonce=0;mockFocused=true;mockLifecycle=[];Object.defineProperty(AppState,'currentState',{configurable:true,value:'active'});jest.spyOn(AppState,'addEventListener').mockImplementation((_event,listener)=>{mockLifecycle.push(listener);return{remove:jest.fn()};});mockAuth={user:{id:'auth-a'},profile:{id:'profile-a',user_id:'auth-a',age_blocked_at:null},role:'parent',isGuest:false,loading:false};mockClient.calls=[];mockClient.current=quizSnapshot;mockClient.completed=false;mockClient.handler=null;mockRouter.canGoBack.mockReturnValue(true);});
afterEach(()=>jest.restoreAllMocks());
async function prepare(duration=30){await screen.findByRole('button',{name:'Choose American football'});await fireEvent.press(screen.getByRole('button',{name:'Choose American football'}));if(duration===90)await fireEvent.press(screen.getByRole('button',{name:'90 seconds · more time'}));await fireEvent.press(screen.getByRole('checkbox',{name:'I understand the trivia notice'}));await fireEvent.press(screen.getByRole('button',{name:'Start trivia'}));}
it.each([0,1])('explicitly prepares, then option%s earns the same actual private badge and explanation',async option=>{await render(<SportQuizScreen/>);await screen.findByRole('button',{name:'Start trivia'});expect(screen.getByRole('button',{name:'Start trivia'})).toBeDisabled();expect(screen.queryByText(/touchdown before/)).toBeNull();expect(mockClient.calls.some(c=>c.fn==='quiz_start')).toBe(false);await prepare();await screen.findByText(/touchdown before/);expect(screen.queryByText(/six points/)).toBeNull();await fireEvent.press(screen.getByRole('button',{name:`Answer ${option+1}: ${option===0?'3':'6'}`}));await screen.findByText('Trivia Explorer');expect(screen.getAllByText(/six points/).length).toBeGreaterThan(0);expect(screen.getByText(/Only you see this\. Right or wrong/)).toBeTruthy();expect(screen.queryByRole('button',{name:/Answer 1/})).toBeNull();});
it('chooses90 before Start and saves notice before starting a first-time account',async()=>{mockClient.current={...quizSnapshot,preferences:{...quizSnapshot.preferences,notice_version:null,notice_accepted_at:null}};await render(<SportQuizScreen/>);await prepare(90);await screen.findByText(/touchdown before/);expect(mockClient.calls.find(c=>c.fn==='quiz_start')?.args.p_duration_seconds).toBe(90);expect(mockClient.calls.findIndex(c=>c.fn==='quiz_preferences')).toBeLessThan(mockClient.calls.findIndex(c=>c.fn==='quiz_start'));});
it('new mounted active summary cannot reveal a question; End is secret-free and Back remains usable',async()=>{mockClient.current={...quizSnapshot,week_spent:true,attempt:quizStart().attempt};await render(<SportQuizScreen/>);await screen.findByRole('button',{name:'End round'});expect(screen.queryByText(/touchdown before/)).toBeNull();await fireEvent.press(screen.getByRole('button',{name:'End round'}));expect(mockClient.calls.find(c=>c.fn==='quiz_end')?.args).toMatchObject({p_attempt_id:'attempt-a',p_start_request_id:null});await fireEvent.press(screen.getByRole('button',{name:'Back'}));expect(mockRouter.back).toHaveBeenCalledTimes(1);});
it.each(['paused','not_enrolled'] as const)('keeps terminal history while%s without participation',async availability=>{mockClient.current={...quizSnapshot,availability,history_count:1,badge_count:1};mockClient.completed=true;await render(<SportQuizScreen/>);await fireEvent.press(await screen.findByRole('button',{name:'My progress'}));await screen.findByText('Trivia Explorer');expect(screen.queryByRole('button',{name:'Start trivia'})).toBeNull();});
it('failed Skip is honest and Account Home keeps the parent route',async()=>{mockClient.handler=async fn=>{if(fn==='quiz_skip')throw Error('lost');return fn==='quiz_history'?quizHistory():quizSnapshot;};await render(<SportQuizScreen/>);await fireEvent.press(await screen.findByRole('button',{name:'Skip this week'}));await screen.findByText(/Skip was not confirmed/);expect(screen.queryByText(/Skipped for this week/)).toBeNull();await fireEvent.press(screen.getByRole('button',{name:'Account Home'}));expect(mockRouter.replace).toHaveBeenCalledWith('/parent');});
it('history clear requires confirmation, then unknown CAS needs Refresh and reconfirm',async()=>{let erases=0;mockClient.handler=async fn=>{if(fn==='quiz_erase_history'){erases++;throw Error('lost');}return fn==='quiz_history'?quizHistory():{...quizSnapshot,history_version:erases?4:0};};await render(<SportQuizScreen/>);await fireEvent.press(await screen.findByRole('button',{name:'My progress'}));await fireEvent.press(await screen.findByRole('button',{name:'Clear history and end this week'}));expect(erases).toBe(0);expect(screen.getByText(/35 days/)).toBeTruthy();await fireEvent.press(screen.getByRole('button',{name:'Confirm clear history'}));await screen.findByText(/History clearing was not confirmed/);expect(screen.queryByRole('button',{name:'Confirm clear history'})).toBeNull();expect(screen.getByRole('button',{name:'Clear history and end this week'})).toBeDisabled();await fireEvent.press(screen.getByRole('button',{name:'Refresh private history'}));expect(erases).toBe(1);await fireEvent.press(screen.getByRole('button',{name:'Clear history and end this week'}));expect(screen.getByRole('button',{name:'Confirm clear history'})).toBeTruthy();expect(erases).toBe(1);});
it('Off does not close an active manual round',async()=>{await render(<SportQuizScreen/>);await prepare();await screen.findByText(/touchdown before/);await fireEvent.press(screen.getByRole('button',{name:'Manual only · invitations off'}));expect(screen.getByText(/touchdown before/)).toBeTruthy();expect(mockClient.calls.some(c=>c.fn==='quiz_end')).toBe(false);});
it('private invitation only opens preparation; Not now never skips',async()=>{const open=jest.fn(),skip=jest.fn(async()=>null),dismiss=jest.fn();await render(<SportQuizInvitation snapshot={{...quizSnapshot,preferences:{...quizSnapshot.preferences,invitation_mode:'weekly'}}} loading={false} error={null} busy={null} onOpen={open} onSkip={skip} onDismiss={dismiss}/>);await fireEvent.press(screen.getByRole('button',{name:'Ready for trivia'}));expect(open).toHaveBeenCalledTimes(1);await fireEvent.press(screen.getByRole('button',{name:'Not now'}));expect(skip).not.toHaveBeenCalled();expect(mockClient.calls).toEqual([]);});
it('no invitation exists for manual-only or a failed source',async()=>{const v=await render(<SportQuizInvitation snapshot={quizSnapshot} loading={false} error={null} busy={null} onOpen={()=>{}} onSkip={async()=>null}/>);expect(screen.queryByRole('button',{name:'Ready for trivia'})).toBeNull();await v.rerender(<SportQuizInvitation snapshot={{...quizSnapshot,preferences:{...quizSnapshot.preferences,invitation_mode:'weekly'}}} loading={false} error="failed" busy={null} onOpen={()=>{}} onSkip={async()=>null}/>);expect(screen.queryByRole('button',{name:'Ready for trivia'})).toBeNull();});
it('clears mounted learning locally before atomic history erasure without an End/CAS revision race',async()=>{let source=quizSnapshot;mockClient.handler=async(fn,args)=>{if(fn==='quiz_snapshot')return source;if(fn==='quiz_history')return{...quizHistory(),history_version:source.history_version};if(fn==='quiz_start'){const started=quizStart(String(args.p_request_id));source={...source,week_spent:true,attempt:started.attempt,history_version:1};return started;}if(fn==='quiz_end'){source={...source,history_version:source.history_version+1};return quizReceipt('end',String(args.p_request_id),'ended');}if(fn==='quiz_erase_history'){if(args.p_expected_history_version!==source.history_version)throw Error('stale history');source={...quizSnapshot,week_spent:true,history_version:source.history_version+1};return{contract_version:2,profile_id:'profile-a',history_version:source.history_version,week_start:source.week_start,week_spent:true,quota_prune_after:'2026-11-18T17:00:00Z',removed_attempts:1,removed_exposures:1,removed_badges:0,removed_requests:1,removed_audit:1};}throw Error('Unexpected action');};await render(<SportQuizScreen/>);await prepare();await screen.findByText(/touchdown before/);await fireEvent.press(screen.getByRole('button',{name:'Clear history and end this week'}));await fireEvent.press(screen.getByRole('button',{name:'Confirm clear history'}));expect(mockClient.calls.filter(c=>c.fn==='quiz_end')).toHaveLength(0);await screen.findByText('No retained learning history to show.');expect(screen.queryByText(/touchdown before/)).toBeNull();expect(screen.queryByText(/History clearing was not confirmed/)).toBeNull();expect(source.attempt).toBeNull();});

it('discloses issuance, delivery and lost-response cost before the unchecked Start acknowledgement',async()=>{await render(<SportQuizScreen/>);await screen.findByRole('button',{name:'Start trivia'});expect(screen.getByText(/clock starts when the server issues/i)).toBeTruthy();expect(screen.getByText(/delivery uses part/i)).toBeTruthy();expect(screen.getByText(/lost response may still use this week/i)).toBeTruthy();expect(screen.getByRole('checkbox',{name:'I understand the trivia notice',checked:false})).toBeTruthy();expect(screen.getByRole('button',{name:'Start trivia'})).toBeDisabled();expect(mockClient.calls.some(c=>c.fn==='quiz_start')).toBe(false);});
it.each(['blurred','blur-return','background-return','web-return','week','back','identity','unmount'] as const)('first notice response cannot requeue Start after %s',async boundary=>{
 let resolve!:(value:unknown)=>void;const pending=new Promise<unknown>(done=>{resolve=done;});let prefsArgs:Record<string,unknown>={};
 let visibility:()=>void=()=>{};let visible='visible';const originalDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
 if(boundary==='web-return'){jest.replaceProperty(Platform,'OS','web');Object.defineProperty(globalThis,'document',{configurable:true,value:{get visibilityState(){return visible;},addEventListener:(_name:string,callback:()=>void)=>{const prior=visibility;visibility=()=>{prior();callback();};},removeEventListener:jest.fn()}});}
 mockClient.current={...quizSnapshot,preferences:{...quizSnapshot.preferences,notice_version:null,notice_accepted_at:null}};
 mockClient.handler=async(fn,args)=>{if(fn==='quiz_preferences'){prefsArgs=args;return pending;}if(fn==='quiz_history')return quizHistory();if(fn==='quiz_start')return quizStart(String(args.p_request_id),90);return mockClient.current;};
 const view=await render(<SportQuizScreen/>);await prepare(90);expect(mockClient.calls.filter(c=>c.fn==='quiz_preferences')).toHaveLength(1);
 if(boundary==='blurred'||boundary==='blur-return'){mockFocused=false;await view.rerender(<SportQuizScreen/>);if(boundary==='blur-return'){mockFocused=true;await view.rerender(<SportQuizScreen/>);}}
 if(boundary==='background-return')await act(async()=>{Object.defineProperty(AppState,'currentState',{configurable:true,value:'background'});mockLifecycle.forEach(cb=>cb('background'));Object.defineProperty(AppState,'currentState',{configurable:true,value:'active'});mockLifecycle.forEach(cb=>cb('active'));});
 if(boundary==='web-return')await act(async()=>{visible='hidden';visibility();visible='visible';visibility();});
 if(boundary==='back')await fireEvent.press(screen.getByRole('button',{name:'Back'}));
 if(boundary==='identity'){mockAuth={...mockAuth,user:{id:'auth-b'},profile:{...mockAuth.profile,id:'profile-b',user_id:'auth-b'}};mockClient.current={...quizSnapshot,profile_id:'profile-b'};await view.rerender(<SportQuizScreen/>);}
 if(boundary==='unmount')await view.unmount();
 if(boundary!=='identity')mockClient.current={...mockClient.current,preferences:{...quizSnapshot.preferences,version:2},...(boundary==='week'?{week_start:'2026-10-19',week_end:'2026-10-26'}:{})};
 await act(async()=>{resolve({...quizReceipt('preferences',String(prefsArgs.p_request_id)),preferences:mockClient.current.preferences});await pending;});
 if(boundary==='blurred'){mockFocused=true;await view.rerender(<SportQuizScreen/>);}
 expect(mockClient.calls.filter(c=>c.fn==='quiz_start')).toHaveLength(0);
 if(boundary==='web-return'){if(originalDocument)Object.defineProperty(globalThis,'document',originalDocument);else Reflect.deleteProperty(globalThis,'document');}
});


it('organizes progress away from topic selection and returns locally without starting a round',async()=>{
 await render(<SportQuizScreen/>);
 await screen.findByRole('button',{name:'Start trivia'});
 expect(screen.queryByRole('button',{name:'Manual only · invitations off'})).toBeNull();
 await fireEvent.press(screen.getByRole('button',{name:'My progress'}));
 expect(screen.getByRole('button',{name:'Manual only · invitations off'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'Start trivia'})).toBeNull();
 await fireEvent.press(screen.getByRole('button',{name:'Back'}));
 expect(screen.getByRole('button',{name:'Start trivia'})).toBeTruthy();
 expect(mockRouter.back).not.toHaveBeenCalled();expect(mockClient.calls.some(c=>c.fn==='quiz_start')).toBe(false);
});

it('section navigation invalidates a delayed notice save instead of reviving Start',async()=>{
 let release!:(value:unknown)=>void;
 mockClient.current={...quizSnapshot,preferences:{...quizSnapshot.preferences,notice_version:null,notice_accepted_at:null}};
 mockClient.handler=async(fn,args)=>{
  if(fn==='quiz_preferences')return new Promise(done=>{release=done;});
  return fn==='quiz_history'?quizHistory():mockClient.current;
 };
 await render(<SportQuizScreen/>);await prepare();
 await screen.findByRole('button',{name:'My progress'});
 await fireEvent.press(screen.getByRole('button',{name:'My progress'}));
 await act(()=>release({...quizReceipt('preferences',mockClient.calls.find(c=>c.fn==='quiz_preferences')!.args.p_request_id as string),preferences:{...quizSnapshot.preferences,version:2}}));
 expect(mockClient.calls.some(c=>c.fn==='quiz_start')).toBe(false);
 expect(screen.queryByRole('button',{name:'Start trivia'})).toBeNull();
});


it('makes a topic choice explicit and refuses All sports when its current pools become unavailable',async()=>{
 const onStart=jest.fn();
 const v=await render(<SportQuizPreparation snapshot={quizSnapshot} busy={false} onStart={onStart}/>);
 expect(screen.getByText('Pick your topic')).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'All sports'}));
 expect(screen.getByText('Your pick: All sports')).toBeTruthy();
 await fireEvent.press(screen.getByRole('checkbox',{name:'I understand the trivia notice'}));
 expect(screen.getByRole('button',{name:'Start trivia'})).toBeEnabled();
 await v.rerender(<SportQuizPreparation snapshot={{...quizSnapshot,pools:quizSnapshot.pools.map(p=>({...p,allowed:false}))}} busy={false} onStart={onStart}/>);
 expect(screen.getByRole('button',{name:'Start trivia'})).toBeDisabled();
 await fireEvent.press(screen.getByRole('button',{name:'Start trivia'}));expect(onStart).not.toHaveBeenCalled();
});


it('Android Back returns from a quiz section before leaving the route',async()=>{
 jest.replaceProperty(Platform,'OS','android');
 let hardwareBack!:()=>boolean;
 const remove=jest.fn();
 jest.spyOn(BackHandler,'addEventListener').mockImplementation((_event,callback)=>{hardwareBack=callback as ()=>boolean;return {remove};});
 const v=await render(<SportQuizScreen/>);await screen.findByRole('button',{name:'My progress'});
 await fireEvent.press(screen.getByRole('button',{name:'My progress'}));
 await act(()=>{expect(hardwareBack()).toBe(true);});
 expect(screen.getByRole('button',{name:'Start trivia'})).toBeTruthy();
 expect(hardwareBack()).toBe(false);expect(mockRouter.back).not.toHaveBeenCalled();
 await v.unmount();expect(remove).toHaveBeenCalled();
});


it('a retained personal Start callback cannot launch after leaving preparation',async()=>{
 await render(<SportQuizScreen/>);await screen.findByRole('button',{name:'Choose American football'});
 await fireEvent.press(screen.getByRole('button',{name:'Choose American football'}));
 await fireEvent.press(screen.getByRole('checkbox',{name:'I understand the trivia notice'}));
 // RN0.88 transforms native host event props; retain the feature callback itself.
 const control=screen.getByRole('button',{name:'Start trivia'});
 let owner: typeof control.unstable_fiber | null = control.unstable_fiber;
 while(owner && owner.type !== SportQuizPreparation) owner=owner.return;
 const oldStart=owner?.memoizedProps.onStart;
 expect(oldStart).toEqual(expect.any(Function));
 await fireEvent.press(screen.getByRole('button',{name:'My progress'}));
 await act(()=>oldStart('sport','American football',30));
 expect(mockClient.calls.some(c=>c.fn==='quiz_start'||c.fn==='quiz_preferences')).toBe(false);
 expect(screen.getByRole('button',{name:'Manual only · invitations off'})).toBeTruthy();
});


it('web topic and section buttons expose pressed state as selection changes',async()=>{
 jest.replaceProperty(Platform,'OS','web');
 const v=await render(<SportQuizPreparation snapshot={quizSnapshot} busy={false} onStart={jest.fn()}/>);
 expect(screen.getByRole('button',{name:'All sports'}).props['aria-pressed']).toBe(false);
 await fireEvent.press(screen.getByRole('button',{name:'All sports'}));
 expect(screen.getByRole('button',{name:'All sports'}).props['aria-pressed']).toBe(true);
 await v.unmount();await render(<SportQuizScreen/>);await screen.findByRole('button',{name:'My progress'});
 expect(screen.getByRole('button',{name:'My round'}).props['aria-pressed']).toBe(true);
 expect(screen.getByRole('button',{name:'My progress'}).props['aria-pressed']).toBe(false);
 await fireEvent.press(screen.getByRole('button',{name:'My progress'}));
 expect(screen.getByRole('button',{name:'My progress'}).props['aria-pressed']).toBe(true);
 expect(screen.getByRole('button',{name:'My round'}).props['aria-pressed']).toBe(false);
});
