/** A mixed own-profile gallery never borrows the profile athlete for an untagged or differently tagged post. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ReelViewModal } from '@/components/Reels/ReelViewModal';
import type { HighlightClip } from '@/data/highlights';
import type { Player } from '@/data/players';

const mockRequireAuth = jest.fn();
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: mockRequireAuth }) }));
jest.mock('@/lib/reels', () => ({ readHiddenReelIds: async () => [] }));
jest.mock('@/hooks/useStoryPhotos', () => ({ adjacentStoryClips: () => [], prefetchStoryPhotos: jest.fn() }));
jest.mock('@/components/TipSheetModal', () => ({ MaloTipModal: () => null }));
jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  return Object.defineProperty(Object.create(actual), 'FlatList', { value: ({ data, renderItem }: { data: HighlightClip[]; renderItem: (args: unknown) => React.ReactNode }) =>
    data.map((item, index) => <actual.View key={item.id}>{renderItem({ item, index })}</actual.View>) });
});
jest.mock('@/components/Reels/ReelPage', () => ({ ReelPage: ({ children, clip, player, onTip }: { children: React.ReactNode; clip: HighlightClip; player: Player | null; onTip?: () => void }) => {
  const { Text } = require('react-native');
  return <><Text>{`Page ${clip.id}: ${player?.id ?? 'none'}; giving ${Boolean(onTip)}`}</Text>{children}</>;
} }));
jest.mock('@/components/Reels/ReelCard', () => ({ ReelCard: ({ clip, player, onTip }: { clip: HighlightClip; player: Player | null; onTip?: () => void }) => {
  const { Text, Pressable } = require('react-native');
  return <><Text>{`Card ${clip.id}: ${player?.id ?? 'none'}`}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Try giving ${clip.id}`} onPress={() => onTip?.()} /></>;
} }));
const player = { id: 'profile-athlete', name: 'Profile athlete' } as Player;
const clips = [
  { id: 'own-tag', playerId: player.id },
  { id: 'other-tag', playerId: 'other-athlete' },
  { id: 'untagged', playerId: null },
].map(item => ({ ...item, athleteName: 'Test athlete', school: '', tag: 'Test', videoUrl: 'https://video.test/test.mp4' })) as HighlightClip[];

beforeEach(() => mockRequireAuth.mockClear());
it('retains matching athlete actions while keeping unmatched cards and pages unassigned', async () => {
  await render(<ReelViewModal clips={clips} player={player} initialClipId="own-tag" onClose={jest.fn()} />, {
    wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, bottom: 0, right: 0 } }}>{children}</SafeAreaProvider>,
  });
  await fireEvent(screen.getByTestId('profile-reel-viewport'), 'layout', { nativeEvent: { layout: { height: 700, width: 390 } } });
  expect(screen.getByText('Card own-tag: profile-athlete')).toBeTruthy();
  expect(screen.getByText('Page own-tag: profile-athlete; giving true')).toBeTruthy();
  for (const id of ['other-tag', 'untagged']) {
    expect(screen.getByText(`Card ${id}: none`)).toBeTruthy();
    expect(screen.getByText(`Page ${id}: none; giving false`)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: `Try giving ${id}` }));
  }
  expect(mockRequireAuth).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Try giving own-tag' }));
  expect(mockRequireAuth).toHaveBeenCalledWith(expect.objectContaining({ athleteId: player.id }));
});
