/** UX-34 proves real hero/photo-viewer sharing, not a mocked Picker forwarding claim; no photo-library or upload actions. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ProfileHeroAvatar } from '../ProfileHeroAvatar';
import * as ImagePicker from 'expo-image-picker';
const mockGuard=()=>true;
jest.mock('@/context/AuthContext',()=>({useAuth:()=>({user:{id:'fixture-viewer'},isGuest:false,isSessionCurrent:mockGuard,refreshProfile:jest.fn()})}));
jest.mock('@/context/SoftWallContext',()=>({useSoftWall:()=>({requireAuth:jest.fn()})}));
jest.mock('@/services/MediaUploadService',()=>({uploadAvatar:jest.fn()}));
jest.mock('@/services/OfflineQueue',()=>({offlineQueue:{captureActor:()=>null}}));
jest.mock('@/services/TelemetryManager',()=>({telemetry:{trackFeature:jest.fn()}}));
jest.mock('@/hooks/useReduceMotion',()=>({useReduceMotion:()=>true}));
jest.mock('@/lib/haptics',()=>({impactPress:jest.fn()}));
jest.mock('expo-image-picker',()=>({MediaTypeOptions:{Images:'Images'},requestMediaLibraryPermissionsAsync:jest.fn(),launchImageLibraryAsync:jest.fn()}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:jest.requireActual('react-native').View}));
beforeEach(()=>jest.clearAllMocks());
describe.each([false,true])('shared real hero photo popup, compact=%s',compact=>{
 it.each([false,true])('uses the same permitted viewer for community/athlete=%s',async athlete=>{
  await render(<ProfileHeroAvatar compact={compact} athlete={athlete} name="Fixture Account" auraPoints={0} previewAvatar avatarUrl="https://image.invalid/profile.jpg"/>);
  await fireEvent.press(screen.getByRole('button',{name:'View Fixture Account’s profile photo'}));
  expect(screen.getByRole('image',{name:'Fixture Account’s profile photo'}).props.source).toEqual({uri:'https://image.invalid/profile.jpg'});
  expect(screen.getByTestId('profile-photo-stage')).toBeTruthy();expect(screen.queryByRole('button',{name:'Change profile photo'})).toBeNull();
  await fireEvent.press(screen.getByRole('button',{name:'Close profile photo'}));expect(screen.queryByRole('image',{name:'Fixture Account’s profile photo'})).toBeNull();
  expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
 });
 it('keeps caller-denied preview and initials noninteractive',async()=>{
  const view=await render(<ProfileHeroAvatar compact={compact} name="Fixture Account" auraPoints={0} avatarUrl="https://image.invalid/profile.jpg"/>);
  expect(screen.queryByRole('button',{name:'View Fixture Account’s profile photo'})).toBeNull();
  await view.rerender(<ProfileHeroAvatar compact={compact} name="Fixture Account" auraPoints={0} previewAvatar avatarUrl={null}/>);
  expect(screen.queryByRole('button',{name:'View Fixture Account’s profile photo'})).toBeNull();expect(screen.getByText('FA')).toBeTruthy();
 });
});
