/** Poll selection stays visible without color alone, readable against its real surface, and separate from vote authority. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { colors } from '@/constants/theme';
const originalDimensions = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
import { CheerPollCard } from '@/components/Local/CheerPollCard';
import { COMPLIANCE_POLL } from '@/data/legal';

const mockVote = jest.fn();
const mockRefresh = jest.fn();
let mockStatus = 'ready';
let mockBusy = false;
let mockQueued = false;
let mockVoteError: string | null = null;
let mockHomeVotes = 130, mockAwayVotes = 102;
let mockVoteSide: 'home' | 'away' | null = null;
let mockHomeLabel = 'Westlake', mockAwayLabel = 'Lone Peak';
jest.mock('@/components/Effects/SportField', () => ({ SportField: (props: any) => { const { View } = require('react-native'); return <View {...props} testID="poll-field-source" />; } }));
jest.mock('@/hooks/useCheerPoll', () => ({
  useCheerPoll: () => ({ poll: { slug: 's', home_label: mockHomeLabel, away_label: mockAwayLabel, home_votes: mockHomeVotes, away_votes: mockAwayVotes }, myVote: mockVoteSide, vote: mockVote, refresh: mockRefresh, status: mockStatus, error: 'Cheer totals are unavailable. Please retry.', voteBusy: mockBusy, queued: mockQueued, voteError: mockVoteError }),
}));
const mockRequireAuth = jest.fn((intent: { resume: () => void }) => intent.resume());
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: mockRequireAuth }) }));
jest.mock('@/services/TelemetryManager', () => ({ telemetry: { trackFeature: jest.fn() } }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

function contrast(first: string, second: string) {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(start => {
      const value = parseInt(hex.slice(start, start + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  };
  const values = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (values[1] + 0.05) / (values[0] + 0.05);
}

/** Find the actual rendered choice surface, rather than comparing a named style token. */
function choiceSurface(text: ReturnType<typeof screen.getByText>) {
  let node: typeof text | null = text;
  while (node) {
    const style = StyleSheet.flatten(node.props.style);
    if (style && style.borderWidth >= 2 && typeof style.borderColor === 'string' && typeof style.backgroundColor === 'string') return style;
    node = node.parent;
  }
  throw new Error('Rendered team choice has no bordered surface.');
}

describe('CheerPollCard (compact)', () => {
  beforeEach(() => { mockHomeLabel = 'Westlake'; mockAwayLabel = 'Lone Peak'; mockVoteSide = null; mockVote.mockReset().mockResolvedValue(false); mockRefresh.mockClear(); mockRequireAuth.mockClear(); mockStatus = 'ready'; mockBusy = false; mockQueued = false; mockVoteError = null; mockHomeVotes = 130; mockAwayVotes = 102; });

  afterEach(async () => { await cleanup(); Dimensions.set(originalDimensions); });
  it('keeps a decorative night intro and readable complete policy on the Daylight body', async () => {
    await render(<CheerPollCard />);
    const decoration = screen.getByTestId('poll-field-decoration', { includeHiddenElements: true });
    expect(decoration.props.pointerEvents).toBe('none');
    expect(decoration.props.accessibilityElementsHidden).toBe(true);
    expect(decoration.props['aria-hidden']).toBe(true);
    expect(StyleSheet.flatten(decoration.props.style).overflow).toBe('hidden');
    const field = screen.getByTestId('poll-field-source', { includeHiddenElements: true });
    expect(field.props.labels).toBe(false); expect(field.props.opacity).toBe(0.1); expect(field.props.color).toBe(colors.onVideo); expect(field.props.sport).toBeUndefined();
    const header = decoration.parent!;
    const background = StyleSheet.flatten(header.props.style).backgroundColor;
    expect(background).toBe(colors.videoSurface);
    // Maximum line coverage: composite the allowed white field at10% over its actual header background.
    const composite = '#' + [1, 3, 5].map(i => Math.round(parseInt(background.slice(i, i+2),16)*0.9 + parseInt(field.props.color.slice(i,i+2),16)*0.1).toString(16).padStart(2,'0')).join('');
    for (const text of ['Live cheer poll', 'Who are you riding with?', '232 cheers', mockHomeLabel, mockAwayLabel]) expect(contrast(StyleSheet.flatten(within(header).getByText(text).props.style).color, composite)).toBeGreaterThanOrEqual(4.5);
    const live = screen.getByText('LIVE');
    expect(contrast(StyleSheet.flatten(live.props.style).color, StyleSheet.flatten(live.parent!.props.style).backgroundColor)).toBeGreaterThanOrEqual(4.5);
    const policy = screen.getByText(COMPLIANCE_POLL);
    expect(contrast(StyleSheet.flatten(policy.props.style).color, StyleSheet.flatten(policy.parent!.props.style).backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(policy.props.numberOfLines).toBeUndefined();
  });
  it.each([[0, 100], [100, 0]])('retains exact %s/%s shares and totals without an unaccepted celebration', async (home, away) => {
    mockHomeVotes = home; mockAwayVotes = away;
    await render(<CheerPollCard />);
    expect(screen.getByLabelText(`Cheer Westlake, ${home}%`)).toBeTruthy();
    expect(screen.getByLabelText(`Cheer Lone Peak, ${away}%`)).toBeTruthy();
    expect(screen.getByText('0%')).toBeTruthy(); expect(screen.getByText('100%')).toBeTruthy();
    expect(screen.getByText('100 cheers')).toBeTruthy();
    expect(screen.queryByText('+1 Vote ⚡')).toBeNull();
  });
  it('gives full long identities their own line above larger shares and stacks enlarged text', async () => {
    mockHomeLabel = 'North Valley Timberwolves High School'; mockAwayLabel = 'South Ridge Falcons Community School';
    Dimensions.set({ window: { width: 390, height: 844, scale: 1, fontScale: 2 }, screen: { width: 390, height: 844, scale: 1, fontScale: 2 } });
    await render(<CheerPollCard />);
    for (const [name, pct] of [[mockHomeLabel, '56%'], [mockAwayLabel, '44%']]) {
      const choice = screen.getByLabelText(`Cheer ${name}, ${pct}`);
      const label = within(choice).getByText(name);
      const surface = choiceSurface(label);
      expect(surface).toEqual(expect.objectContaining({ minHeight: 80, flexDirection: 'column' }));
      expect(label.props.numberOfLines).toBeUndefined();
      const share = within(choice).getByText(pct);
      expect(StyleSheet.flatten(share.props.style).fontSize).toBeGreaterThanOrEqual(24);
      expect(StyleSheet.flatten(share.props.style).textAlign).toBe('center');
      let wrap = choice.parent;
      while (wrap && !StyleSheet.flatten(wrap.props.style)?.flexBasis) wrap = wrap.parent;
      expect(StyleSheet.flatten(wrap?.props.style).flexBasis).toBe('100%');
    }
    expect(mockVote).not.toHaveBeenCalled();
  });
  it.each(['home', 'away'] as const)('shows a visible selection cue for the %s team without changing shares or voting again', async side => {
    mockVoteSide = side;
    await render(<CheerPollCard homeLabel="Westlake" awayLabel="Lone Peak" />);
    const selected = screen.getByLabelText(side === 'home' ? 'Cheer Westlake, 56%' : 'Cheer Lone Peak, 44%');
    expect(selected.props.accessibilityState).toMatchObject({ selected: true });
    const cue = within(selected).getByText('Selected');
    const surface = choiceSurface(cue);
    expect(contrast(surface.borderColor, surface.backgroundColor)).toBeGreaterThanOrEqual(3);
    expect(contrast(StyleSheet.flatten(cue.props.style).color, surface.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(screen.getAllByText('Selected')).toHaveLength(1);
    expect(screen.getByText('56%')).toBeTruthy();
    expect(screen.getByText('44%')).toBeTruthy();
    expect(screen.getByText(COMPLIANCE_POLL).props.numberOfLines).toBeUndefined();
    await fireEvent.press(selected);
    expect(mockVote).not.toHaveBeenCalled();
  });

  it('has no selection cue before a vote is chosen', async () => {
    await render(<CheerPollCard homeLabel="Westlake" awayLabel="Lone Peak" />);
    expect(screen.queryByText('Selected')).toBeNull();
    for (const [label, spoken] of [['Westlake', 'Cheer Westlake, 56%'], ['Lone Peak', 'Cheer Lone Peak, 44%']]) {
      const surface = choiceSurface(within(screen.getByLabelText(spoken)).getByText(label));
      expect(contrast(surface.borderColor, surface.backgroundColor)).toBeGreaterThanOrEqual(3);
    }
    expect(screen.getByLabelText('Cheer Westlake, 56%').props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.getByLabelText('Cheer Lone Peak, 44%').props.accessibilityState).toMatchObject({ selected: false });
  });
  it('shows the policy line in full and the totals in the header', async () => {
    await render(<CheerPollCard homeLabel="Westlake" awayLabel="Lone Peak" />);
    const policy = screen.getByText(COMPLIANCE_POLL);
    expect(policy.props.numberOfLines).toBeUndefined();
    expect(screen.getByText('232 cheers')).toBeTruthy();
  });

  it('puts each percentage on its vote button and in the spoken label', async () => {
    await render(<CheerPollCard homeLabel="Westlake" awayLabel="Lone Peak" />);
    expect(screen.getByLabelText('Cheer Westlake, 56%')).toBeTruthy();
    expect(screen.getByLabelText('Cheer Lone Peak, 44%')).toBeTruthy();
    expect(screen.getByText('56%')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Cheer Westlake, 56%'));
    // Votes go through the soft wall: guests sign in first, then the vote lands.
    expect(mockRequireAuth).toHaveBeenCalledWith(expect.objectContaining({ kind: 'signin' }));
    expect(mockVote).toHaveBeenCalledWith('home', expect.any(Function));
  });
  it.each(['loading', 'unavailable'])('never presents unavailable totals as LIVE while %s', async status => {
    mockStatus = status;
    await render(<CheerPollCard />);
    expect(screen.queryByText('LIVE')).toBeNull();
    expect(screen.queryByText('232 cheers')).toBeNull();
    const home = screen.getByLabelText('Cheer Westlake, totals unavailable');
    expect(home.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(home);
    expect(mockVote).not.toHaveBeenCalled();
    if (status === 'unavailable') {
      await fireEvent.press(screen.getByLabelText('Retry cheer totals'));
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    } else expect(screen.queryByLabelText('Retry cheer totals')).toBeNull();
  });
  it('allows the first genuine cheer without fake shares or a LIVE label', async () => {
    mockStatus = 'missing'; mockHomeVotes = 0; mockAwayVotes = 0;
    await render(<CheerPollCard />);
    expect(screen.getByText('0 cheers')).toBeTruthy();
    expect(screen.getByText('No cheers yet. Be the first to cheer.')).toBeTruthy();
    expect(screen.queryByText('LIVE')).toBeNull();
    const home = screen.getByLabelText('Cheer Westlake, 0%');
    expect(home.props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(home); expect(mockVote).toHaveBeenCalledTimes(1);
  });
  it('locks repeat requests while sending and keeps queued intent separate from counted votes', async () => {
    mockBusy = true;
    const { rerender } = await render(<CheerPollCard />);
    expect(screen.getByText('Sending cheer…')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Cheer Westlake, 56%'));
    expect(mockVote).not.toHaveBeenCalled();
    mockBusy = false; mockQueued = true; mockVoteSide = 'home';
    await rerender(<CheerPollCard />);
    expect(screen.getByText('Cheer saved on this device for offline delivery.')).toBeTruthy();
    expect(screen.getByText('232 cheers')).toBeTruthy();
    expect(screen.queryByText('+1 Vote ⚡')).toBeNull();
  });
  it('does not celebrate a rejected request', async () => {
    mockVoteError = 'Your cheer was not sent. Tap a team to retry.';
    await render(<CheerPollCard />);
    await fireEvent.press(screen.getByLabelText('Cheer Westlake, 56%'));
    expect(screen.getByText(mockVoteError)).toBeTruthy();
    expect(screen.queryByText('+1 Vote ⚡')).toBeNull();
  });

});
