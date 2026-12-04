/** UX-36 verifies Riding stays Flex and Crew/Squad retain exact graph directions in bounded profile groups. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { TEAMMATES_BADGE } from '@/data/crew';
import { useRef } from 'react';
import * as Motion from 'react-native-reanimated';
let mockReduced = false;
jest.mock('@/hooks/useReduceMotion',()=>({useReduceMotion:()=>mockReduced}));
import { ProfileStatRow } from '@/components/Profile/ProfileStatRow';

const mockToggle = jest.fn();
const mockRequireAuth = jest.fn((intent: { resume: () => void }) => intent.resume());
let mockCrew = { crew_count: 3, squad_count: 1, following: false, mutual: false, busy: false, toggle: mockToggle };
let mockRealCrew = false, mockUser: string | null = null;
let mockGuard = () => true;
const mockFetch = jest.fn(), mockSet = jest.fn();
let mockProfile: { player_id: string | null } = { player_id: null };

jest.mock('@/hooks/useProfileFollow',()=>({useProfileFollow:()=>({followersCount:2,followingCount:3,following:false,followersCapped:false,followingCapped:false,loading:false,busy:false,error:null,refresh:jest.fn(),toggle:jest.fn()})}));
jest.mock('@/hooks/useCrew', () => ({ useCrew: (id: string) => mockRealCrew ? jest.requireActual('@/hooks/useCrew').useCrew(id) : mockCrew }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ profile: mockProfile, user: mockUser ? { id: mockUser } : null, isSessionCurrent: mockGuard }) }));
jest.mock('@/context/AppRuntimeContext', () => ({ useAppRuntime: () => ({ live: jest.requireActual('@/lib/runtime').DEFAULT_APP_RUNTIME }) }));
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: mockRequireAuth }) }));

jest.mock('@/lib/crew', () => ({ fetchCrewGraph: (...args: unknown[]) => mockFetch(...args), setCrewFollow: (...args: unknown[]) => mockSet(...args) }));
jest.mock('@/services/OfflineQueue', () => ({ offlineQueue: { captureActor: () => { const owner = mockUser, guard = mockGuard; return owner ? { userId: owner, isCurrent: () => mockUser === owner && mockGuard === guard } : null; } } }));
jest.mock('@/lib/offlineActor', () => ({ createOfflineActorClient: async () => ({}) }));
jest.mock('../ProfileCrewSheet', () => { const { Text } = jest.requireActual('react-native'); return { ProfileCrewSheet: (props: { visible: boolean; initialDirection: string; subject: { athleteId?: string; profileId?: string } }) => props.visible ? <Text>{`Crew sheet ${props.initialDirection} ${props.subject.profileId ?? props.subject.athleteId}`}</Text> : null }; });
const player = { id: 'p1', name: 'Mele' } as never;

beforeEach(() => {
  jest.clearAllMocks(); mockReduced=false;
  mockCrew = { crew_count: 3, squad_count: 1, following: false, mutual: false, busy: false, toggle: mockToggle };
  mockProfile = { player_id: null };
  mockRealCrew = false; mockUser = null; mockGuard = () => true;
  mockRequireAuth.mockImplementation(intent => intent.resume());
  mockFetch.mockResolvedValue({ crew_count: 3, squad_count: 1, following: false, mutual: false });
  mockSet.mockResolvedValue({ crew_count: 4, squad_count: 1, following: true, mutual: false });
});

afterEach(()=>jest.restoreAllMocks());
it.each([false,true])('does not animate hidden compact teammate decoration, reduced=%s, while preserving Crew',async reduced=>{
 mockReduced=reduced;mockCrew={...mockCrew,mutual:true,following:true};const repeat=jest.spyOn(Motion,'withRepeat');
 const values:Array<{value:number}>=[];jest.spyOn(Motion,'useSharedValue').mockImplementation(((initial:number)=>{const ref=useRef({value:initial});if(!values.includes(ref.current))values.push(ref.current);return ref.current;})as typeof Motion.useSharedValue);
 await render(<ProfileStatRow player={player} sekiCount={14} flexCount={16} showCrew/>);
 expect(repeat).not.toHaveBeenCalled();const badge=screen.getByRole('button',{name:TEAMMATES_BADGE});
 await fireEvent.press(badge);expect(mockRequireAuth).toHaveBeenCalledWith(expect.objectContaining({kind:'crew',athleteId:'p1'}));expect(mockToggle).toHaveBeenCalledTimes(1);
 expect(screen.getByLabelText('14 Seki')).toBeTruthy();
});
it('keeps Riding as Flex reactions distinct from the real Crew/Squad counts',async()=>{
 mockUser='A';await render(<ProfileStatRow player={player} sekiCount={14} flexCount={16} showCrew community subjectProfileId="fan-profile" name="Mele"/>);
 expect(screen.getByLabelText('16 riding with Mele')).toBeTruthy();expect(screen.getByText('Riding')).toBeTruthy();
 expect(within(screen.getByLabelText('View Mele’s Crew')).getByText('2')).toBeTruthy();
 expect(within(screen.getByLabelText('View Mele’s Squad')).getByText('3')).toBeTruthy();expect(screen.queryByText('Following')).toBeNull();
 const stat=screen.getByLabelText('14 Seki');const strip=stat.parent?.parent;
 expect(StyleSheet.flatten(strip?.props.style)).toMatchObject({flexWrap:'wrap',maxWidth:720,justifyContent:'flex-start'});
});
it('keeps the legacy community Crew shortcut on its existing outgoing direction',async()=>{
 mockUser='A';await render(<ProfileStatRow player={player} sekiCount={0} flexCount={0} showCrew community/>);
 await fireEvent.press(screen.getByLabelText('View your Crew'));expect(screen.getByText('Crew sheet following undefined')).toBeTruthy();
});
describe('ProfileStatRow (compact)', () => {
  it('reads each count once and puts Join last with a 44pt touch target', async () => {
    await render(<ProfileStatRow player={player} sekiCount={14} flexCount={16} showCrew />);
    for (const label of ['14 Seki', '16 riding with Mele']) expect(screen.getByLabelText(label)).toBeTruthy();
    const join = screen.getByRole('button', { name: 'Join Crew ⚡' });
    const box = StyleSheet.flatten(join.props.style);
    const slop = join.props.hitSlop ?? 0;
    expect((box.width ?? 0) + 2 * (typeof slop === 'number' ? slop : 0)).toBeGreaterThanOrEqual(44);
    await fireEvent.press(join);
    expect(mockRequireAuth).toHaveBeenCalledWith(expect.objectContaining({ kind: 'crew', athleteId: 'p1' }));
    expect(mockToggle).toHaveBeenCalledTimes(1);
  });

  it('never offers Join on your own profile', async () => {
    mockProfile = { player_id: 'p1' };
    await render(<ProfileStatRow player={player} sekiCount={0} flexCount={0} showCrew />);
    expect(screen.queryByRole('button', { name: 'Join Crew ⚡' })).toBeNull();
  });

  it('opens the correct list from counts without joining or leaving', async () => {
    mockUser = 'A';
    await render(<ProfileStatRow player={player} sekiCount={0} flexCount={0} showCrew />);
    await fireEvent.press(screen.getByRole('button', { name: 'View Mele’s Crew' }));
    expect(screen.getByText('Crew sheet followers p1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'View Mele’s Squad' }));
    expect(screen.getByText('Crew sheet following p1')).toBeTruthy();
    expect(mockToggle).not.toHaveBeenCalled();
  });

  it('uses the fan account for Crew instead of a favorite athlete', async () => {
    mockUser = 'A';
    await render(<ProfileStatRow player={player} sekiCount={0} flexCount={0} showCrew community subjectProfileId="fan-profile" />);
    await fireEvent.press(screen.getByRole('button', { name: 'View Mele’s Crew' }));
    expect(screen.getByText('Crew sheet followers fan-profile')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Join Crew ⚡' })).toBeNull();
  });
});

it('resumes a still-mounted guest Join exactly once with the newly signed-in owner', async () => {
 mockRealCrew = true;
 let resume!: () => void;
 mockRequireAuth.mockImplementation(intent => { resume = intent.resume; });
 const view = await render(<ProfileStatRow player={player} sekiCount={0} flexCount={0} showCrew />);
 await waitFor(() => expect(mockFetch).toHaveBeenCalled());
 await fireEvent.press(screen.getByRole('button', { name: 'Join Crew ⚡' }));
 mockUser = 'A'; mockGuard = () => true;
 await view.rerender(<ProfileStatRow player={player} sekiCount={0} flexCount={0} showCrew />);
 await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
 await act(async () => { resume(); });
 expect(mockSet).toHaveBeenCalledWith('p1', 'A', true, expect.objectContaining({ userId: 'A' }));
 await act(async () => { resume(); });
 expect(mockSet).toHaveBeenCalledTimes(1);
});
