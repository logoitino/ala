/** Compact Local routing keeps sponsors in Boosters and preserves school/region discovery. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions, Platform, StyleSheet } from 'react-native';
const originalOS = Platform.OS;
const originalDimensions = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const mockGames: Array<any> = [];
const mockPollMount = jest.fn();
import { FONT } from '@/theme/fonts';
import { FOCAL } from '@/theme/motion';
import { fetchSponsorshipForAction } from '@/lib/sponsorships';
import LocalTab from '../../../../../app/(tabs)/local/index';
import { cloneAppRuntime, DEFAULT_APP_RUNTIME } from '@/lib/runtime';
let mockLive = cloneAppRuntime(DEFAULT_APP_RUNTIME);
const mockLocalActions=new Map<string,()=>void>();
let mockViewer='viewer';let mockSessionCurrent=true;const mockGuard=()=>mockSessionCurrent;
let mockParams:Record<string,string>={};
let mockSearchId='fixture-sponsor';
const mockSponsor = { id:'fixture-sponsor', business_name:'Fixture Community Sponsor', logo_url:'', school_team:'North Valley High School', tier:'silver', status:'active' };
let mockSponsors = [mockSponsor];
beforeEach(() => { mockLive=cloneAppRuntime(DEFAULT_APP_RUNTIME); mockSponsors=[mockSponsor]; mockLocalActions.clear();mockViewer='viewer';mockSessionCurrent=true;mockParams={};mockSearchId='fixture-sponsor';jest.mocked(fetchSponsorshipForAction).mockReset();mockGames.length=0; mockPollMount.mockClear(); });
afterEach(async () => { await cleanup(); Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS }); Dimensions.set(originalDimensions); });
jest.mock('@/components/UI/AnimatedButton',()=>({AnimatedButton:({accessibilityLabel,onPress,contentStyle,children,...rest}:any)=>{const {Pressable}=require('react-native');if(accessibilityLabel)mockLocalActions.set(accessibilityLabel,onPress);return <Pressable accessibilityLabel={accessibilityLabel} onPress={onPress} style={contentStyle} {...rest}>{children}</Pressable>;}}));
jest.mock('@expo/vector-icons/Ionicons',()=> 'Ionicons');
jest.mock('expo-router',()=>({useRouter:()=>({push:jest.fn()}), useLocalSearchParams:()=>mockParams,usePathname:()=>'/local',useFocusEffect:(fn:()=>void)=>require('react').useEffect(fn,[fn])}));
jest.mock('@/context/AuthContext',()=>({useAuth:()=>({user:{id:mockViewer},isSessionCurrent:mockGuard})}));
jest.mock('@/components/Local/SponsorDetailSheet',()=>({SponsorDetailSheet:({sponsor,onClose,onPolls}:any)=>{ const {Text,View,Pressable}=require('react-native');return sponsor?<View testID="selected-booster"><Text>{sponsor.business_name} details</Text><Pressable accessibilityRole="button" accessibilityLabel="Close fixture booster" onPress={onClose}/>{onPolls?<Pressable accessibilityRole="button" accessibilityLabel="Fixture school polls" onPress={()=>onPolls(sponsor.school_team)}/>:null}</View>:null;}}));
jest.mock('@/context/AppRuntimeContext',()=>({useAppRuntime:()=>({live:mockLive})}));
jest.mock('@/lib/sponsorships',()=>({fetchSponsorshipForAction:jest.fn()}));
jest.mock('@/hooks/useLiveScores',()=>({useLiveScores:()=>({games:mockGames,loading:false,error:null,refresh:jest.fn()})}));
jest.mock('@/hooks/useSponsorships',()=>({useSponsorships:()=>({sponsors:mockSponsors,recordSponsorship:jest.fn()})}));
jest.mock('@/hooks/useCheerPoll',()=>({usePublishedCheerPolls:()=>[]}));
jest.mock('@/hooks/useSurfaceUsage',()=>({useSurfaceUsage:()=>({onScroll:jest.fn(),trackFeature:jest.fn()})}));
jest.mock('@/components/TabScreen',()=>({TabScreen:({children}:any)=>children}));
jest.mock('@/components/ScreenHeading',()=>({ScreenHeading:()=>null}));
jest.mock('@/components/UI/EmptyState',()=>({EmptyState:()=>null}));
jest.mock('@/components/Effects/ScrollFx',()=>{
 const {ScrollView,View}=require('react-native');
 return {ScrollFxScrollView:ScrollView,ScrollFxItem:({children,style}:any)=><View style={style}>{children}</View>};
});
jest.mock('@/components/Local/SponsorshipModal',()=>({SponsorshipModal:()=>null}));
jest.mock('@/components/Local/TopAuraBoosters',()=>{ const {Text}=require('react-native'); return {TopAuraBoosters:()=><Text>Aura rank fixture</Text>}; });
jest.mock('@/components/Local/CheerPollCard',()=>({CheerPollCard:({slug}:any)=>{const React=require('react');const {View,Text}=require('react-native');React.useEffect(()=>{mockPollMount(slug);},[slug]);return <View testID={`poll-fixture-${slug}`}><Text>{slug}</Text></View>;}}));
jest.mock('@/components/Local/GameCard',()=>({GameCard:({game}:any)=>{const {View,Text}=require('react-native');return <View testID={`game-fixture-${game.id}`}><Text>{game.home_team}</Text></View>;}}));
jest.mock('@/components/Local/SearchResultsOverlay',()=>{
 const {Pressable,Text}=require('react-native');
 return {SearchResultsOverlay:({onSelectBooster}:any)=><Pressable accessibilityRole="button" accessibilityLabel="Select searched sponsor" onPress={()=>onSelectBooster(mockSearchId)}><Text>Fixture search result</Text></Pressable>};
});

it('inherits the common tab canvas rather than painting a Local-only background', async () => {
 await render(<LocalTab/>);
 expect(StyleSheet.flatten(screen.getByTestId('local-page').props.style).backgroundColor).toBeUndefined();
});
it('uses actual inner width for two columns, retains the odd cell width/order and never remounts polls on resize', async () => {
 Object.defineProperty(Platform,'OS',{configurable:true,value:'web'});
 Dimensions.set({window:{width:2000,height:900,scale:1,fontScale:1},screen:{width:2000,height:900,scale:1,fontScale:1}});
 mockGames.push(...['one','two','three'].map(id=>({id,home_team:`Fixture ${id}`,away_team:'Fixture visitor',home_school:'',away_school:'',status:'scheduled',sport:'Basketball'})));
 await render(<LocalTab/>);
 const area=screen.getByTestId('local-panel-area');
 const cell=(id:string)=>{let node=screen.getByTestId(id,{includeHiddenElements:true}).parent;while(node&&!StyleSheet.flatten(node.props.style)?.width)node=node.parent;return StyleSheet.flatten(node?.props.style);};
 expect(cell('game-fixture-one').width).toBe('100%');
 await fireEvent(area,'layout',{nativeEvent:{layout:{width:899,height:800}}});
 expect(cell('game-fixture-one').width).toBe('100%');
 const mounts=mockPollMount.mock.calls.length;
 await fireEvent(area,'layout',{nativeEvent:{layout:{width:900,height:800}}});
 for(const id of ['one','two','three']) expect(cell(`game-fixture-${id}`).width).toBe(444);
 expect(within(screen.getByTestId('local-game-grid')).getAllByTestId(/game-fixture/).map(node=>node.props.testID)).toEqual(['game-fixture-one','game-fixture-two','game-fixture-three']);
 await fireEvent.press(screen.getByRole('tab',{name:'Polls'}));
 expect(cell('poll-fixture-westlake-lone-peak').width).toBe(444);
 expect(within(screen.getByTestId('local-poll-grid')).getAllByTestId(/poll-fixture/).map(node=>node.props.testID)).toEqual(['poll-fixture-westlake-lone-peak','poll-fixture-game-one','poll-fixture-game-two','poll-fixture-game-three']);
 await fireEvent(area,'layout',{nativeEvent:{layout:{width:1088,height:800}}});
 expect(cell('poll-fixture-game-three').width).toBe(538);
 expect(mockPollMount).toHaveBeenCalledTimes(mounts);
 await act(async()=>Dimensions.set({window:{width:2000,height:900,scale:1,fontScale:2},screen:{width:2000,height:900,scale:1,fontScale:2}}));
 expect(cell('poll-fixture-game-one').width).toBe('100%');
 expect(mockPollMount).toHaveBeenCalledTimes(mounts);
});
it('keeps native cards full width even when a wide inner area is measured', async () => {
 Object.defineProperty(Platform,'OS',{configurable:true,value:'ios'});
 await render(<LocalTab/>); await fireEvent.press(screen.getByRole('tab',{name:'Polls'}));
 await fireEvent(screen.getByTestId('local-panel-area'),'layout',{nativeEvent:{layout:{width:1088,height:800}}});
 let cell=screen.getByTestId('poll-fixture-westlake-lone-peak').parent;
 while(cell&&!StyleSheet.flatten(cell.props.style)?.width) cell=cell.parent;
 expect(StyleSheet.flatten(cell?.props.style).width).toBe('100%');
});
it('keeps Games/Polls/Boosters visible and places sponsorship only in Boosters',async()=>{
 await render(<LocalTab/>);
 expect(screen.getByRole('tab',{name:'Games'})).toBeTruthy();
 await fireEvent.press(screen.getByRole('tab',{name:'Polls'}));
 expect(screen.getByRole('tab',{name:'Polls',selected:true})).toBeTruthy();
 expect(screen.queryByText('Fixture Community Sponsor')).toBeNull();
 expect(screen.queryByLabelText('+ Become a Team Sponsor')).toBeNull();
 await fireEvent.press(screen.getByRole('tab',{name:'Boosters'}));
 expect(screen.getByText('Fixture Community Sponsor')).toBeTruthy();
 expect(screen.getByLabelText('+ Become a Team Sponsor')).toBeTruthy();
});

it('opens Boosters when selecting a sponsor from search',async()=>{
 await render(<LocalTab/>);
 expect(screen.queryByRole('button',{name:'Select searched sponsor'})).toBeNull();
 await fireEvent(screen.getByLabelText('Search players, schools, or sponsors'), 'focus');
 await fireEvent.press(screen.getByRole('button',{name:'Select searched sponsor'}));
 expect(screen.queryByRole('button',{name:'Select searched sponsor'})).toBeNull();
 expect(screen.getByRole('tab',{name:'Boosters',selected:true})).toBeTruthy();
 expect(screen.getByText('Fixture Community Sponsor')).toBeTruthy();
});

it('keeps the sponsor action available with the Aura leaderboard disabled', async () => {
 mockLive.layouts.topBoosters=false; mockSponsors=[];
 await render(<LocalTab/>);
 await fireEvent.press(screen.getByRole('tab',{name:'Boosters'}));
 expect(screen.getByLabelText('+ Become a Team Sponsor')).toBeTruthy();
 expect(screen.queryByText('Aura rank fixture')).toBeNull();
});

it('keeps existing sponsors reachable with the sponsor action and Aura leaderboard disabled', async () => {
 mockLive.layouts.topBoosters=false; mockLive.layouts.sponsorshipModal=false;
 await render(<LocalTab/>);
 await fireEvent.press(screen.getByRole('tab',{name:'Boosters'}));
 expect(screen.getByText('Fixture Community Sponsor')).toBeTruthy();
 expect(screen.queryByLabelText('+ Become a Team Sponsor')).toBeNull();
 expect(screen.queryByText('Aura rank fixture')).toBeNull();
});

it('omits Boosters when all of its existing sources and actions are unavailable', async () => {
 mockLive.layouts.topBoosters=false; mockLive.layouts.sponsorshipModal=false; mockSponsors=[];
 await render(<LocalTab/>);
 expect(screen.queryByRole('tab',{name:'Boosters'})).toBeNull();
});

it('preserves published custom hub labels and their existing navigation destinations', async () => {
 mockLive.copy.localMatchesLabel='Tonight’s games'; mockLive.copy.localPollsLabel='School cheers'; mockLive.copy.localBoostersLabel='Our community';
 await render(<LocalTab/>);
 expect(screen.getByRole('tab',{name:'Tonight’s games',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole('tab',{name:'Our community'}));
 expect(screen.getByRole('tab',{name:'Our community',selected:true})).toBeTruthy();
 expect(screen.getByText('Fixture Community Sponsor')).toBeTruthy();
});

it('uses the shared section heading and one Local hub track', async () => {
  await render(<LocalTab/>);
  const heading = StyleSheet.flatten(screen.getByRole('header', { name: 'Live matchups' }).props.style);
  expect(heading.fontFamily).toBe(FONT.displayBold);
  expect(heading.borderLeftWidth).toBeUndefined();
  // The hub track is the Games tab's parent (a plain View tablist is not a queryable accessible element).
  expect(StyleSheet.flatten(screen.getByRole('tab', { name: 'Games' }).parent!.props.style).backgroundColor).toBe(FOCAL.mistJade);
});

// UX-19 follow-up M6/M8: single-line search keeps 14pt without a lineHeight (iOS clipping); headings sit 12pt above / 6pt below.
it('keeps the search input free of lineHeight and spaces the heading 12/6', async () => {
  await render(<LocalTab/>);
  const input = StyleSheet.flatten(screen.getByLabelText('Search players, schools, or sponsors').props.style);
  expect(input.fontSize).toBe(14);
  expect(input.lineHeight).toBeUndefined();
  expect(StyleSheet.flatten(screen.getByRole('header', { name: 'Live matchups' }).props.style)).toMatchObject({ marginTop: 4, marginBottom: -2 });
});

it('opens regular Silver/Gold/Platinum details directly from their rail card',async()=>{mockSponsors=['silver','gold','platinum'].map(tier=>({...mockSponsor,id:`fixture-${tier}`,business_name:`Fixture ${tier}`,tier}));await render(<LocalTab/>);await fireEvent.press(screen.getByRole('tab',{name:'Boosters'}));for(const tier of ['silver','gold','platinum']){await fireEvent.press(screen.getByRole('button',{name:new RegExp(`Fixture ${tier},`)}));expect(screen.getByText(`Fixture ${tier} details`)).toBeTruthy();await fireEvent.press(screen.getByRole('button',{name:'Close fixture booster'}));}});
it('opens searched regular details and reuses the selected school poll filter',async()=>{await render(<LocalTab/>);await fireEvent(screen.getByLabelText('Search players, schools, or sponsors'),'focus');await fireEvent.press(screen.getByRole('button',{name:'Select searched sponsor'}));expect(screen.getByText('Fixture Community Sponsor details')).toBeTruthy();await fireEvent.press(screen.getByRole('button',{name:'Fixture school polls'}));expect(screen.getByRole('tab',{name:'Polls',selected:true})).toBeTruthy();});
it('invalidates an open detail when its row is removed or Local is paused',async()=>{const result=await render(<LocalTab/>);await fireEvent.press(screen.getByRole('tab',{name:'Boosters'}));await fireEvent.press(screen.getByRole('button',{name:/Fixture Community Sponsor,/}));mockSponsors=[];await result.rerender(<LocalTab/>);expect(screen.queryByTestId('selected-booster')).toBeNull();mockLive.tabs.local=false;await result.rerender(<LocalTab/>);expect(screen.queryByTestId('selected-booster')).toBeNull();});

it('opens an older active shared listing outside the newest24 rail',async()=>{const id='30000000-0000-4000-8000-000000000009';mockParams={booster:id};jest.mocked(fetchSponsorshipForAction).mockResolvedValue({...mockSponsor,id,business_name:'Older active business',tier:'silver',amount_cents:0,aura_points:0});await render(<LocalTab/>);expect(await screen.findByText('Older active business details')).toBeTruthy();expect(fetchSponsorshipForAction).toHaveBeenCalledWith(id,expect.objectContaining({userId:'viewer'}));});
it('opens a searched active listing outside the rail without guessing a sponsor by name',async()=>{mockSearchId='30000000-0000-4000-8000-000000000010';jest.mocked(fetchSponsorshipForAction).mockResolvedValue({...mockSponsor,id:mockSearchId,business_name:'Searched older business',tier:'gold',amount_cents:0,aura_points:0});await render(<LocalTab/>);await fireEvent(screen.getByLabelText('Search players, schools, or sponsors'),'focus');await fireEvent.press(screen.getByRole('button',{name:'Select searched sponsor'}));expect(await screen.findByText('Searched older business details')).toBeTruthy();});
it('distinguishes a failed entry read from a missing listing and exposes exact-ID retry',async()=>{mockParams={booster:'30000000-0000-4000-8000-000000000011'};jest.mocked(fetchSponsorshipForAction).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(null);await render(<LocalTab/>);await fireEvent.press(await screen.findByRole('button',{name:'Retry booster'}));expect(await screen.findByText(/listing is unavailable/)).toBeTruthy();expect(jest.mocked(fetchSponsorshipForAction).mock.calls.map(call=>call[0])).toEqual([mockParams.booster,mockParams.booster]);});

it('shows recovery instead of silently losing an entry after same-view actor expiry',async()=>{let finish!:(row:any)=>void;mockParams={booster:'30000000-0000-4000-8000-000000000013'};jest.mocked(fetchSponsorshipForAction).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));await render(<LocalTab/>);expect(screen.getByText('Loading booster…')).toBeTruthy();mockSessionCurrent=false;await act(()=>finish(null));expect(await screen.findByText(/session changed/)).toBeTruthy();expect(screen.queryByText('Loading booster…')).toBeNull();});

it('cannot reuse an old Retry after the account changes and clears entry recovery',async()=>{mockParams={booster:'30000000-0000-4000-8000-000000000014'};jest.mocked(fetchSponsorshipForAction).mockRejectedValue(new Error('network'));const result=await render(<LocalTab/>);await screen.findByRole('button',{name:'Retry booster'});const retry=mockLocalActions.get('Retry booster')!;mockViewer='viewer-b';mockParams={};await result.rerender(<LocalTab/>);expect(screen.queryByRole('button',{name:'Retry booster'})).toBeNull();await act(()=>retry());expect(fetchSponsorshipForAction).toHaveBeenCalledTimes(1);});
it('cannot reuse an old Retry for a newer listing request',async()=>{mockParams={booster:'30000000-0000-4000-8000-000000000014'};jest.mocked(fetchSponsorshipForAction).mockRejectedValue(new Error('network'));const result=await render(<LocalTab/>);await screen.findByRole('button',{name:'Retry booster'});const retry=mockLocalActions.get('Retry booster')!;mockParams={booster:'30000000-0000-4000-8000-000000000015'};await result.rerender(<LocalTab/>);await screen.findByRole('button',{name:'Retry booster'});await act(()=>retry());expect(fetchSponsorshipForAction).toHaveBeenCalledTimes(2);});

it('settles the pending entry even when an expired session receives another shared ID',async()=>{let finish!:(row:any)=>void;mockParams={booster:'30000000-0000-4000-8000-000000000017'};jest.mocked(fetchSponsorshipForAction).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));const result=await render(<LocalTab/>);expect(screen.getByText('Loading booster…')).toBeTruthy();mockSessionCurrent=false;mockParams={booster:'30000000-0000-4000-8000-000000000018'};await result.rerender(<LocalTab/>);await act(()=>finish(null));expect(screen.queryByText('Loading booster…')).toBeNull();expect(await screen.findByText(/session changed/)).toBeTruthy();expect(fetchSponsorshipForAction).toHaveBeenCalledTimes(1);});
