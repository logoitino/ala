/** GUEST-ACCESS-01 preview has a real last step, retry, legal access and no fourth free clip. Playback is mocked, not device acceptance. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { FOCAL } from '@/theme/motion';
import { GuestHighlightsPreview } from '@/components/Auth/GuestHighlightsPreview';
const mockRead=jest.fn(),mockRequire=jest.fn(),mockPause=jest.fn(),mockPlay=jest.fn();
jest.mock('@/lib/guestPreview',()=>({fetchGuestHighlightPreview:()=>mockRead()}));
jest.mock('@/context/SoftWallContext',()=>({useSoftWall:()=>({requireAuth:mockRequire})}));
jest.mock('@/components/UI/BrandMark',()=>({BrandMark:()=>null}));
jest.mock('@/components/Legal/LegalModal',()=>({LegalModal:()=>{const {Text}=require('react-native');return <Text>Guest legal information</Text>;}}));
jest.mock('expo-video',()=>({useVideoPlayer:()=>({pause:mockPause,play:mockPlay}),VideoView:'VideoView'}));
jest.mock('expo-router',()=>({useFocusEffect:(cb:()=>unknown)=>require('react').useEffect(cb,[])}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
const clips=Array.from({length:3},(_,i)=>({id:'clip'+i,video_url:'https://example.invalid/'+i,title:'Preview '+i,created_at:'2026-11-25'}));
beforeEach(()=>{jest.clearAllMocks();mockRead.mockResolvedValue(clips);});
it('only three preview steps are available, then the account action',async()=>{await render(<GuestHighlightsPreview />);await waitFor(()=>expect(screen.getByText('Highlight 1 of 3')).toBeTruthy());await fireEvent.press(screen.getByRole('button',{name:'Next preview Highlight'}));await fireEvent.press(screen.getByRole('button',{name:'Next preview Highlight'}));expect(screen.getByText('Highlight 3 of 3')).toBeTruthy();expect(screen.queryByRole('button',{name:'Next preview Highlight'})).toBeNull();await fireEvent.press(screen.getByRole('button',{name:'Continue with an account'}));expect(mockRequire).toHaveBeenCalledWith(expect.objectContaining({kind:'browse'}));});
it('failed preview gives retry without opening another source',async()=>{mockRead.mockRejectedValueOnce(new Error('missing source'));await render(<GuestHighlightsPreview />);await waitFor(()=>expect(screen.getByRole('alert')).toBeTruthy());await fireEvent.press(screen.getByRole('button',{name:'Retry Highlights preview'}));await waitFor(()=>expect(screen.getByText('Highlight 1 of 3')).toBeTruthy());expect(mockRead).toHaveBeenCalledTimes(2);});
it('legal notices are accessible before account creation',async()=>{await render(<GuestHighlightsPreview />);await fireEvent.press(screen.getByRole('button',{name:'Terms and privacy'}));expect(screen.getByText('Guest legal information')).toBeTruthy();expect(mockRequire).not.toHaveBeenCalled();});

/** Relative luminance for the actual opaque token pairs used by this screen. */
function luminance(hex: string) {
  const raw = hex.replace('#', '');
  const full = raw.length === 3 ? [...raw].map(part => part + part).join('') : raw;
  const values = [0, 2, 4].map(offset => parseInt(full.slice(offset, offset + 2), 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
it('UX-22 keeps preview copy readable on its actual surface and the Next label readable on neon', async () => {
  await render(<GuestHighlightsPreview />);
  await waitFor(() => expect(screen.getByText('Highlight 1 of 3')).toBeTruthy());
  const heading = screen.getByRole('header', { name: 'Your front-row preview' });
  let root = heading.parent;
  while (root && !StyleSheet.flatten(root.props.style)?.backgroundColor) root = root.parent;
  const background = StyleSheet.flatten(root?.props.style).backgroundColor;
  expect(background).toBe(FOCAL.videoBase);
  for (const text of [heading, screen.getByText('Watch a few Highlights. Join to explore athletes, teams and the community.'), screen.getByText('Terms and privacy')]) {
    expect(contrast(StyleSheet.flatten(text.props.style).color, background)).toBeGreaterThanOrEqual(4.5);
  }
  const next = screen.getByRole('button', { name: 'Next preview Highlight' });
  expect(contrast(StyleSheet.flatten(screen.getByText('Next Highlight').props.style).color, StyleSheet.flatten(next.props.style).backgroundColor)).toBeGreaterThanOrEqual(4.5);
  expect(StyleSheet.flatten(next.props.style).minHeight).toBeGreaterThanOrEqual(44);
  expect(screen.getByRole('button', { name: 'Previous preview Highlight' })).toBeDisabled();
});
it('UX-22 keeps empty preview distinct from an error and opens only the existing account flow', async () => {
  mockRead.mockResolvedValue([]);
  await render(<GuestHighlightsPreview />);
  await waitFor(() => expect(screen.getByText('No preview Highlights are available right now.')).toBeTruthy());
  expect(screen.queryByRole('button', { name: 'Retry Highlights preview' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in or create an account' }));
  expect(mockRequire).toHaveBeenCalledWith(expect.objectContaining({ kind: 'browse' }));
  expect(mockRead).toHaveBeenCalledTimes(1);
});
