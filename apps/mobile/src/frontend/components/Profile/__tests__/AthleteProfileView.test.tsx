/**
 * UX-40 verifies a caller footer only under Highlights with no access or content-authority changes.
 * Profile hero integration keeps the viewer's sport, position and class on their linked roster identity.
 * Matching display names are not enough to lend another public athlete the viewer's credentials.
 * Story uses only supplied subject text/links; a visitor sees actual Highlights before that optional content.
 */
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { FONT } from '@/theme/fonts';
import * as WebBrowser from 'expo-web-browser';

import { AthleteProfileView } from '@/components/Profile/AthleteProfileView';
import type { AthleteStatsBundle } from '@/data/athleteStats';
import { TAGLINE_HEADLINE } from '@/data/malo';
import type { HighlightClip } from '@/data/highlights';
import type { Player, Profile } from '@/types/database';

let mockProfile: Profile;
let mockActionsOnTop = false;
let mockStatsFirst = false;

jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ profile: mockProfile }) }));
jest.mock('@/context/AppRuntimeContext', () => ({
  useAppRuntime: () => {
    const { DEFAULT_APP_RUNTIME } = jest.requireActual('@/lib/runtime');
    return { live: {
      ...DEFAULT_APP_RUNTIME,
      profile: { ...DEFAULT_APP_RUNTIME.profile, showCard: false, showCrew: false, statsFirst: mockStatsFirst, actionsOnTop: mockActionsOnTop },
    } };
  },
}));
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: jest.fn() }) }));
jest.mock('@/hooks/useSchoolBadge', () => ({ useSchoolBadge: () => null }));
jest.mock('@/hooks/useSportConfigs', () => ({ useSportConfigs: () => ({ configFor: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/leaderboards', () => ({ fetchAthleteHighlightViews: async () => 0 }));
jest.mock('@/lib/wishlist', () => ({ fetchWishlistItems: async () => [] }));
jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

// These independent surfaces load media, storage or account data; credential selection stays real.
jest.mock('@/components/Profile/VaultLibraryPanel',()=>({VaultLibraryPanel:()=>null}));
jest.mock('@/components/Profile/ExclusivePaywall', () => ({ VaultLockedCard: () => null }));
jest.mock('@/components/Profile/AthleteReelManager', () => ({ AthleteReelManager: ({ clips }: { clips: HighlightClip[] }) => {
  const { Text } = jest.requireActual('react-native');
  return <Text>{`Managed clips: ${clips.map(clip => clip.id).join(', ')}`}</Text>;
} }));
jest.mock('@/components/Profile/AthleteStatsTab', () => ({ AthleteStatsTab: ({ stats }: { stats: AthleteStatsBundle }) => {
  const { Text } = jest.requireActual('react-native');
  return <Text>Stats: {stats.career.sport}; {stats.topThree.map(row => `${row.label}: ${row.value}`).join(', ')}</Text>;
} }));
jest.mock('@/components/Profile/AuraTradingCard', () => ({ AuraTradingCard: () => null }));
jest.mock('@/components/Profile/LockerRoomWishlist', () => ({ LockerRoomWishlist: () => {
  const { Text } = jest.requireActual('react-native'); return <Text>Wishlist content</Text>;
} }));
jest.mock('@/components/Profile/AccountTagInbox', () => ({ AccountTagInbox: () => null }));
jest.mock('@/components/Profile/ReceivedMaloPanel', () => ({ ReceivedMaloPanel: () => {
  const { Text } = jest.requireActual('react-native'); return <Text>Donation thank-yous</Text>;
} }));
jest.mock('@/components/Rally/RallyCard', () => ({ RallyCard: () => null }));
jest.mock('@/components/Profile/ShareQrModal', () => ({ ShareQrModal: () => null }));
jest.mock('@/components/Profile/SubscriberQnA', () => ({ SubscriberQnA: () => null }));
jest.mock('@/components/Profile/TeamRosterStrip', () => ({ TeamRosterStrip: () => null }));
jest.mock('@/components/Profile/VaultLockCard', () => ({ VaultLockCard: () => null }));
jest.mock('@/components/Profile/TaggedReelGrid', () => ({ TaggedReelGrid: ({ clips }: { clips: HighlightClip[] }) => {
  const { Text } = jest.requireActual('react-native');
  return <Text>{`Visible clips: ${clips.map(clip => clip.id).join(', ')}`}</Text>;
} }));
jest.mock('@/components/Profile/ProfileAvatarPicker', () => ({
  ProfileAvatarPicker: ({ children }: { children: React.ReactNode }) => children,
}));

const player: Player = {
  id: 'public-athlete', name: 'Alex Lee', jersey_number: 12, position: 'Quarterback',
  height: '', school_name: 'North Valley High School', backer_count: 0,
};
const stats: AthleteStatsBundle = {
  physicals: { height: '', weight: '', fortyYard: '', verticalJump: '' },
  career: { sport: 'Football', gamesPlayed: 0, scoringValue: 0, volumeValue: 0,
    mvpBadges: 0, columns: { scoring: 'Points', volume: 'Yards' } },
  logs: [], topThree: [],
};

/** Caller content is conditional on the active section, not below the complete Profile view. */
describe('UX-40 Highlights-only Filmer footer', () => {
  beforeEach(() => {
    mockStatsFirst = false;
    mockProfile = { id: 'owner', user_id: 'owner-user', full_name: 'Alex Lee', role: 'athlete', is_verified: false, player_id: player.id };
  });
  it.each(['Vault 🔒', 'Manage', 'Stats 📊'])('hides the same footer in %s and restores it once in Highlights', async section => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats}
      auraPoints={0} highlightsFooter={<Text>Fixture Filmer panel</Text>} />);
    expect(screen.getAllByText('Fixture Filmer panel')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('tab', { name: section }));
    expect(screen.queryByText('Fixture Filmer panel')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Highlights ⚡' }));
    expect(screen.getAllByText('Fixture Filmer panel')).toHaveLength(1);
  });
  it.each([false, true])('keeps one footer after either Highlights/Story order, visitor=%s', async visitor => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" viewerProfile={visitor}
      clips={[{ id: 'clip', athleteName: player.name, school: '', tag: 'Fixture play', videoUrl: 'fixture.mp4' }]}
      stats={stats} aboutBio="Fixture Story" auraPoints={0} highlightsFooter={<Text>Fixture Filmer panel</Text>} />);
    expect(screen.getAllByText('Fixture Filmer panel')).toHaveLength(1);
  });
});

/** A temporary sport chip selects recorded media and independent credentials without changing the primary hero. */
describe('multi-sport profile display', () => {
  const sports = [
    { sport: 'Football', schoolId: null, teamName: 'North High', position: 'QB', jersey: '8' },
    { sport: 'Volleyball', schoolId: null, teamName: 'South High', position: 'Setter', jersey: '12' },
  ];
  const clips = [
    { id: 'old', athleteName: 'Ana', school: '', tag: 'Legacy', videoUrl: 'old.mp4' },
    { id: 'football', athleteName: 'Ana', school: '', tag: 'Game', videoUrl: 'football.mp4', sport: 'Football' },
    { id: 'volley', athleteName: 'Ana', school: '', tag: 'Serve', videoUrl: 'volley.mp4', sport: 'Volleyball' },
  ];
  beforeEach(() => { mockProfile = { id: 'owner', user_id: 'owner-user', full_name: 'Ana', role: 'athlete', is_verified: false,
    player_id: player.id, athlete_sport: 'Football', athlete_position: 'QB' }; });
  it('renders All including untagged history and filters only recorded sport tags', async () => {
    const onDisplaySportChange = jest.fn();
    const view = await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={clips} stats={stats}
      auraPoints={9} primarySport="Football" displaySport={null} sportEntries={sports} onDisplaySportChange={onDisplaySportChange} />);
    expect(screen.getByText('Visible clips: old, football, volley')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Volleyball sport' }));
    expect(onDisplaySportChange).toHaveBeenCalledWith('Volleyball');
    await view.rerender(<AthleteProfileView player={player} name={player.name} role="athlete" clips={clips} stats={stats}
      auraPoints={9} primarySport="Football" displaySport="Volleyball" sportEntries={sports} onDisplaySportChange={onDisplaySportChange} />);
    expect(screen.getByText('Visible clips: volley')).toBeTruthy();
    expect(screen.getByLabelText('Sport: Football')).toBeTruthy();
    expect(screen.getByText(/Viewing Volleyball/)).toBeTruthy();
    expect(screen.getByText(/South High/)).toBeTruthy();
    expect(screen.getByText(/Setter/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /Stats/ }));
    expect(screen.getByText(/^Stats: Volleyball/)).toBeTruthy();
    expect(screen.getByText(/Kills: —/)).toBeTruthy();
  });
});

describe('AthleteProfileView hero credential ownership', () => {
  beforeEach(() => {
    mockProfile = {
      id: 'viewer-profile', user_id: 'viewer-user', full_name: 'Alex Lee',
      role: 'athlete', is_verified: false, player_id: 'viewer-athlete',
      athlete_sport: 'Volleyball', athlete_position: 'Setter', athlete_class_year: '27',
    };
  });

  it('keeps a same-name public athlete on their own roster credentials', async () => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete"
      clips={[]} stats={stats} auraPoints={0} />);

    expect(screen.getByRole('header', { name: 'Alex Lee' })).toBeTruthy();
    expect(screen.queryByLabelText('Sport: Volleyball')).toBeNull();
    expect(screen.queryByLabelText("Class: '27")).toBeNull();
    expect(screen.queryByLabelText('Position: Setter')).toBeNull();
    expect(screen.getByLabelText('Position: Quarterback')).toBeTruthy();
  });

  it('shows viewer credentials on the matching linked player identity', async () => {
    mockProfile.player_id = player.id;
    await render(<AthleteProfileView player={player} name={player.name} role="athlete"
      clips={[]} stats={stats} auraPoints={0} />);

    expect(screen.getByLabelText('Sport: Volleyball')).toBeTruthy();
    expect(screen.getByLabelText("Class: '27")).toBeTruthy();
    expect(screen.getByLabelText('Position: Setter')).toBeTruthy();
    expect(screen.queryByLabelText('Position: Quarterback')).toBeNull();
  });
});

/** Section selection changes the content directly instead of placing goals after a long stats table. */
describe('AthleteProfileView direct navigation', () => {
  beforeEach(() => { mockProfile = { id: 'fan', user_id: 'fan-user', full_name: 'Fan', role: 'fan', is_verified: false }; });
  it('puts the public video grid first for a visitor who has Highlights to watch', async () => {
    const clips = [{ id: 'play', athleteName: player.name, school: '', tag: 'A play', videoUrl: 'fixture.mp4' }];
    const view = await render(<AthleteProfileView player={player} name={player.name} viewerProfile clips={clips}
      stats={stats} aboutBio="Meet the athlete" auraPoints={0} />);
    function sectionHeadings() {
      return screen.getAllByRole('header').map(node => node.props.children);
    }
    expect(sectionHeadings().slice(-2)).toEqual(['Highlights', 'Story']);
    expect(screen.getByText('Visible clips: play')).toBeTruthy();
    await view.rerender(<AthleteProfileView player={player} name={player.name} viewerProfile clips={[]}
      stats={stats} aboutBio="Meet the athlete" auraPoints={0} />);
    expect(sectionHeadings().slice(-2)).toEqual(['Story', 'Highlights']);
  });
  it('opens wishlist directly from Goals and keeps it out of Stats', async () => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats} auraPoints={0} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Goals' }));
    expect(screen.getByText('Wishlist content')).toBeTruthy();
    expect(screen.queryByText(/^Stats:/)).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: /Stats/ }));
    expect(screen.queryByText('Wishlist content')).toBeNull();
    expect(screen.getByText(/^Stats: Football/)).toBeTruthy();
  });
  it('UX-23 wraps all six eligible section controls without squeezing labels into equal slots', async () => {
    mockProfile = { id: 'owner', user_id: 'owner-user', full_name: player.name, role: 'athlete', is_verified: false, player_id: player.id };
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats} auraPoints={0} rosterPlayers={[player]} />);
    let track = screen.getByRole('tab', { name: /Highlights/ }).parent;
    while (track && track.props.accessibilityLabel !== 'Athlete profile sections') track = track.parent;
    expect(track).not.toBeNull();
    expect(StyleSheet.flatten(track!.props.style).flexWrap).toBe('wrap');
    const buttons = screen.getAllByRole('tab').filter(button => {
      let parent = button.parent;
      while (parent && parent !== track) parent = parent.parent;
      return parent === track;
    });
    expect(buttons.map(button => button.props.accessibilityLabel)).toEqual(['Highlights ⚡', 'Stats 📊', 'Goals', 'Vault 🔒', 'Team', 'Manage']);
    for (const button of buttons) {
      const box = StyleSheet.flatten(button.props.style);
      expect(box.minWidth).toBeGreaterThanOrEqual(44); expect(box.minHeight).toBeGreaterThanOrEqual(44);
      expect(box.flexBasis).toBe('auto');
      const label = within(button).getByText(button.props.accessibilityLabel.split(' ')[0]);
      expect(label.props.numberOfLines).toBeUndefined(); expect(label.props.adjustsFontSizeToFit).not.toBe(true);
      expect(StyleSheet.flatten(label.props.style).textAlign).toBe('center');
    }
    await fireEvent.press(screen.getByRole('tab', { name: 'Goals' })); expect(screen.getByText('Wishlist content')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /Stats/ })); expect(screen.getByText(/^Stats: Football/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Manage' })); expect(screen.getByText('Donation thank-yous')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /Highlights/ })); expect(screen.queryByText('Donation thank-yous')).toBeNull();
  });
  it('keeps owner thank-yous under Manage', async () => {
    mockProfile = { id: 'owner', user_id: 'owner-user', full_name: player.name, role: 'athlete', is_verified: false, player_id: player.id };
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats} auraPoints={0} />);
    expect(screen.queryByText('Donation thank-yous')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Manage' }));
    expect(screen.getByText('Donation thank-yous')).toBeTruthy();
  });
  it('shows missing volleyball stats rather than relabeling an old football total', async () => {
    mockProfile = { id: 'owner', user_id: 'owner-user', full_name: player.name, role: 'athlete', is_verified: false, player_id: player.id, athlete_sport: 'Volleyball' };
    const football = { ...stats, career: { ...stats.career, scoringValue: 99 } };
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={football} auraPoints={0} />);
    await fireEvent.press(screen.getByRole('tab', { name: /Stats/ }));
    expect(screen.getByText(/^Stats: Volleyball/)).toBeTruthy();
    expect(screen.getByText(/Kills: —/)).toBeTruthy();
    expect(screen.queryByText(/99/)).toBeNull();
  });
});

/** Public same-name sheets keep donation available; only an exact linked owner gets management. */
it('retains public donation and supports direct teammate navigation', async () => {
  mockProfile = { id: 'viewer', user_id: 'viewer-user', full_name: player.name, role: 'athlete', is_verified: false, player_id: 'another-row' };
  const donate = jest.fn();
  await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats}
    auraPoints={0} onDropMalo={donate} rosterPlayers={[player]} />);
  expect(screen.getByRole('tab', { name: 'Team' })).toBeTruthy();
  expect(screen.queryByRole('tab', { name: 'Manage' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: `Give 5 dollars to ${player.name}` }));
  expect(donate).toHaveBeenCalledTimes(1);
});

/** Explicit hidden school remains hidden even though the public roster still carries a school string. */
it('respects hidden school on public hero and teammate navigation', async () => {
  mockProfile = { id: 'viewer', user_id: 'viewer-user', full_name: 'Viewer', role: 'fan', is_verified: false };
  await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats}
    auraPoints={0} schoolVisible={false} rosterPlayers={[player]} />);
  expect(screen.queryByText(player.school_name)).toBeNull();
  expect(screen.queryByRole('tab', { name: 'Team' })).toBeNull();
});

/** Brand line (BRAND-01) sits under Donate only for an athlete who can receive donations, never on owner views. */
describe('AthleteProfileView donate tagline', () => {
  it('shows the tagline under Donate for a public athlete', async () => {
    mockProfile = { id: 'fan', user_id: 'fan-user', full_name: 'Fan', role: 'fan', is_verified: false };
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats}
      auraPoints={0} onDropMalo={jest.fn()} />);
    expect(screen.getByRole('button', { name: `Give 5 dollars to ${player.name}` })).toBeTruthy();
    expect(screen.queryByText(/One-time Exclusive/)).toBeNull();
    expect(screen.getByText(TAGLINE_HEADLINE)).toBeTruthy();
    expect(screen.getByText("Gifts to individual athletes are personal gifts and are not tax-deductible.")).toBeTruthy();
    expect(screen.queryByRole('header', { name: TAGLINE_HEADLINE })).toBeNull();
  });
  it('hides the tagline when there is no Donate button or the viewer owns the profile', async () => {
    mockProfile = { id: 'fan', user_id: 'fan-user', full_name: 'Fan', role: 'fan', is_verified: false };
    const view = await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]}
      stats={stats} auraPoints={0} />);
    expect(screen.queryByText(TAGLINE_HEADLINE)).toBeNull();
    await view.unmount();
    mockProfile = { id: 'owner', user_id: 'owner-user', full_name: player.name, role: 'athlete', is_verified: false, player_id: player.id };
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats}
      auraPoints={0} onDropMalo={jest.fn()} />);
    expect(screen.queryByText(TAGLINE_HEADLINE)).toBeNull();
  });
  it('hides the tagline on a community (non-athlete) profile', async () => {
    mockProfile = { id: 'fan', user_id: 'fan-user', full_name: 'Fan', role: 'fan', is_verified: false };
    await render(<AthleteProfileView player={player} name="Community Fan" role="fan" clips={[]} stats={stats}
      auraPoints={0} onDropMalo={jest.fn()} />);
    expect(screen.queryByText(TAGLINE_HEADLINE)).toBeNull();
  });
});

describe('Look desk "Actions on top" (profile.actionsOnTop, DATA-01 F7)', () => {
  const order = () => {
    const tree = JSON.stringify(screen.toJSON());
    return { share: tree.indexOf('"Share"'), tabs: tree.indexOf('Athlete profile sections') };
  };
  beforeEach(() => {
    mockProfile = { id: 'viewer-profile', user_id: 'viewer-user', full_name: 'Viewer', role: 'fan', is_verified: false, player_id: null };
  });
  afterEach(() => { mockActionsOnTop = false; });

  it('keeps Donate / Share under the athlete card when off (shipping)', async () => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats} auraPoints={0} />);
    const { share, tabs } = order();
    expect(share).toBeGreaterThan(-1);
    expect(share).toBeLessThan(tabs);
  });

  it('parks Donate / Share under the section tabs when on', async () => {
    mockActionsOnTop = true;
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats} auraPoints={0} />);
    const { share, tabs } = order();
    expect(share).toBeGreaterThan(tabs);
  });
});

/** QUIZ-03: the "Learn {sport} with {name}" card sits on someone else's athlete profile only; never on your own. */
jest.mock('@/components/SportQuiz/LearnSportCard', () => ({
  LearnSportCard: ({ sport, athleteName }: { sport: string; athleteName: string }) => {
    const { Text } = require('react-native');
    return <Text>{`Learn card: ${sport} / ${athleteName}`}</Text>;
  },
}));
describe('AthleteProfileView Learn your athlete’s sport card', () => {
  it('passes the athlete’s sport and name to the viewer’s card on another athlete’s profile', async () => {
    mockProfile = { id: 'fan', user_id: 'fan-user', full_name: 'Fan', role: 'fan', is_verified: false };
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats} auraPoints={0} />);
    expect(screen.getByText('Learn card: Football / Alex Lee')).toBeTruthy();
  });
  it('never shows the card to the athlete on their own profile', async () => {
    mockProfile = { id: 'owner', user_id: 'owner-user', full_name: player.name, role: 'athlete', is_verified: false, player_id: player.id };
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]} stats={stats} auraPoints={0} />);
    expect(screen.queryByText(/^Learn card:/)).toBeNull();
  });
  it('is not shown on a non-athlete profile', async () => {
    mockProfile = { id: 'fan', user_id: 'fan-user', full_name: 'Fan', role: 'fan', is_verified: false };
    await render(<AthleteProfileView player={player} name={player.name} role="fan" clips={[]} stats={stats} auraPoints={0} />);
    expect(screen.queryByText(/^Learn card:/)).toBeNull();
  });
});

/** A section label never grants access to the viewer's biography, hidden school or Vault-only clips. */
describe('AthleteProfileView Story in Highlights', () => {
  const publicClip: HighlightClip = {
    id: 'public-play', athleteName: player.name, school: player.school_name,
    tag: 'Game Day', videoUrl: 'https://example.test/public.mp4', playerId: player.id,
  };
  const vaultClip: HighlightClip = { ...publicClip, id: 'vault-play', isVaultOnly: true };
  beforeEach(() => {
    mockProfile = { id: 'viewer', user_id: 'viewer-user', full_name: 'Viewer', role: 'fan', is_verified: false,
      bio: 'Viewer biography must stay private to this fixture' };
  });
  afterEach(() => { mockStatsFirst = false; jest.clearAllMocks(); });

  it('names the subject Story before Highlights without restoring hidden school or viewer data', async () => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete"
      clips={[publicClip, vaultClip]} stats={stats} auraPoints={0} schoolVisible={false}
      bio="Generated school and position summary" aboutBio="  Practice, family, and the game.  "
      socialLinks={{ instagram: '@alexlee' }} />);
    expect(screen.getByRole('header', { name: 'Story' })).toBeTruthy();
    expect(screen.getByText('Practice, family, and the game.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Highlights' })).toBeTruthy();
    expect(screen.getByText('Visible clips: public-play')).toBeTruthy();
    expect(screen.queryByText(player.school_name)).toBeNull();
    expect(screen.queryByText(mockProfile.bio!)).toBeNull();
    expect(screen.queryByText('Generated school and position summary')).toBeNull();
    expect(screen.queryByText('No public Highlights to show here yet.')).toBeNull();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('Practice, family, and the game.')).toBeLessThan(tree.indexOf('Visible clips: public-play'));
  });

  // UX-19: Story and Highlights use the one shared 16pt section heading, and Story is a borderless compact card.
  it('uses the shared section heading for Story and Highlights', async () => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete"
      clips={[publicClip]} stats={stats} auraPoints={0} aboutBio="take" />);
    for (const name of ['Story', 'Highlights']) {
      expect(StyleSheet.flatten(screen.getByRole('header', { name }).props.style)).toMatchObject({ fontFamily: FONT.displayBold, fontSize: 16 });
    }
    const card = StyleSheet.flatten(screen.getByRole('header', { name: 'Story' }).parent!.props.style);
    expect(card).toMatchObject({ padding: 12 });
    expect(card.borderWidth).toBeUndefined();
  });

  it('omits Story when caller-visible text and links are empty, without inventing a biography', async () => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]}
      stats={stats} auraPoints={0} aboutBio={' \n '} socialLinks={{ instagram: '', twitter: '  ' }}
      bio="Generated roster summary" />);
    expect(screen.queryByRole('header', { name: 'Story' })).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(mockProfile.bio!)).toBeNull();
    expect(screen.queryByText('Generated roster summary')).toBeNull();
    expect(screen.getByRole('header', { name: 'Highlights' })).toBeTruthy();
    expect(screen.getByText('No public Highlights to show here yet.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Highlights ⚡', selected: true })).toBeTruthy();
  });

  it('renders links-only Story and keeps the existing resolved browser action', async () => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]}
      stats={stats} auraPoints={0} aboutBio={null} socialLinks={{ instagram: '@alexlee', twitter: ' ' }} />);
    expect(screen.getByRole('header', { name: 'Story' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open X' })).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'Open Instagram' }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://instagram.com/alexlee');
  });

  it('uses the same supplied Story for an exact owner and hides it in other panes', async () => {
    mockProfile = { ...mockProfile, role: 'athlete', player_id: player.id };
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[publicClip]}
      stats={stats} auraPoints={0} aboutBio="My own authored story." manageVault />);
    expect(screen.getByRole('header', { name: 'Story' })).toBeTruthy();
    expect(screen.getByText('Managed clips: public-play')).toBeTruthy();
    for (const pane of ['Stats 📊', 'Goals', 'Vault 🔒', 'Manage']) {
      await fireEvent.press(screen.getByRole('tab', { name: pane }));
      expect(screen.queryByRole('header', { name: 'Story' })).toBeNull();
      expect(screen.queryByText('My own authored story.')).toBeNull();
      expect(screen.queryByRole('header', { name: 'Highlights' })).toBeNull();
    }
    await fireEvent.press(screen.getByRole('tab', { name: 'Highlights ⚡' }));
    expect(screen.getByText('My own authored story.')).toBeTruthy();
    expect(screen.queryByText(mockProfile.bio!)).toBeNull();
  });

  it('keeps Stats first when configured and only reveals supplied Story after selecting Highlights', async () => {
    mockStatsFirst = true;
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[]}
      stats={stats} auraPoints={0} aboutBio="A real subject story." />);
    expect(screen.getByRole('tab', { name: 'Stats 📊', selected: true })).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Story' })).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Highlights ⚡' }));
    expect(screen.getByText('A real subject story.')).toBeTruthy();
  });

  it('describes only public emptiness even when Vault clips exist and keeps their pane intact', async () => {
    await render(<AthleteProfileView player={player} name={player.name} role="athlete" clips={[vaultClip]}
      stats={stats} auraPoints={0} subscribed />);
    expect(screen.getByRole('header', { name: 'Highlights' })).toBeTruthy();
    expect(screen.getByText('No public Highlights to show here yet.')).toBeTruthy();
    expect(screen.queryByText(/^Visible clips:/)).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Vault 🔒' }));
    expect(screen.queryByText('No public Highlights to show here yet.')).toBeNull();
    expect(screen.getByText('Visible clips: vault-play')).toBeTruthy();
  });
});

/** An own-gallery refusal is recoverable and must not claim that the account has no posts. */
it('shows scoped Highlight loading and Retry instead of the successful-empty message', async () => {
  const retry = jest.fn();
  mockProfile = { id: 'owner', user_id: 'owner-user', full_name: player.name, role: 'fan', is_verified: false };
  const view = await render(<AthleteProfileView player={player} name={player.name} role="fan" clips={[]} stats={stats}
    auraPoints={0} clipRead={{ loading: true, error: null, retry }} />);
  expect(screen.getByText('Loading your Highlights…')).toBeTruthy();
  expect(screen.queryByText('No public Highlights to show here yet.')).toBeNull();
  await view.rerender(<AthleteProfileView player={player} name={player.name} role="fan" clips={[]} stats={stats}
    auraPoints={0} clipRead={{ loading: false, error: 'Could not load your Highlights. Try again.', retry }} />);
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText('No public Highlights to show here yet.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry profile Highlights' }));
  expect(retry).toHaveBeenCalledTimes(1);
  await view.rerender(<AthleteProfileView player={player} name={player.name} role="fan" clips={[]} stats={stats}
    auraPoints={0} clipRead={{ loading: false, error: null, retry }} />);
  expect(screen.getByText('No public Highlights to show here yet.')).toBeTruthy();
});
describe('UX-43 own profile parity',()=>{
 it('shows own Stats for a non-athlete account and the web Upload action beside the tabs',async()=>{
  const {Platform}=jest.requireActual('react-native');const original=Platform.OS;Object.defineProperty(Platform,'OS',{configurable:true,get:()=> 'web'});
  const upload=jest.fn();const {Text}=jest.requireActual('react-native');
  try{
   await render(<AthleteProfileView player={player} name={player.name} role="fan" clips={[]} stats={stats} auraPoints={0} ownStats={<Text>Own stats fixture</Text>} onUpload={upload}/>);
   await fireEvent.press(screen.getByLabelText('Upload a Highlight'));expect(upload).toHaveBeenCalledTimes(1);
   await fireEvent.press(screen.getByRole('tab',{name:'Stats 📊'}));expect(screen.getByText('Own stats fixture')).toBeTruthy();
  }finally{Object.defineProperty(Platform,'OS',{configurable:true,get:()=>original});}
 });
 it('a public non-athlete view without ownStats keeps Stats hidden and no Upload',async()=>{
  await render(<AthleteProfileView player={player} name={player.name} role="fan" clips={[]} stats={stats} auraPoints={0}/>);
  expect(screen.queryByRole('tab',{name:'Stats 📊'})).toBeNull();expect(screen.queryByLabelText('Upload a Highlight')).toBeNull();
 });
});
