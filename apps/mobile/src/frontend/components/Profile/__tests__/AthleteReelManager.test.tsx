/**
 * Integration checks retained callbacks, removed clips, account epochs and confirmed same-owner receipts without backend writes.
 * `AthleteReelManager` (UX-05c): photo stories are public only, so a long-press never opens the Vault /
 * Flash Unlock sheet for one (the database would reject the change); a video still opens it.
 * UPLOAD-STUDIO-01: the uploader also gets Edit description from the same long-press, photo stories included;
 * tagged athletes who did not upload the post never see it.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { AthleteReelManager, PHOTO_STORY_PUBLIC_TOAST } from '@/components/Profile/AthleteReelManager';
import { VAULT_MOVE_TO_VAULT } from '@/data/exclusive';
import type { HighlightClip } from '@/data/highlights';

const mockToast = jest.fn();
const mockToggle = jest.fn();
const mockSaveCaption = jest.fn();
let mockAuth: unknown = null;
let mockEditorSave: ((value: string) => Promise<void>) | undefined;
let mockStartEdit: (() => void) | undefined;
jest.mock('@/components/Reels/PostDescriptionEditor',()=>{
 const actual=jest.requireActual('@/components/Reels/PostDescriptionEditor');
 return {PostDescriptionEditor:(props:{onSave:(value:string)=>Promise<void>})=>{mockEditorSave=props.onSave;return <actual.PostDescriptionEditor {...props}/>;}};
});
jest.mock('@/components/UI/AnimatedButton',()=>{
 const actual=jest.requireActual('@/components/UI/AnimatedButton');
 return {AnimatedButton:(props:{accessibilityLabel?:string;onPress?:()=>void})=>{if(props.accessibilityLabel==='Edit description')mockStartEdit=props.onPress;return <actual.AnimatedButton {...props}/>;}};
});

jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
jest.mock('expo-blur', () => {
  const { View } = jest.requireActual('react-native');
  return { BlurView: View, BlurTargetView: View };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Medium: 'medium' } }));
jest.mock('@/hooks/useSheetFrame', () => ({ useSheetFrame: () => ({ dock: {}, card: {} }) }));
jest.mock('@/components/UI/MenuChrome', () => ({ MenuBackdrop: () => null }));
jest.mock('@/context/AppRuntimeContext', () => ({
  useAppRuntime: () => ({ live: { catalog: { exclusiveDollars: 5 }, buttons: { vault: true, flashUnlock: true } } }),
}));
jest.mock('@/context/CelebrationContext', () => ({ useOptionalCelebration: () => ({ showToast: mockToast }) }));
jest.mock('@/lib/crew', () => ({ setReelFlashUnlock: jest.fn() }));
jest.mock('@/lib/reels', () => ({
  toggleReelVaultStatus: (...args: unknown[]) => mockToggle(...args),
  isReelUuid: jest.requireActual('@/lib/reels').isReelUuid,
}));
jest.mock('@/context/AuthContext', () => ({ useOptionalAuth: () => mockAuth }));
jest.mock('@/lib/postCaptions', () => ({ saveReelDescription: (...args: unknown[]) => mockSaveCaption(...args) }));
jest.mock('@expo/vector-icons/Ionicons', () => 'Ionicons');
jest.mock('@/services/TelemetryManager', () => ({ telemetry: { track: jest.fn() } }));
jest.mock('@/components/Profile/TaggedReelGrid', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    TaggedReelGrid: ({ clips, onLongPressClip }: { clips: HighlightClip[]; onLongPressClip: (clip: HighlightClip) => void }) =>
      clips.map((clip) => (
        <Pressable key={clip.id} accessibilityLabel={`hold ${clip.id}`} onLongPress={() => onLongPressClip(clip)}>
          <Text>{clip.tag}</Text>
        </Pressable>
      )),
  };
});

const base = { athleteName: 'Sione', school: 'ALA', videoUrl: '' };
const story: HighlightClip = { ...base, id: 's1', tag: 'Service day', mediaType: 'photo_story', photoCount: 3 };
const video: HighlightClip = { ...base, id: 'v1', tag: 'Pick six', videoUrl: 'https://x/v.mp4' };

beforeEach(() => {
  mockToast.mockReset();
  mockToggle.mockReset();
  mockSaveCaption.mockReset();
  mockAuth = null; mockEditorSave = undefined; mockStartEdit = undefined;
});

const REEL_ID = '0b8f7a52-6c1e-4d5a-9a3b-2f1c4e5d6a7b';
const STORY_ID = '1c9e8b63-7d2f-4e6b-8b4c-3a2d5f6e7b8c';
const owner = { user: { id: 'user-1' }, profile: { id: 'profile-1', user_id: 'user-1', age_blocked_at: null }, isSessionCurrent: () => true };
const ownVideo: HighlightClip = { ...video, id: REEL_ID, uploadedBy: 'profile-1', editCaptionSource: 'Pick six' };
const ownStory: HighlightClip = { ...story, id: STORY_ID, uploadedBy: 'profile-1', editCaptionSource: 'Service day' };

describe('AthleteReelManager Edit description', () => {
  it('invalidates an open editor and retained save when its clip disappears, without revival on reappearance',async()=>{
    mockAuth=owner;const view=await render(<AthleteReelManager clips={[ownVideo]}/>);
    await fireEvent(screen.getByLabelText(`hold ${REEL_ID}`),'longPress');await fireEvent.press(screen.getByLabelText('Edit description'));
    const save=mockEditorSave!;await view.rerender(<AthleteReelManager clips={[]}/>);
    expect(screen.queryByLabelText('Post description')).toBeNull();await expect(save('Changed')).rejects.toThrow('no longer current');
    await view.rerender(<AthleteReelManager clips={[ownVideo]}/>);expect(screen.queryByLabelText('Post description')).toBeNull();expect(mockSaveCaption).not.toHaveBeenCalled();
  });
  it('refuses a retained Edit callback after account or clip changes',async()=>{
    mockAuth=owner;const view=await render(<AthleteReelManager clips={[ownVideo]}/>);
    await fireEvent(screen.getByLabelText(`hold ${REEL_ID}`),'longPress');const start=mockStartEdit!;
    await view.rerender(<AthleteReelManager clips={[]}/>);await act(async()=>start());expect(screen.queryByLabelText('Post description')).toBeNull();
    mockAuth={...owner,user:{id:'user-2'},profile:{...owner.profile,id:'profile-2',user_id:'user-2'}};
    await view.rerender(<AthleteReelManager clips={[ownVideo]}/>);await act(async()=>start());expect(screen.queryByLabelText('Post description')).toBeNull();
  });
  it('does not revive an editor across A→B→A or show a late success toast',async()=>{
    mockAuth=owner;let settle!:(value:string)=>void;mockSaveCaption.mockImplementation(()=>new Promise<string>(done=>{settle=done;}));
    const view=await render(<AthleteReelManager clips={[ownVideo]}/>);await fireEvent(screen.getByLabelText(`hold ${REEL_ID}`),'longPress');await fireEvent.press(screen.getByLabelText('Edit description'));
    let pending!:Promise<void>;await act(async()=>{pending=mockEditorSave!('Changed');});
    mockAuth={...owner,user:{id:'user-2'},profile:{...owner.profile,id:'profile-2',user_id:'user-2'}};await view.rerender(<AthleteReelManager clips={[ownVideo]}/>);
    mockAuth=owner;await view.rerender(<AthleteReelManager clips={[ownVideo]}/>);expect(screen.queryByLabelText('Post description')).toBeNull();
    await act(async()=>{settle('Changed');await pending;});expect(mockToast).not.toHaveBeenCalled();
  });
  it.each(['cancel','replace','remove-reappear'])('refuses the retained Edit callback after menu %s',async(mode)=>{
    mockAuth=owner;const view=await render(<AthleteReelManager clips={[ownVideo,ownStory]}/>);
    await fireEvent(screen.getByLabelText(`hold ${REEL_ID}`),'longPress');const start=mockStartEdit!;
    if(mode==='cancel')await fireEvent.press(screen.getByLabelText('Cancel vault options'));
    else if(mode==='replace')await fireEvent(screen.getByLabelText(`hold ${STORY_ID}`),'longPress');
    else {await view.rerender(<AthleteReelManager clips={[ownStory]}/>);await view.rerender(<AthleteReelManager clips={[ownVideo,ownStory]}/>);}
    await act(async()=>start());expect(screen.queryByLabelText('Post description')).toBeNull();expect(mockSaveCaption).not.toHaveBeenCalled();
  });
  it('allows a confirmed same-owner caption receipt during await but keeps the original comparison',async()=>{
    mockAuth=owner;let settle!:(value:string)=>void;mockSaveCaption.mockImplementation(()=>new Promise<string>(done=>{settle=done;}));
    const view=await render(<AthleteReelManager clips={[ownVideo]}/>);await fireEvent(screen.getByLabelText(`hold ${REEL_ID}`),'longPress');await fireEvent.press(screen.getByLabelText('Edit description'));
    let pending!:Promise<void>;await act(async()=>{pending=mockEditorSave!('Changed');});
    await view.rerender(<AthleteReelManager clips={[{...ownVideo,editCaptionSource:'Changed',tag:'Changed'}]}/>);
    await act(async()=>{settle('Changed');await pending;});expect(mockSaveCaption.mock.calls[0][2]).toBe('Pick six');expect(mockToast).toHaveBeenCalledWith('Description updated ⚡');
  });
  it('lets the uploader edit a video caption from the long-press sheet', async () => {
    mockAuth = owner;
    mockSaveCaption.mockResolvedValue('Pick six!!');
    await render(<AthleteReelManager clips={[ownVideo]} />);
    await fireEvent(screen.getByLabelText(`hold ${REEL_ID}`), 'longPress');
    await fireEvent.press(screen.getByLabelText('Edit description'));
    expect(screen.queryByText('Content placement')).toBeNull();
    const input = screen.getByLabelText('Post description');
    await fireEvent.changeText(input, 'Pick six!!');
    await fireEvent.press(screen.getByLabelText('Save description'));
    await waitFor(() => expect(mockSaveCaption).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1', profileId: 'profile-1' }), REEL_ID, 'Pick six', 'Pick six!!'));
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith('Description updated ⚡'));
  });

  it('opens a photo story for editing only, never offering Vault', async () => {
    mockAuth = owner;
    await render(<AthleteReelManager clips={[ownStory]} />);
    await fireEvent(screen.getByLabelText(`hold ${STORY_ID}`), 'longPress');
    expect(screen.getByText('Your post')).toBeTruthy();
    expect(screen.getByLabelText('Edit description')).toBeTruthy();
    expect(screen.queryByLabelText(VAULT_MOVE_TO_VAULT)).toBeNull();
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('hides Edit description from a tagged athlete who did not upload the post', async () => {
    mockAuth = { ...owner, profile: { ...owner.profile, id: 'someone-else' } };
    await render(<AthleteReelManager clips={[ownVideo, ownStory]} />);
    await fireEvent(screen.getByLabelText(`hold ${STORY_ID}`), 'longPress');
    expect(mockToast).toHaveBeenCalledWith(PHOTO_STORY_PUBLIC_TOAST);
    await fireEvent(screen.getByLabelText(`hold ${REEL_ID}`), 'longPress');
    expect(screen.getByText('Content placement')).toBeTruthy();
    expect(screen.queryByLabelText('Edit description')).toBeNull();
  });
});

describe('AthleteReelManager Vault options', () => {
  it('does not offer Vault for a photo story and explains why', async () => {
    await render(<AthleteReelManager clips={[story, video]} />);
    await fireEvent(screen.getByLabelText('hold s1'), 'longPress');
    expect(screen.queryByText('Content placement')).toBeNull();
    expect(mockToast).toHaveBeenCalledWith(PHOTO_STORY_PUBLIC_TOAST);
    expect(mockToggle).not.toHaveBeenCalled();
  });

  it('does not announce a Vault change when the write was denied', async () => {
    const changed = jest.fn();
    mockToggle.mockRejectedValue(new Error('Denied'));
    await render(<AthleteReelManager clips={[video]} onVaultChange={changed} />);
    await fireEvent(screen.getByLabelText('hold v1'), 'longPress');
    await fireEvent.press(screen.getByLabelText(VAULT_MOVE_TO_VAULT));
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith('Denied'));
    expect(changed).not.toHaveBeenCalled();
  });
  it('still opens the Vault sheet for a video', async () => {
    await render(<AthleteReelManager clips={[story, video]} />);
    await fireEvent(screen.getByLabelText('hold v1'), 'longPress');
    expect(screen.getByText('Content placement')).toBeTruthy();
    expect(mockToast).not.toHaveBeenCalled();
  });
});
