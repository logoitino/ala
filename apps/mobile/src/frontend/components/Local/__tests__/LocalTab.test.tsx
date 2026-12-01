/** Compact Local routing keeps sponsors in Boosters and preserves school/region discovery. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions, Platform, StyleSheet } from 'react-native';
const originalOS = Platform.OS;
const originalDimensions = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const mockGames: Array<any> = [];
const mockPollMount = jest.fn();
import { FONT } from '@/theme/fonts';
import { FOCAL } from '@/theme/motion';
import LocalTab from '../../../../../app/(tabs)/local/index';
import { cloneAppRuntime, DEFAULT_APP_RUNTIME } from '@/lib/runtime';
let mockLive = cloneAppRuntime(DEFAULT_APP_RUNTIME);
const mockSponsor = { id:'fixture-sponsor', business_name:'Fixture Community Sponsor', logo_url:'', school_team:'North Valley High School', tier:'silver', status:'active' };
let mockSponsors = [mockSponsor];
beforeEach(() => { mockLive=cloneAppRuntime(DEFAULT_APP_RUNTIME); mockSponsors=[mockSponsor]; mockGames.length=0; mockPollMount.mockClear(); });
afterEach(async () => { await cleanup(); Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS }); Dimensions.set(originalDimensions); });
jest.mock('@expo/vector-icons/Ionicons',()=> 'Ionicons');
jest.mock('expo-router',()=>({useRouter:()=>({push:jest.fn()}), useLocalSearchParams:()=>({}),usePathname:()=>'/local'}));
jest.mock('@/context/AppRuntimeContext',()=>({useAppRuntime:()=>({live:mockLive})}));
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
 return {SearchResultsOverlay:({onSelectBooster}:any)=><Pressable accessibilityRole="button" accessibilityLabel="Select searched sponsor" onPress={()=>onSelectBooster('fixture-sponsor')}><Text>Fixture search result</Text></Pressable>};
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
