/** UX-29 verifies runtime-aware desktop title/empty text over the shared canvas; playback and tablet width remain unchanged.
 * Desktop card feed: Lovable-outline center column on Expo web ≥820.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockDesktopMode = 'desktop';
jest.mock('@/hooks/useAppViewport', () => ({ useWebDesktopMode: () => mockDesktopMode }));
import { StyleSheet, View } from 'react-native';
import { FOCAL } from '@/theme/motion';
import { colors } from '@/constants/theme';
let mockTheme = { background: FOCAL.backgroundBase as string, text: FOCAL.ink as string };
function contrast(a: string, b: string) {
  const lum = (hex: string) => { const values = [1,3,5].map(i => { const v = parseInt(hex.slice(i,i+2),16)/255; return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4; }); return values[0]*0.2126+values[1]*0.7152+values[2]*0.0722; };
  const values = [lum(a),lum(b)].sort((x,y)=>x-y); return (values[1]+0.05)/(values[0]+0.05);
}
import { DesktopHighlightFeed } from '@/components/Reels/DesktopHighlightFeed';
import type { FeedReasonCode, HighlightClip } from '@/data/highlights';

jest.mock('@expo/vector-icons/Ionicons', () => 'Ionicons');

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/context/AppRuntimeContext', () => ({
  useAppRuntime: () => ({
    live: {
      tabs: { upload: true, beyond: true },
      copy: { homeEmpty: 'Quiet' },
      theme: mockTheme,
    },
  }),
}));

jest.mock('@/context/UploadSheetContext', () => ({
  useUploadSheet: () => ({ openUpload: jest.fn() }),
}));

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, isGuest: false }),
}));

jest.mock('@/context/SoftWallContext', () => ({
  useSoftWall: () => ({
    requireAuth: ({ resume }: { resume?: () => void }) => resume?.(),
  }),
}));

jest.mock('@/lib/reelVotes', () => ({
  loadReelVotes: async () => ({ seki: false, aura: false, flex: false }),
  markReelVote: async () => ({ seki: true, aura: false, flex: false }),
  clearReelVote: async () => ({ seki: false, aura: false, flex: false }),
}));

jest.mock('@/lib/reels', () => ({
  bumpReelHype: async (_id: string, _kind: string, current: { seki_count: number }) => ({
    ...current,
    seki_count: current.seki_count + 1,
  }),
  clearReelHype: async (_id: string, _kind: string, current: { seki_count: number }) => ({
    ...current,
    seki_count: Math.max(0, current.seki_count - 1),
  }),
}));

jest.mock('@/services/OfflineQueue', () => ({
  offlineQueue: {
    isOnline: async () => true,
    enqueue: async () => undefined,
  },
}));

jest.mock('@/services/TelemetryManager', () => ({
  telemetry: { trackFeature: jest.fn() },
}));

const modalProps: { onTipped?: (reelId: string, amountCents: number) => void; onHide?: (reelId: string) => void } =
  {};

jest.mock('@/components/Reels/ReelViewModal', () => ({
  ReelViewModal: (props: typeof modalProps & { initialClipId: string | null }) => {
    Object.assign(modalProps, props);
    return null;
  },
}));

jest.mock('@/components/TipSheetModal', () => ({
  MaloTipModal: () => null,
}));

const clip = (id: string, sport: string, name: string): HighlightClip => ({
  id,
  athleteName: name,
  school: 'Founding High',
  tag: `${name} play`,
  videoUrl: 'https://example.com/v.mp4',
  sport,
  sekiCount: 2,
});

const baseProps = () => ({
  feed: [
    { clip: clip('1', 'Volleyball', 'Malia'), player: null },
    { clip: clip('2', 'Football', 'Sione'), player: null },
  ],
  feedReasons: new Map<string, FeedReasonCode[]>([['1', ['crew', 'sport']]]),
  sportOptions: ['Volleyball', 'Football'],
  emptyCopy: 'Quiet',
  isGuest: false,
  refreshing: false,
  onRefresh: jest.fn(),
  tippedIds: new Set<string>(),
  tipPlayer: jest.fn(),
  onReelHypeChange: jest.fn(),
  tipTarget: null as null,
  onCloseTip: jest.fn(),
  playClipId: null as string | null,
  onPlayClip: jest.fn(),
  onClosePlay: jest.fn(),
  onHideClip: jest.fn(),
  onBacked: jest.fn(),
  onTipped: jest.fn(),
});

describe('DesktopHighlightFeed', () => {
  beforeEach(() => {
    mockDesktopMode = 'desktop';
    mockTheme = { background: FOCAL.backgroundBase, text: FOCAL.ink };
    Object.keys(modalProps).forEach((key) => {
      delete (modalProps as Record<string, unknown>)[key];
    });
  });

  it.each(['daylight', 'dark'])('matches the %s parent canvas and ink for desktop title and empty state', async mode => {
    if (mode === 'dark') mockTheme = { background: colors.videoSurface, text: colors.onVideo };
    await render(<View style={{ backgroundColor: mockTheme.background }}><DesktopHighlightFeed {...baseProps()} feed={[]} /></View>);
    expect(StyleSheet.flatten(screen.getByTestId('desktop-highlight-feed').props.style).backgroundColor).toBeUndefined();
    const title = screen.getByRole('header', { name: 'Highlights' });
    const empty = screen.getByRole('header', { name: 'Quiet' });
    expect(title.props['aria-level']).toBe(1); expect(empty.props['aria-level']).toBe(2);
    expect(StyleSheet.flatten(title.props.style).color).toBe(mockTheme.text);
    expect(StyleSheet.flatten(empty.props.style).color).toBe(mockTheme.text);
    let backdrop = empty.parent;
    while (backdrop && !StyleSheet.flatten(backdrop.props.style)?.backgroundColor) backdrop = backdrop.parent;
    expect(StyleSheet.flatten(backdrop?.props.style).backgroundColor).toBe(mockTheme.background);
    expect(contrast(StyleSheet.flatten(empty.props.style).color, StyleSheet.flatten(backdrop?.props.style).backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(screen.queryByLabelText('Share a clip')).toBeNull();
    expect(screen.queryByLabelText('Open Beyond the Game')).toBeNull();
  });
  it('keeps the exact empty message after filtering and hides it while refreshing', async () => {
    const props = baseProps();
    const view = await render(<DesktopHighlightFeed {...props} sportOptions={['Volleyball', 'Rugby']} />);
    await fireEvent.press(screen.getByTestId('desktop-feed-pill-Rugby'));
    expect(screen.getByRole('header', { name: 'Quiet' })).toBeTruthy();
    await view.rerender(<DesktopHighlightFeed {...props} sportOptions={['Volleyball', 'Rugby']} refreshing />);
    expect(screen.queryByText('Quiet')).toBeNull();
    expect(screen.getByRole('header', { name: 'Highlights' })).toBeTruthy();
  });
  it('renders Highlights heading, sport pills, and cards', async () => {
    const tipPlayer = jest.fn();
    const onPlayClip = jest.fn();
    await render(
      <DesktopHighlightFeed
        {...baseProps()}
        tipPlayer={tipPlayer}
        onPlayClip={onPlayClip}
      />,
    );

    expect(screen.getByLabelText('Highlights')).toBeTruthy();
    expect(screen.getByText('Highlights')).toBeTruthy();
    expect(screen.getByTestId('desktop-feed-pill-All')).toBeTruthy();
    expect(screen.getByTestId('desktop-feed-pill-Volleyball')).toBeTruthy();
    // UX-41: unconfirmed fixture players are captions, not account identities.
    expect(screen.getByText('Malia play')).toBeTruthy();
    expect(screen.getByText('Sione play')).toBeTruthy();
    expect(screen.getAllByText('Account unavailable')).toHaveLength(2);
    expect(screen.getByText(/Why this clip/)).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('desktop-feed-pill-Volleyball'));
    });
    expect(screen.getByText('Malia play')).toBeTruthy();
    expect(screen.queryByText('Sione play')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getAllByLabelText('Send a gift')[0]);
    });
    expect(tipPlayer).toHaveBeenCalled();
  });

  it.each([['desktop', 760], ['tablet', 640], ['mobile', 640]])('uses the %s content width without changing selection or playback', async (mode, expectedWidth) => {
    mockDesktopMode = String(mode);
    const props = baseProps();
    await render(<DesktopHighlightFeed {...props} />);
    let scroll = screen.getByText('Highlights').parent;
    while (scroll && !scroll.props.contentContainerStyle) scroll = scroll.parent;
    expect(StyleSheet.flatten(scroll?.props.contentContainerStyle).maxWidth).toBe(expectedWidth);
    await fireEvent.press(screen.getByTestId('desktop-feed-pill-Volleyball'));
    expect(screen.queryByText('Sione play')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Play Highlight: Malia play'));
    expect(props.onPlayClip).toHaveBeenCalledWith('1');
  });
  it('routes card play through onPlayClip', async () => {
    const onPlayClip = jest.fn();
    await render(
      <DesktopHighlightFeed
        {...baseProps()}
        onPlayClip={onPlayClip}
      />,
    );
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Play Highlight: Malia play'));
    });
    expect(onPlayClip).toHaveBeenCalledWith('1');
  });

  it('forwards playback gift and hide identities to Home', async () => {
    const onTipped = jest.fn();
    const onHideClip = jest.fn();
    await render(
      <DesktopHighlightFeed
        {...baseProps()}
        playClipId="1"
        onTipped={onTipped}
        onHideClip={onHideClip}
      />,
    );
    expect(typeof modalProps.onTipped).toBe('function');
    expect(typeof modalProps.onHide).toBe('function');
    modalProps.onTipped?.('1', 500);
    expect(onTipped).toHaveBeenCalledWith('1', 500);
    modalProps.onHide?.('1');
    expect(onHideClip).toHaveBeenCalledWith('1');
  });

  it('hides Why this clip for guests', async () => {
    await render(
      <DesktopHighlightFeed
        {...baseProps()}
        feed={[{ clip: clip('1', 'Volleyball', 'Malia'), player: null }]}
        feedReasons={new Map<string, FeedReasonCode[]>([['1', ['crew']]])}
        sportOptions={['Volleyball']}
        isGuest
      />,
    );
    expect(screen.queryByText(/Why this clip/)).toBeNull();
  });
});
