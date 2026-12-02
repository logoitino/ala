/** Own profile menu preserves account actions and gives every signed-in role a root private-quiz history route. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Player, ReelWithPlayer } from '@/types/database';
import Profile from '../profile';
let mockGuest = false;
let mockRole = 'parent';
let mockOwner = 'auth';
let mockHydratedOwner: string | undefined;
let mockPlayerId: string | null = null;
let mockRosterPlayers: Player[] = [];
const mockFetchProfileReels = jest.fn();
const mockClipReadProps = jest.fn();
const mockLibraryTarget = jest.fn();
const mockFooterProps = jest.fn();
const mockFilmerRender = jest.fn((_props: unknown) => null);
const mockOpenUpload = jest.fn();
let mockUploadListener: ((reel: ReelWithPlayer) => void) | null = null;
const mockSubscribeUploaded = jest.fn((listener: (reel: ReelWithPlayer) => void) => { mockUploadListener = listener; return () => { if (mockUploadListener === listener) mockUploadListener = null; }; });
let mockSessionGuard = () => true;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useIsFocused: () => true, useFocusEffect: (callback: () => void) => { const { useEffect } = require('react'); useEffect(callback, [callback]); } }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockOwner }, profile: { id: `profile-${mockHydratedOwner ?? mockOwner}`, user_id: mockHydratedOwner ?? mockOwner, full_name: 'Owner', player_id: mockPlayerId }, role: mockRole, roles: [mockRole], activeRole: mockRole, isGuest: mockGuest, isAthlete: Boolean(mockPlayerId), isAdmin: false, signOut: jest.fn(), isSessionCurrent: mockSessionGuard }) }));
jest.mock('@/lib/athleteSports', () => ({ fetchAthleteSports: async () => null }));
jest.mock('@/context/AppRuntimeContext', () => ({ useAppRuntime: () => ({ live: jest.requireActual('@/lib/runtime').DEFAULT_APP_RUNTIME }) }));
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: jest.fn() }) }));
jest.mock('@/context/UploadSheetContext', () => ({ useOptionalUploadSheet: () => ({ subscribeUploaded: mockSubscribeUploaded, openUpload: mockOpenUpload }) }));
jest.mock('@/components/Effects/ScrollFx', () => ({ ScrollFxParallax: ({ children }: { children: React.ReactNode }) => children, ScrollFxScrollView: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/TabScreen', () => ({ TabScreen: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/Profile/AthleteProfileView', () => ({ AthleteProfileView: ({ headerRight, clips, clipRead, highlightsFooter, vaultLibraryProfileId }: { headerRight: React.ReactNode; vaultLibraryProfileId?: string; clips: { id: string }[]; highlightsFooter?: ReactNode; clipRead?: { loading: boolean; error: string | null; retry: () => void } }) => {
  const { Text, Pressable } = require('react-native'); mockClipReadProps(clipRead); mockLibraryTarget(vaultLibraryProfileId); mockFooterProps(highlightsFooter); return <>{headerRight}<Text>{`Clips: ${clips.map(clip => clip.id).join(',')}`}</Text>{clipRead?.error ? <><Text>{clipRead.error}</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry profile Highlights" onPress={clipRead.retry} /></> : null}</>;
} }));
// Menu animation/modal and unrelated editors are independent of the route's actual menu construction.
jest.mock('@/components/Profile/ProfileMenuSheet', () => ({ ProfileMenuSheet: ({ visible, items }: { visible: boolean; items: { id: string; label: string; onPress: () => void }[] }) => {
  const { Pressable, Text, View } = require('react-native');
  return visible ? <View>{items.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} onPress={item.onPress}><Text>{item.label}</Text></Pressable>)}</View> : null;
} }));
jest.mock('@/components/Filmers/FilmerCard', () => ({ FilmerCard: (props: unknown) => mockFilmerRender(props) }));
jest.mock('@/components/Profile/EditProfileModal', () => ({ EditProfileModal: () => null }));
jest.mock('@/components/Profile/PayoutSetupCard', () => ({ PayoutSetupCard: () => null }));
jest.mock('@/components/Profile/RoleSwitcherModal', () => ({ RoleSwitcherModal: () => null }));
jest.mock('@/components/Profile/VerifyAthleteModal', () => ({ CLAIM_VERIFY_CTA: 'Verify Athlete', VerifyAthleteModal: () => null }));
jest.mock('@/components/Profile/PrivacySettingsSheet', () => ({ PrivacySettingsSheet: () => null }));
// Notification settings have their own owner, source and UI fixtures.
jest.mock('@/components/Profile/NotificationSettingsSheet', () => ({ NotificationSettingsSheet: () => null }));
jest.mock('@/components/Profile/HighlightsFeedSettingsSheet', () => ({ HighlightsFeedSettingsSheet: () => null }));
jest.mock('@/hooks/useFeedPrefs', () => ({
  useFeedPrefs: () => ({
    prefs: { sports: [], schools: [], categoryPref: 'all', personalizationOn: true },
    available: false,
    loading: false,
    error: null,
    promptOpen: false,
    implicit: null,
    refresh: jest.fn(),
    save: jest.fn(),
    skipPrompt: jest.fn(),
    setPersonalizationOn: jest.fn(),
    signedIn: true,
  }),
}));
jest.mock('@/components/Feedback/SuggestionSheet', () => ({ SuggestionSheet: () => null }));
jest.mock('@/components/Legal/LegalModal', () => ({ LegalModal: () => null }));
jest.mock('@/hooks/useRoster', () => ({ useRoster: () => ({ players: mockRosterPlayers, applyBackerCount: jest.fn(), applyVaultLocked: jest.fn() }) }));
jest.mock('@/hooks/useFilmerStats', () => ({ useFilmerStats: () => ({ stats: null }) }));
jest.mock('@/hooks/useAthleteStats', () => ({ useAthleteStats: () => ({ stats: {}, loading: false }) }));
jest.mock('@/hooks/useAthleteSubscription', () => ({ useAthleteSubscription: () => ({ subscribed: false, grant: jest.fn() }) }));
jest.mock('@/hooks/useTipCheckout', () => ({ useTipCheckout: () => ({ startCheckout: jest.fn(), busy: false }), readMaloDroppedCount: async () => 0 }));
jest.mock('@/hooks/useCheerPoll', () => ({ countStoredCheerVotes: async () => 0 }));
jest.mock('@/hooks/useSurfaceUsage', () => ({ useSurfaceUsage: () => ({ onScroll: jest.fn(), trackFeature: jest.fn() }) }));
jest.mock('@/lib/teams', () => ({ readAthleteOnboarding: async () => null }));
jest.mock('@/lib/finance', () => ({ fetchRecentTips: async () => [] }));
jest.mock('@/lib/aura', () => ({ handleFromName: () => 'owner', resolveAuraPoints: () => 0, subscribePlayerAura: () => () => {} }));
jest.mock('@/lib/reels', () => ({ fetchReelsForPlayer: (...args: unknown[]) => mockFetchProfileReels(...args), fetchReelsForProfile: (...args: unknown[]) => mockFetchProfileReels(...args), sortClipsNewestFirst: (rows: unknown[]) => rows,
  playerFromReel: jest.requireActual('@/lib/reels').playerFromReel, reelToClip: jest.requireActual('@/lib/reels').reelToClip }));
beforeEach(() => { mockClipReadProps.mockClear(); mockUploadListener = null; mockSubscribeUploaded.mockClear(); mockFetchProfileReels.mockReset(); mockFetchProfileReels.mockResolvedValue([]); mockOwner = 'auth'; mockHydratedOwner = undefined; mockPlayerId = null; mockRosterPlayers = []; mockSessionGuard = () => true; mockFetchProfileReels.mockReset().mockResolvedValue([]); });
it('supplies only the current hydrated owner profile as the Vault library target',async()=>{
 mockGuest=false;mockRole='fan';mockOwner='owner-a';mockHydratedOwner=undefined;mockLibraryTarget.mockClear();
 const view=await render(<Profile/>,{wrapper:({children})=><SafeAreaProvider initialMetrics={{frame:{x:0,y:0,width:390,height:844},insets:{top:0,left:0,bottom:0,right:0}}}>{children}</SafeAreaProvider>});await act(async()=>{});
 expect(mockLibraryTarget).toHaveBeenLastCalledWith('profile-owner-a');mockOwner='owner-b';mockHydratedOwner='owner-a';await view.rerender(<Profile/>);expect(mockLibraryTarget).toHaveBeenLastCalledWith(undefined);
});
it('passes the unchanged own Filmer card to Highlights rather than mounting it outside the shared view', async () => {
  mockGuest = false; mockRole = 'fan'; mockFooterProps.mockClear(); mockFilmerRender.mockClear();
  await render(<Profile />, { wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider> });
  const footer = mockFooterProps.mock.calls.at(-1)?.[0] as ReactElement<{ stats: unknown; own: boolean; onFilm: unknown }>;
  expect(footer).toBeTruthy(); expect(footer.props).toMatchObject({ stats: null, own: true, onFilm: mockOpenUpload });
  expect(mockFilmerRender).not.toHaveBeenCalled();
});

it.each(['fan', 'athlete', 'parent', 'operator', 'booster', 'sponsor', 'admin'])('%s keeps private history accessible even without an active weekly invitation', async role => {
  mockRole = role; mockGuest = false; mockPush.mockClear();
  await render(<Profile />, { wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider> });
  await fireEvent.press(screen.getByRole('button', { name: 'Open account settings' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Sport Quiz & private history' }));
  expect(mockPush).toHaveBeenCalledWith('/sport-quiz');
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Account Capability' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Fan Zone' }));
  expect(mockPush).toHaveBeenCalledWith('/fan-zone');
});
it('does not give guest accounts a private history shortcut', async () => {
  mockGuest = true;
  await render(<Profile />, { wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider> }); await fireEvent.press(screen.getByRole('button', { name: 'Open account settings' }));
  expect(screen.queryByRole('button', { name: 'Sport Quiz & private history' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Fan Zone' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
});

it('clears own Highlights immediately after account/subject changes and ignores a late previous fetch', async () => {
  const a = { id: 'athlete-a', name: 'Ana', jersey_number: 1, school_name: '', position: '', height: '', backer_count: 0 };
  const b = { ...a, id: 'athlete-b', name: 'Bea' };
  mockRosterPlayers = [a, b]; mockPlayerId = a.id; mockGuest = false; mockRole = 'athlete';
  mockFetchProfileReels.mockResolvedValueOnce([{ id: 'clip-a', player_id: a.id, players: a, video_url: 'a.mp4' } as ReelWithPlayer]);
  const view = await render(<Profile />, { wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider> }); await act(async () => {});
  expect(screen.getByText('Clips: clip-a')).toBeTruthy();
  let resolve!: (rows: ReelWithPlayer[]) => void;
  mockFetchProfileReels.mockReturnValueOnce(new Promise<ReelWithPlayer[]>(done => { resolve = done; }));
  mockOwner = 'owner-b'; mockPlayerId = b.id;
  await view.rerender(<Profile />);
  expect(screen.getByText('Clips: ')).toBeTruthy();
  await act(async () => resolve([{ id: 'clip-b', player_id: b.id, players: b, video_url: 'b.mp4' } as ReelWithPlayer]));
  expect(screen.getByText('Clips: clip-b')).toBeTruthy();
});

/** A fan has no athlete tag, but still owns the post uploaded through their Profile. */
it('loads an ordinary account upload without requiring an athlete identity', async () => {
  mockGuest = false; mockRole = 'fan'; mockPlayerId = null; mockOwner = 'fan-owner';
  mockFetchProfileReels.mockResolvedValueOnce([{ id: 'own-upload', player_id: null, uploaded_by: `profile-${mockOwner}`, video_url: 'own.mp4' }]);
  await render(<Profile />, { wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider> });
  await act(async () => {});
  expect(mockFetchProfileReels).toHaveBeenCalledWith('profile-fan-owner', undefined, expect.objectContaining({ userId: 'fan-owner' }));
  expect(screen.getByText('Clips: own-upload')).toBeTruthy();
});

it('refreshes confirmed profile posts after an upload without letting an older read overwrite them', async () => {
  mockGuest = false; mockRole = 'fan'; mockPlayerId = null; mockOwner = 'fan-owner';
  let finishOld!: (rows: ReelWithPlayer[]) => void;
  mockFetchProfileReels.mockReturnValueOnce(new Promise<ReelWithPlayer[]>(resolve => { finishOld = resolve; }));
  await render(<Profile />, { wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider> });
  mockFetchProfileReels.mockResolvedValueOnce([{ id: 'new-upload', player_id: null, uploaded_by: `profile-${mockOwner}`, video_url: 'new.mp4' }]);
  await act(async () => { mockUploadListener?.({ id: 'new-upload', uploaded_by: `profile-${mockOwner}` } as ReelWithPlayer); });
  expect(screen.getByText('Clips: new-upload')).toBeTruthy();
  await act(async () => finishOld([]));
  expect(screen.getByText('Clips: new-upload')).toBeTruthy();
  const calls = mockFetchProfileReels.mock.calls.length;
  await act(async () => { mockUploadListener?.({ id: 'other-upload', uploaded_by: 'someone-else' } as ReelWithPlayer); });
  expect(mockFetchProfileReels).toHaveBeenCalledTimes(calls);
});

it('masks the outgoing hydrated profile and rejects its delayed posts during an account switch', async () => {
  mockGuest = false; mockRole = 'fan'; mockPlayerId = null; mockOwner = 'owner-a';
  let finishA!: (rows: ReelWithPlayer[]) => void;
  mockFetchProfileReels.mockReturnValueOnce(new Promise<ReelWithPlayer[]>(resolve => { finishA = resolve; }));
  const wrapper = ({ children }: { children: React.ReactNode }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider>;
  const view = await render(<Profile />, { wrapper });
  mockOwner = 'owner-b'; mockHydratedOwner = 'owner-a';
  await view.rerender(<Profile />);
  expect(mockFetchProfileReels).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Clips: ')).toBeTruthy();
  mockFetchProfileReels.mockResolvedValueOnce([{ id: 'b-upload', player_id: null, uploaded_by: 'profile-owner-b', video_url: 'b.mp4' }]);
  mockHydratedOwner = 'owner-b';
  await view.rerender(<Profile />);
  await act(async () => {});
  expect(screen.getByText('Clips: b-upload')).toBeTruthy();
  await act(async () => finishA([{ id: 'a-upload', player_id: null, uploaded_by: 'profile-owner-a', video_url: 'a.mp4' } as ReelWithPlayer]));
  expect(screen.getByText('Clips: b-upload')).toBeTruthy();
});

it('distinguishes a current failed profile read from empty posts and recovers through Retry', async () => {
  mockGuest = false; mockRole = 'fan'; mockOwner = 'fan-owner'; mockPlayerId = null;
  mockFetchProfileReels.mockRejectedValueOnce(new Error('Denied'));
  await render(<Profile />, { wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider> });
  await act(async () => {});
  expect(screen.getByText('Could not load your Highlights. Try again.')).toBeTruthy();
  mockFetchProfileReels.mockResolvedValueOnce([{ id: 'recovered', player_id: null, uploaded_by: 'profile-fan-owner', video_url: 'v.mp4' }]);
  await fireEvent.press(screen.getByRole('button', { name: 'Retry profile Highlights' }));
  await act(async () => {});
  expect(screen.getByText('Clips: recovered')).toBeTruthy();
  expect(screen.queryByText('Could not load your Highlights. Try again.')).toBeNull();
});

it('ignores a retained Retry callback from the outgoing profile', async () => {
  mockGuest = false; mockRole = 'fan'; mockOwner = 'owner-a'; mockPlayerId = null;
  mockFetchProfileReels.mockRejectedValueOnce(new Error('Offline'));
  const view = await render(<Profile />, { wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider> });
  await act(async () => {});
  const oldRetry = mockClipReadProps.mock.calls.at(-1)?.[0]?.retry;
  expect(oldRetry).toEqual(expect.any(Function));
  mockOwner = 'owner-b';
  await view.rerender(<Profile />);
  await act(async () => {});
  const calls = mockFetchProfileReels.mock.calls.length;
  await act(async () => oldRetry());
  expect(mockFetchProfileReels).toHaveBeenCalledTimes(calls);
});
