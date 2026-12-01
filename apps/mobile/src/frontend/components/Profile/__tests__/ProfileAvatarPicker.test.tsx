/** Viewer-photo tests guard against route/photo swaps exposing a previously opened image. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { ProfileAvatarPicker } from '../ProfileAvatarPicker';
import { AVATAR_PICKER_LABEL } from '@/data/media';
import { uploadAvatar } from '@/services/MediaUploadService';

let mockUser = 'owner-a';
let mockGuard = () => true;
let mockOriginCurrent=true;
const mockRefresh=jest.fn();
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isGuest: false, user: { id: mockUser }, isSessionCurrent: mockGuard, refreshProfile: mockRefresh }) }));
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: jest.fn() }) }));
jest.mock('@/services/OfflineQueue', () => ({offlineQueue:{captureActor:(expected: string)=>{const userId=mockUser;return expected===userId?{userId,isCurrent:()=>mockOriginCurrent&&mockUser===userId}:null;}}}));
jest.mock('@/services/MediaUploadService', () => ({ uploadAvatar: jest.fn() }));
jest.mock('@/services/TelemetryManager', () => ({ telemetry: { trackFeature: jest.fn() } }));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  MediaTypeOptions: { Images: 'Images' },
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));

let mockDismiss: (() => void) | undefined;
let mockModalVisible: boolean | undefined;
// The test host records dismissal separately; React hiding must not stand in for UIKit's completion event.
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: (props: { visible?: boolean; onDismiss?: () => void; children?: React.ReactNode }) => {
    mockDismiss = props.onDismiss; mockModalVisible = props.visible;
    return props.visible ? <View>{props.children}</View> : null;
  } };
});
const publicPhoto = 'https://image.invalid/public-photo.jpg';
const openLabel = 'View Ana’s profile photo';
const closeLabel = 'Close profile photo';
beforeEach(() => { jest.clearAllMocks(); mockUser = 'owner-a'; mockGuard = () => true; mockOriginCurrent=true;mockRefresh.mockResolvedValue(undefined); });

it('views only the already displayed photo and returns to the profile on Close', async () => {
  await render(<ProfileAvatarPicker uri={publicPhoto} previewName="Ana" size={64} />);
  await fireEvent.press(screen.getByRole('button', { name: openLabel }));
  const image = screen.getByRole('image', { name: 'Ana’s profile photo' });
  expect(image.props.source).toEqual({ uri: publicPhoto });
  await fireEvent.press(screen.getByRole('button', { name: closeLabel }));
  expect(screen.queryByRole('image', { name: 'Ana’s profile photo' })).toBeNull();
  expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
});

it('closes the photo on subject change and does not offer a preview for initials', async () => {
  const view = await render(<ProfileAvatarPicker uri={publicPhoto} previewName="Ana" />);
  await fireEvent.press(screen.getByRole('button', { name: openLabel }));
  await view.rerender(<ProfileAvatarPicker uri={publicPhoto} previewName="Bea" />);
  expect(screen.queryByRole('button', { name: closeLabel })).toBeNull();
  expect(screen.getByRole('button', { name: 'View Bea’s profile photo' })).toBeTruthy();
  await view.rerender(<ProfileAvatarPicker uri={null} previewName="Bea"><Text>BE</Text></ProfileAvatarPicker>);
  expect(screen.getByText('BE')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'View Bea’s profile photo' })).toBeNull();
});

it('lets the owner view the photo and change it through a separate action', async () => {
  await render(<ProfileAvatarPicker editable uri={publicPhoto} previewName="Ana" />);
  await fireEvent.press(screen.getByRole('button', { name: openLabel }));
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  expect(screen.getByRole('image', { name: 'Ana’s profile photo' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Change profile photo' }));
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  expect(mockModalVisible).toBe(false);
  await act(async () => mockDismiss?.());
  await waitFor(() => expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('button', { name: closeLabel })).toBeNull();
});

it('closes the preview on an account switch even when the same photo remains', async () => {
  const view = await render(<ProfileAvatarPicker uri={publicPhoto} previewName="Ana" />);
  await fireEvent.press(screen.getByRole('button', { name: openLabel }));
  mockUser = 'owner-b'; mockGuard = () => true;
  await view.rerender(<ProfileAvatarPicker uri={publicPhoto} previewName="Ana" />);
  expect(screen.queryByRole('button', { name: closeLabel })).toBeNull();
});

it('keeps direct editing available when the owner has no photo', async () => {
  await render(<ProfileAvatarPicker editable uri={null} previewName="Ana"><Text>AN</Text></ProfileAvatarPicker>);
  expect(screen.getByRole('button', { name: AVATAR_PICKER_LABEL })).toBeTruthy();
});

 it('does not carry a picked photo or delayed upload callback into a replacement subject', async () => {
  let resolve!: (value: string) => void;
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///old-avatar.jpg' }] } as never);
  jest.mocked(uploadAvatar).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const uploaded = jest.fn();
  const view = await render(<ProfileAvatarPicker editable uri={null} previewName="Ana" onUploaded={uploaded} />);
  await fireEvent.press(screen.getByRole('button', { name: AVATAR_PICKER_LABEL }));
  await waitFor(() => expect(uploadAvatar).toHaveBeenCalledTimes(1));
  await view.rerender(<ProfileAvatarPicker editable uri={publicPhoto} previewName="Bea" onUploaded={uploaded} />);
  await fireEvent.press(screen.getByRole('button', { name: 'View Bea’s profile photo' }));
  expect(screen.getByRole('image', { name: 'Bea’s profile photo' }).props.source).toEqual({ uri: publicPhoto });
  await act(async () => resolve('https://image.invalid/old-saved-photo.jpg'));
  expect(uploaded).not.toHaveBeenCalled();
  expect(screen.getByRole('image', { name: 'Bea’s profile photo' }).props.source).toEqual({ uri: publicPhoto });
 });

it('ignores a queued native-dismiss callback after the account changes', async () => {
  const view = await render(<ProfileAvatarPicker editable uri={publicPhoto} previewName="Ana" />);
  await fireEvent.press(screen.getByRole('button', { name: openLabel }));
  await fireEvent.press(screen.getByRole('button', { name: AVATAR_PICKER_LABEL }));
  const dismiss = mockDismiss;
  mockUser = 'owner-b'; mockGuard = () => true;
  await view.rerender(<ProfileAvatarPicker editable uri={publicPhoto} previewName="Bea" />);
  await act(async () => dismiss?.());
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
});

it.each(['android', 'web'] as const)('starts owner editing after committed dismissal on %s without waiting for an iOS-only event', async (platform) => {
  const previous = Platform.OS;
  Object.defineProperty(Platform, 'OS', { configurable: true, value: platform });
  try {
    await render(<ProfileAvatarPicker editable uri={publicPhoto} previewName="Ana" />);
    await fireEvent.press(screen.getByRole('button', { name: openLabel }));
    await fireEvent.press(screen.getByRole('button', { name: AVATAR_PICKER_LABEL }));
    await waitFor(() => expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: closeLabel })).toBeNull();
  } finally { Object.defineProperty(Platform, 'OS', { configurable: true, value: previous }); }
});


it('passes the pre-picker origin actor into upload and invalidates it on replacement scope', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({canceled:false,assets:[{uri:'file:///a.jpg'}]} as never);
  jest.mocked(uploadAvatar).mockResolvedValueOnce('https://image.invalid/saved.jpg');
  const view=await render(<ProfileAvatarPicker editable uri={null} previewName="Ana" />);
  await fireEvent.press(screen.getByRole('button',{name:AVATAR_PICKER_LABEL}));
  await waitFor(()=>expect(uploadAvatar).toHaveBeenCalledTimes(1));
  const origin=jest.mocked(uploadAvatar).mock.calls[0][2];
  expect(origin?.userId).toBe('owner-a');expect(origin?.isCurrent()).toBe(true);
  mockUser='owner-b';mockGuard=()=>true;
  await view.rerender(<ProfileAvatarPicker editable uri={null} previewName="Bea" />);
  expect(origin?.isCurrent()).toBe(false);
});

it('does not open the picker for A after the account changes during permission reading', async () => {
  let resolve!:(value:{granted:boolean})=>void;
  jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockImplementationOnce(()=>new Promise(done=>{resolve=done;}) as never);
  const view=await render(<ProfileAvatarPicker editable uri={null} previewName="Ana" />);
  await fireEvent.press(screen.getByRole('button',{name:AVATAR_PICKER_LABEL}));
  mockUser='owner-b';mockGuard=()=>true;await view.rerender(<ProfileAvatarPicker editable uri={null} previewName="Bea" />);
  await act(async()=>resolve({granted:true}));
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();expect(uploadAvatar).not.toHaveBeenCalled();
});


it.each(['upload','refresh'] as const)('refuses actor-only expiry during %s without stale photo or telemetry publication',async stage=>{
 let resolve!:(value:string)=>void;const pending=new Promise<string>(done=>{resolve=done;});
 jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({canceled:false,assets:[{uri:'file:///a.jpg'}]} as never);
 jest.mocked(uploadAvatar).mockImplementationOnce(()=>stage==='upload'?pending:Promise.resolve('https://image.invalid/saved.jpg'));
 if(stage==='refresh')mockRefresh.mockReturnValueOnce(pending);
 const uploaded=jest.fn();await render(<ProfileAvatarPicker editable uri={null} previewName="Ana" onUploaded={uploaded}/>);
 await fireEvent.press(screen.getByRole('button',{name:AVATAR_PICKER_LABEL}));
 await waitFor(()=>expect(stage==='upload'?uploadAvatar:mockRefresh).toHaveBeenCalledTimes(1));
 mockOriginCurrent=false;await act(async()=>resolve('https://image.invalid/saved.jpg'));
 expect(uploaded).not.toHaveBeenCalled();expect(jest.requireMock('@/services/TelemetryManager').telemetry.trackFeature).not.toHaveBeenCalled();
 expect(screen.queryByRole('button',{name:'View Ana’s profile photo'})).toBeNull();
 expect(screen.getByRole('button',{name:AVATAR_PICKER_LABEL}).props.accessibilityState.busy).toBe(false);
});


it('retains a verified saved photo when profile refresh fails and explains the distinct refresh failure',async()=>{
 const alert=jest.spyOn(jest.requireActual('react-native').Alert,'alert').mockImplementation(()=>undefined);
 jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({canceled:false,assets:[{uri:'file:///a.jpg'}]} as never);
 jest.mocked(uploadAvatar).mockResolvedValueOnce('https://image.invalid/verified.jpg');mockRefresh.mockRejectedValueOnce(new Error('Refresh unavailable'));
 const uploaded=jest.fn();await render(<ProfileAvatarPicker editable uri={null} previewName="Ana" onUploaded={uploaded}/>);
 await fireEvent.press(screen.getByRole('button',{name:AVATAR_PICKER_LABEL}));await waitFor(()=>expect(uploaded).toHaveBeenCalledWith('https://image.invalid/verified.jpg'));
 await fireEvent.press(screen.getByRole('button',{name:'View Ana’s profile photo'}));
 expect(screen.getByRole('image',{name:'Ana’s profile photo'}).props.source).toEqual({uri:'https://image.invalid/verified.jpg'});
 expect(alert).toHaveBeenCalledWith('Photo saved',expect.stringContaining('could not refresh'));expect(alert).not.toHaveBeenCalledWith('Could not save photo',expect.anything());alert.mockRestore();
});
