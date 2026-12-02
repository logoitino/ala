/** Spotlight Boards: athlete rows open profiles, load failures offer retry, and UX-19 keeps board chips on one scrolling row under the shared heading. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { FONT } from '@/theme/fonts';

import { LeaderboardsBoard } from '@/components/Spotlight/LeaderboardsBoard';
import type { Leaderboards } from '@/lib/leaderboards';

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: false }),
}));

const BOARDS: Leaderboards = {
  periodKind: 'week',
  startDate: '2026-09-28',
  endDate: '2026-10-04',
  playersHype: [{
    rank: 1,
    playerId: 'player-1',
    name: 'Kaleo',
    schoolName: 'Westlake',
    hype: 12,
    views: 40,
    seki: 5,
    aura: 4,
    flex: 3,
  }],
  playersViews: [],
  highlights: [],
  schools: [],
  fans: [],
  filmers: [],
};

describe('LeaderboardsBoard', () => {
  it('opens an athlete from a board row', async () => {
    const onOpenAthlete = jest.fn();
    await render(
      <LeaderboardsBoard
        boards={BOARDS}
        loading={false}
        error={null}
        onRetry={jest.fn()}
        onOpenAthlete={onOpenAthlete}
      />,
    );
    fireEvent.press(screen.getByText('Kaleo'));
    expect(onOpenAthlete).toHaveBeenCalledWith('player-1');
  });

  it('shows a retry instead of an empty board after a load failure', async () => {
    const onRetry = jest.fn();
    await render(
      <LeaderboardsBoard
        boards={null}
        loading={false}
        error="Boards unavailable"
        onRetry={onRetry}
        onOpenAthlete={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByText('Retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  // UX-19: board filters stay on one scrolling row under the shared heading.
  it('shows boards in one scrolling row under the shared heading', async () => {
    await render(
      <LeaderboardsBoard boards={BOARDS} loading={false} error={null} onRetry={jest.fn()} onOpenAthlete={jest.fn()} />,
    );
    let node = screen.getByRole('tab', { name: 'Most hyped' }).parent;
    while (node && !(node.props as { horizontal?: boolean }).horizontal) node = node.parent;
    expect(node?.props.horizontal).toBe(true);
    // UX-19 follow-up M8: the shared heading is announced as a heading here too.
    const heading = StyleSheet.flatten(screen.getByRole('header', { name: 'Boards · This week' }).props.style);
    expect(heading.fontFamily).toBe(FONT.displayBold);
    expect(heading.textTransform).toBeUndefined();
  });

  it('UX-22 keeps long identities, school/reaction stats and large metrics complete on every podium row', async () => {
    const boards = { ...BOARDS, playersHype: [0, 1].map(index => ({
      ...BOARDS.playersHype[0], rank: index + 1, playerId: `synthetic-${index}`,
      name: `Synthetic athlete with a very long display name ${index}`,
      schoolName: 'Synthetic school with a long community name', hype: 123456, seki: 54321, aura: 43210, flex: 12345,
    })) };
    const open = jest.fn();
    await render(<LeaderboardsBoard boards={boards} loading={false} error={null} onRetry={jest.fn()} onOpenAthlete={open} />);
    for (const row of boards.playersHype) {
      expect(screen.getByText(row.name).props.numberOfLines).toBeUndefined();
      const action = screen.getByRole('button', { name: `Rank ${row.rank}. ${row.name}. 123,456 hype.` });
      expect(action).toBeTruthy();
      await fireEvent.press(screen.getByText(row.name));
      expect(open).toHaveBeenLastCalledWith(row.playerId);
    }
    for (const subtitle of screen.getAllByText('Synthetic school with a long community name · Seki 54321 · Aura 43210 · Flex 12345')) {
      expect(subtitle.props.numberOfLines).toBeUndefined();
    }
    expect(screen.getAllByText('123,456 hype')).toHaveLength(2);
  });
});

