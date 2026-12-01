/**
 * Profile photo circle with the owner's camera-roll picker. The stored `profiles.avatar_url` (legacy full URL or
 * `sb:` reference, SCALE-02) and a just-picked local photo both display through `mediaUri` from lib/media; a blank or
 * unreadable value shows the initials placeholder. Own and public previews reuse exactly the displayed image; owner editing is a separate action.
 * @sideEffects `expo-image-picker`; Storage `avatars` upload via `uploadAvatar`; `refreshProfile`.
 */
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { colors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useSoftWall } from '@/context/SoftWallContext';
import { AVATAR_PICKER_LABEL, AVATAR_UPLOADING } from '@/data/media';
import { mediaUri } from '@/lib/media';
import { offlineQueue } from '@/services/OfflineQueue';
import { uploadAvatar } from '@/services/MediaUploadService';
import { telemetry } from '@/services/TelemetryManager';
import { FOCAL } from '@/theme/motion';
import { TYPE, figtree } from '@/theme/fonts';

const AVATAR_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ImagePicker.MediaTypeOptions.Images,
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.85,
};

type ProfileAvatarPickerProps = {
  uri?: string | null;
  editable?: boolean;
  /** Preview the already-visible image; editable owners get a separate Change photo action. */
  previewName?: string;
  size?: number;
  children?: ReactNode;
  onUploaded?: (url: string) => void;
};

/**
 * @purpose Camera-roll 1:1 crop for the Profile hero. Uploads to Storage `avatars` and stamps `profiles.avatar_url`.
 * @param uri Stored avatar value (full URL or `sb:` reference).
 * @param editable Own hub only — guests hit Soft-Wall first.
 * @param children Initials / crest overlay when there is no photo yet.
 * @sideEffects `expo-image-picker`; Storage `avatars`; `profiles` UPDATE; `refreshProfile`.
 */
export function ProfileAvatarPicker({
  uri,
  editable = false,
  previewName,
  size = 132,
  children,
  onUploaded,
}: ProfileAvatarPickerProps) {
  const { user, isGuest, isSessionCurrent, refreshProfile } = useAuth();
  const { requireAuth } = useSoftWall();
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // Scope local images and pending callbacks during render: an effect reset alone permits a stale photo frame.
  const lifetime = useRef({ userId: user?.id, uri, previewName, editable, guard: isSessionCurrent });
  if (lifetime.current.userId !== user?.id || lifetime.current.uri !== uri || lifetime.current.previewName !== previewName
    || lifetime.current.editable !== editable || lifetime.current.guard !== isSessionCurrent) {
    lifetime.current = { userId: user?.id, uri, previewName, editable, guard: isSessionCurrent };
  }
  const scope = lifetime.current;
  const current = () => mounted.current && lifetime.current === scope && (isSessionCurrent?.() ?? true);
  const [busyScope, setBusyScope] = useState<typeof scope | null>(null);
  const [localImage, setLocalImage] = useState<{ scope: typeof scope; uri: string } | null>(null);
  const [failedImage, setFailedImage] = useState<{ scope: typeof scope; uri: string } | null>(null);
  const [preview, setPreview] = useState<{ scope: typeof scope; uri: string } | null>(null);
  const [editRequest, setEditRequest] = useState<typeof scope | null>(null);
  const busy = busyScope === scope;
  const shown = mediaUri(localImage?.scope === scope ? localImage.uri : uri);
  const failed = failedImage?.scope === scope && failedImage.uri === shown;
  const previewable = !!previewName && !!shown && !failed && current();
  const closePreview = () => { if (current()) setPreview(null); };
  useEffect(() => { setPreview(null); setLocalImage(null); setFailedImage(null); setEditRequest(null); setBusyScope(null); }, [scope]);

  const pick = async () => {
    if (!editable || busy || !current()) return;
    if (isGuest || !user?.id || user.is_anonymous) { requireAuth({ kind: 'signin', resume: () => undefined }); return; }
    setBusyScope(scope);
    try {
      // Capture before permission/picker awaits; UI lifetime alone cannot bind Storage/profile credentials.
      const origin = offlineQueue.captureActor(user.id);
      if (!origin) throw new Error('Your account changed. Reopen this action.');
      const actor = { userId: origin.userId, isCurrent: () => origin.isCurrent() && current() };
      if (!actor.isCurrent()) throw new Error('Your account changed. Reopen this action.');
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!actor.isCurrent()) return;
      if (!permission.granted) { Alert.alert('Permission needed', 'Allow photo library access to set your profile photo.'); return; }
      const result = await ImagePicker.launchImageLibraryAsync(AVATAR_OPTIONS);
      if (!actor.isCurrent() || result.canceled || !result.assets[0]) return;
      setLocalImage({ scope, uri: result.assets[0].uri });
      const stored = await uploadAvatar(result.assets[0].uri, undefined, actor);
      if (!actor.isCurrent()) { if (current()) setLocalImage(null); return; }
      // A confirmed save survives an unrelated profile-refresh failure; never invite a duplicate upload.
      let refreshFailed = false;
      try { await refreshProfile(); } catch { refreshFailed = true; }
      if (!actor.isCurrent()) { if (current()) setLocalImage(null); return; }
      telemetry.trackFeature('profile_avatar', 'profile');
      setLocalImage({ scope, uri: stored });
      onUploaded?.(stored);
      if (refreshFailed) Alert.alert('Photo saved', 'Your photo was saved, but your profile could not refresh. Reopen your profile to load it.');
    } catch (caught) {
      if (current()) {
        setLocalImage(null);
        Alert.alert('Could not save photo', caught instanceof Error ? caught.message : 'Try another square crop from Camera Roll.');
      }
    } finally { if (current()) setBusyScope(null); }
  };
  const launchQueuedEdit = () => {
    if (editRequest !== scope || preview?.scope === scope || !current()) return;
    setEditRequest(null);
    void pick();
  };
  // UIKit dismissal is asynchronous even without animation; retain its host until onDismiss acknowledges it.
  // RN 0.88 implements onDismiss only on iOS. Android/web remove the hidden host during the committed render.
  useEffect(() => {
    if (Platform.OS !== 'ios') launchQueuedEdit();
  }, [editRequest, preview, scope]);

  const radius = size / 2;
  const frame = [styles.hit, { width: size, height: size, borderRadius: radius }];
  const photo = shown && !failed ? (
    <Image source={{ uri: shown }} onError={() => { if (current()) { setFailedImage({ scope, uri: shown }); setPreview(null); } }}
      style={[styles.photo, { width: size, height: size, borderRadius: radius }]} />
  ) : <View style={[styles.fallback, { width: size, height: size, borderRadius: radius }]}>{children}</View>;
  const action = previewable ? () => { if (current() && shown) setPreview({ scope, uri: shown }); } : editable ? () => void pick() : null;
  const avatar = action ? (
    <Pressable accessibilityRole="button" accessibilityLabel={previewable ? `View ${previewName}’s profile photo` : AVATAR_PICKER_LABEL}
      accessibilityHint={previewable ? 'Opens a larger profile photo' : undefined}
      accessibilityState={{ disabled: busy, busy }} disabled={busy} haptic="selection" onPress={action} style={frame}>
      {photo}
      {editable ? <View style={styles.badge} pointerEvents="none"><Text style={styles.badgeLabel}>{busy ? '…' : '📷'}</Text></View> : null}
      {busy ? <View style={[StyleSheet.absoluteFill, styles.busy]} accessibilityLabel={AVATAR_UPLOADING}><ActivityIndicator color={FOCAL.neonJade} /></View> : null}
    </Pressable>
  ) : <View style={frame}>{photo}</View>;
  const openPreview = Boolean(preview?.scope === scope && preview.uri === shown && previewName && current());
  const keepForEdit = editRequest === scope && current();
  return <>
    {avatar}
    {openPreview || keepForEdit ? (
      <Modal testID="profile-photo-preview" visible={openPreview} animationType="none" presentationStyle="fullScreen" onRequestClose={closePreview} onDismiss={launchQueuedEdit}>
        <SafeAreaView style={styles.preview} accessibilityViewIsModal accessibilityElementsHidden={!openPreview} importantForAccessibility={openPreview ? 'yes' : 'no-hide-descendants'}>
          <View style={styles.previewHeader}>
            <Text accessibilityRole="header" numberOfLines={2} style={styles.previewTitle}>{previewName}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close profile photo" onPress={closePreview} style={styles.previewClose}>
              <Text style={styles.previewCloseText}>Close</Text>
            </Pressable>
          </View>
          <Image accessible accessibilityRole="image" accessibilityLabel={`${previewName}’s profile photo`}
            source={{ uri: shown }} resizeMode="contain" style={styles.previewImage}
            onError={() => { if (current() && shown) { setFailedImage({ scope, uri: shown }); setPreview(null); } }} />
          {editable ? <Pressable accessibilityRole="button" accessibilityLabel={AVATAR_PICKER_LABEL}
            onPress={() => { if (current()) { setPreview(null); setEditRequest(scope); } }} style={styles.previewChange}>
            <Text style={styles.previewCloseText}>Change photo</Text>
          </Pressable> : null}
        </SafeAreaView>
      </Modal>
    ) : null}
  </>;
}

const styles = StyleSheet.create({
  hit: {
    overflow: 'hidden',
  },
  photo: {
    backgroundColor: colors.photoPlaceholder,
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: FOCAL.neonJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: {
    fontSize: 14,
  },
  busy: {
    backgroundColor: 'rgba(15,20,22,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { flex: 1, backgroundColor: FOCAL.ink, paddingHorizontal: 12 },
  previewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 8 },
  previewTitle: { color: colors.onVideo, ...TYPE.section, ...figtree('700'), flexShrink: 1 },
  previewClose: { minWidth: 44, minHeight: 44, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center' },
  previewCloseText: { color: colors.onVideo, ...TYPE.button, ...figtree('700') },
  previewImage: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  previewChange: { minHeight: 44, paddingHorizontal: 16, paddingVertical: 10, marginVertical: 8, alignSelf: 'center', borderRadius: 12, backgroundColor: FOCAL.jadeInk },
});
