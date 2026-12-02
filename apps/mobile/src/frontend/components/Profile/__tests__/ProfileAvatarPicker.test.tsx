/** Viewer-photo tests guard against route/photo swaps exposing a previously opened image. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { ProfileAvatarPicker } from '../ProfileAvatarPicker';
import { AVATAR_PICKER_LABEL } from '@/data/media';
import { uploadAvatar } from '@/services/MediaUploadService';

let mockUser = 'owner-a';
let mockGuard = () => true;
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isGuest: false, user: { id: mockUser }, isSessionCurrent: mockGuard, refreshProfile: jest.fn() }) }));
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: jest.fn() }) }));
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
beforeEach(() => { jest.clearAllMocks(); mockUser = 'owner-a'; mockGuard = () => true; });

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
