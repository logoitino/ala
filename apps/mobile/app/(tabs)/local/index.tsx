/**
 * BOOSTER-DETAIL-01 opens every active booster from rail/search or exact shared link, with current actor/row/flag lifetime.
 * UX-28 keeps shared Daylight surfaces, centered chrome and measured two-column populated cards on wide web only.
 * Vote/score/source, hub/filter/search/pause and reveal behavior remain; narrow/native and larger text keep one column.
 * UX-19: shared section heading, readable 14pt search/hub copy and a borderless directory entry.
 * Shared search chrome shows recents on focus before a query starts.
 * Compact Local: sticky Games/Polls/Boosters menus and search; sponsors and their action live in Boosters.
 * Booster logos display through `mediaUri` in `Local/SponsorRailCard` (legacy full URL or `sb:` reference, SCALE-02).
 * Matching helpers live in `data/localHub.ts`; the rail card and loading skeleton in `components/Local/` (R4-03).
 * Reached from the Home pill, not the tab bar. The `tabs.local` runtime flag can pause it (`RuntimePaused`).
 * UX-17 puts school/team discovery in scrolling content so the three-tab header stays compact.
 * UX-07 keeps school/actor labels readable and directs fans through existing filters without desk instructions.
 */

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';

import { ScrollFxItem, ScrollFxScrollView } from '@/components/Effects/ScrollFx';
import { CheerPollCard } from '@/components/Local/CheerPollCard';
import { SearchResultsOverlay } from '@/components/Local/SearchResultsOverlay';
import { SponsorshipModal } from '@/components/Local/SponsorshipModal';
import { GameCard } from '@/components/Local/GameCard';
import { MatchupSkeleton } from '@/components/Local/MatchupSkeleton';
import { SponsorDetailSheet } from '@/components/Local/SponsorDetailSheet';
import { catalogSponsorTiers, sponsorTierById } from '@/data/sponsorships';
import { useAuth } from '@/context/AuthContext';
import { SponsorRailCard } from '@/components/Local/SponsorRailCard';
import { LocalHubMenu } from '@/components/Local/LocalHubMenu';
import { RuntimePaused } from '@/components/RuntimePaused';
import { ScreenHeading } from '@/components/ScreenHeading';
import { TabScreen } from '@/components/TabScreen';
import { TopAuraBoosters } from '@/components/Local/TopAuraBoosters';
import { AnimatedButton } from '@/components/UI/AnimatedButton';
import { EmptyState } from '@/components/UI/EmptyState';
import { FilterPills } from '@/components/UI/FilterPills';
import { FanSearchField } from '@/components/UI/FanSearchField';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { cardShadow, colors, KIT, radii } from '@/constants/theme';
import {
  UTAH_REGIONS,
  gameInRegion,
  isRivalryGame,
} from '@/data/regions';
import {
  blobMatchesSchool,
  extraLocalHits,
  isWestlakeLonePeak,
  schoolOptionsFromGames,
  sponsorsForGame,
  withMascot,
} from '@/data/localHub';
import { useLiveScores } from '@/hooks/useLiveScores';
import { usePublishedCheerPolls } from '@/hooks/useCheerPoll';
import { useSponsorships } from '@/hooks/useSponsorships';
import { useSurfaceUsage } from '@/hooks/useSurfaceUsage';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { localGameHref, userProfileHref } from '@/lib/navigation';
import { fetchSponsorshipForAction } from '@/lib/sponsorships';
import type { Sponsorship } from '@/types/database';
import { DEFAULT_APP_RUNTIME } from '@/lib/runtime';
import { FOCAL } from '@/theme/motion';
import { figtree, SECTION_HEADING, TYPE } from '@/theme/fonts';

type LocalHubId = 'matches' | 'polls' | 'boosters';

const LOCAL_HUB_IDS: LocalHubId[] = ['matches', 'polls', 'boosters'];

const TYPE_HAPTIC_MS = 110;

function lightImpact() {
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Simulator / web may not expose haptics.
  }
}

/**
 * @purpose Local Discovery hub: persistent Explore search, Live Matches, rivalry School Polls, and Top Aura Boosters. Game cards tilt up and polls zig-zag in as the hub scrolls (`ScrollFxItem`).
 * @sideEffects `useLiveScores` Realtime; `search_local_entities` via overlay; `CheerPollCard` votes; `SponsorshipModal` PaymentSheet; Light `impactAsync` on search focus/type. Game taps push `/local/game/[id]` so `FanTabBar` stays visible.
 */
export default function LocalTab() {
  const router = useRouter();
  const params = useLocalSearchParams<{ hub?: string; booster?: string }>();
  const { games, loading, error, refresh } = useLiveScores();
  const { sponsors, loading: sponsorsLoading, refresh: refreshSponsors, recordSponsorship } = useSponsorships();
  const { user, isSessionCurrent } = useAuth();
  const [entrySponsor, setEntrySponsor] = useState<Sponsorship | null>(null);
  const [boosterEntryLoading, setBoosterEntryLoading] = useState(false);
  const entrySequence = useRef(0);
  const latestSponsors = useRef(sponsors); latestSponsors.current = sponsors;
  const entryRequestedId = useRef('');
  const [boosterEntryError, setBoosterEntryError] = useState<string | null>(null);
  const entryScope = useRef({ userId: user?.id, guard: isSessionCurrent, local: true });
  const selectionScope = useRef({ userId: user?.id, guard: isSessionCurrent });
  const [selectedSponsorId, setSelectedSponsorId] = useState<string | null>(null);
  const [boosterLinkUnavailable, setBoosterLinkUnavailable] = useState(false);
  const handledBoosterLink = useRef<string | null>(null);
  const publishedPolls = usePublishedCheerPolls();
  const { live } = useAppRuntime();
  const { onScroll, trackFeature } = useSurfaceUsage('local');
  entryScope.current = { userId: user?.id, guard: isSessionCurrent, local: live.tabs.local };
  const sponsorTiers = catalogSponsorTiers(live.catalog.sponsorTiers);
  const selectedSource = sponsors.find(row => row.id === selectedSponsorId && (row.status ?? 'active') === 'active')
    ?? (entrySponsor?.id === selectedSponsorId ? entrySponsor : null);
  const selectedSponsor = selectionScope.current.userId === user?.id && selectionScope.current.guard === isSessionCurrent && isSessionCurrent?.() !== false ? selectedSource : null;
  useFocusEffect(useCallback(() => {
    entrySequence.current += 1; entryRequestedId.current = ''; setBoosterEntryError(null); setBoosterLinkUnavailable(false); setEntrySponsor(null); setBoosterEntryLoading(false);
    setSelectedSponsorId(null); handledBoosterLink.current = null;
    return () => { entrySequence.current += 1; setSelectedSponsorId(null); setEntrySponsor(null); };
  }, [user?.id, isSessionCurrent]));
  useEffect(() => { if (entrySponsor && sponsors.some(row => row.id === entrySponsor.id)) setEntrySponsor(null); }, [sponsors, entrySponsor]);
  useEffect(() => {
    if (selectedSponsorId && (!selectedSponsor || !live.tabs.local || !user?.id || isSessionCurrent?.() === false)) setSelectedSponsorId(null);
  }, [selectedSponsorId, selectedSponsor, live.tabs.local, user?.id, isSessionCurrent]);
  const [hub, setHub] = useState<LocalHubId>('matches');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const [filterId, setFilterId] = useState<string | null>(null);
  const [sponsorSheetOpen, setSponsorSheetOpen] = useState(false);
  const [highlightedSponsorId, setHighlightedSponsorId] = useState<string | null>(null);
  const [schoolFilter, setSchoolFilter] = useState<string | null>(null);
  const [panelWidth, setPanelWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  // Measure the actual inner area after rails/gutters, not the browser window or a sheet-width budget.
  const twoColumns = Platform.OS === 'web' && panelWidth >= 900 && fontScale <= 1.3;
  const panelCellStyle = twoColumns ? { width: (panelWidth - 12) / 2 } : styles.panelCellFull;
  const lastTypeHaptic = useRef(0);
  const sponsorRailRef = useRef<ScrollViewInstance>(null);
  const sponsorX = useRef<Record<string, number>>({});

  useEffect(() => {
    if (params.hub && LOCAL_HUB_IDS.includes(params.hub as LocalHubId)) {
      setHub(params.hub as LocalHubId);
    }
  }, [params.hub]);

  const loadBoosterEntry = useCallback(async (id: string) => {
    const origin = entryScope.current;
    if (!origin.userId || !origin.local || origin.guard?.() === false) return;
    const request = ++entrySequence.current;
    const sameView = () => entrySequence.current === request && entryScope.current.userId === origin.userId && entryScope.current.guard === origin.guard;
    const isCurrent = () => sameView() && entryScope.current.local && origin.guard?.() !== false;
    entryRequestedId.current = id;
    setSelectedSponsorId(null); setEntrySponsor(null); setBoosterEntryLoading(true); setBoosterEntryError(null); setBoosterLinkUnavailable(false);
    try {
      const row = await fetchSponsorshipForAction(id, { userId: origin.userId, isCurrent });
      if (!isCurrent()) { if (sameView()) setBoosterEntryError('Your session changed. Sign in again to open this booster.'); return; }
      selectionScope.current = { userId: origin.userId, guard: origin.guard };
      setEntrySponsor(row && !latestSponsors.current.some(item => item.id === row.id) ? row : null); setSelectedSponsorId(row?.id ?? null); setBoosterLinkUnavailable(!row);
    } catch { if (sameView()) setBoosterEntryError(origin.guard?.() === false ? 'Your session changed. Sign in again to open this booster.' : 'This booster couldn’t load. Please try again.'); }
    finally { if (entrySequence.current === request) setBoosterEntryLoading(false); }
  }, []);
  useEffect(() => {
    const id = typeof params.booster === 'string' ? params.booster : '';
    if (!id || sponsorsLoading || handledBoosterLink.current === id || !user?.id || !live.tabs.local) return;
    handledBoosterLink.current = id; setHub('boosters');
    // The rail is a newest24 preview, not the full active directory. Shared links resolve exact IDs independently.
    void loadBoosterEntry(id);
  }, [params.booster, sponsorsLoading, user?.id, live.tabs.local, loadBoosterEntry]);

  const hubs = useMemo(
    () =>
      LOCAL_HUB_IDS.filter((id) => {
        if (id === 'matches') return live.layouts.liveMatches;
        if (id === 'polls') return live.layouts.cheerPolls;
        // The sponsor rail/action have independent availability from the Aura leaderboard.
        if (id === 'boosters') return live.layouts.topBoosters || live.layouts.sponsorshipModal || sponsors.length > 0;
        return true;
      }).map((id) => ({
        id,
        label:
          id === 'matches'
            ? live.copy.localMatchesLabel === DEFAULT_APP_RUNTIME.copy.localMatchesLabel ? 'Games' : live.copy.localMatchesLabel
            : id === 'polls'
              ? live.copy.localPollsLabel === DEFAULT_APP_RUNTIME.copy.localPollsLabel ? 'Polls' : live.copy.localPollsLabel
              : live.copy.localBoostersLabel === DEFAULT_APP_RUNTIME.copy.localBoostersLabel ? 'Boosters' : live.copy.localBoostersLabel,
      })),
    [
      live.copy.localBoostersLabel,
      live.copy.localMatchesLabel,
      live.copy.localPollsLabel,
      live.layouts.cheerPolls,
      live.layouts.liveMatches,
      live.layouts.topBoosters,
      live.layouts.sponsorshipModal,
      sponsors.length,
    ],
  );

  const regionPills = useMemo(
    () => live.catalog.localFilters.map((filter) => ({ id: filter.id, label: filter.label })),
    [live.catalog.localFilters],
  );

  useEffect(() => {
    if (hubs.length > 0 && !hubs.some((item) => item.id === hub)) {
      setHub(hubs[0].id);
    }
  }, [hub, hubs]);

  const schoolOptions = useMemo(() => schoolOptionsFromGames(games), [games]);
  const searchNeedle = searchQuery.trim();
  const searchingLocal = live.layouts.localSearch && (searchActive || searchNeedle.length > 1);
  const extraHits = useMemo(
    () => live.layouts.localSearch && searchNeedle.length > 1 ? extraLocalHits(searchNeedle, sponsors, schoolOptions) : undefined,
    [live.layouts.localSearch, schoolOptions, searchNeedle, sponsors],
  );

  const filteredGames = useMemo(() => {
    return games.filter((game) => {
      if (filterId === 'rivalry') return isRivalryGame(game);
      if (filterId) {
        const region = UTAH_REGIONS.find((item) => item.id === filterId);
        return region ? gameInRegion(game, region) : true;
      }
      return true;
    });
  }, [filterId, games]);

  const schoolPolls = useMemo(() => {
    const rivalry = games.find((game) =>
      isWestlakeLonePeak(game.home_team, game.away_team, game.home_school, game.away_school),
    );
    const featured = {
      slug: 'westlake-lone-peak',
      homeLabel: rivalry ? withMascot(rivalry.home_team) : 'Westlake Thunder',
      awayLabel: rivalry ? withMascot(rivalry.away_team) : 'Lone Peak Knights',
    };
    const extras = games
      .filter(
        (game) => !isWestlakeLonePeak(game.home_team, game.away_team, game.home_school, game.away_school),
      )
      .slice(0, 3)
      .map((game) => ({
        slug: `game-${game.id}`,
        homeLabel: withMascot(game.home_team),
        awayLabel: withMascot(game.away_team),
      }));
    if (publishedPolls.length === 0) return [featured, ...extras];
    const seen = new Set(publishedPolls.map((poll) => poll.slug));
    const rest = [featured, ...extras].filter((poll) => !seen.has(poll.slug));
    return [...publishedPolls, ...rest];
  }, [games, publishedPolls]);

  const visiblePolls = useMemo(() => {
    if (!schoolFilter) return schoolPolls;
    return schoolPolls.filter((poll) => blobMatchesSchool(`${poll.homeLabel} ${poll.awayLabel}`, schoolFilter));
  }, [schoolFilter, schoolPolls]);


  const onSearchChange = (text: string) => {
    setSearchQuery(text);
    const now = Date.now();
    if (now - lastTypeHaptic.current < TYPE_HAPTIC_MS) return;
    lastTypeHaptic.current = now;
    lightImpact();
  };

  const openSponsorSheet = () => {
    if (!live.layouts.sponsorshipModal) return;
    lightImpact();
    trackFeature('sponsorship');
    setSponsorSheetOpen(true);
  };

  const openGame = (gameId: string) => {
    trackFeature('live_game');
    router.push(localGameHref(gameId));
  };

  const closeExplore = () => {
    setSearchQuery('');
    setSearchActive(false);
    Keyboard.dismiss();
  };

  const selectAthlete = (playerId: string) => {
    closeExplore();
    router.push(userProfileHref(playerId));
  };

  const selectSchool = (school: string) => {
    setSchoolFilter(school);
    setHighlightedSponsorId(null);
    setHub('polls');
    closeExplore();
  };

  const selectBooster = (sponsorId: string) => {
    const row = sponsors.find(item => item.id === sponsorId && (item.status ?? 'active') === 'active');
    if (!user?.id || isSessionCurrent?.() === false) return;
    setHub('boosters'); closeExplore();
    if (!row) { void loadBoosterEntry(sponsorId); return; }
    entrySequence.current += 1; setEntrySponsor(null); setBoosterEntryLoading(false);
    selectionScope.current = { userId: user.id, guard: isSessionCurrent };
    setSelectedSponsorId(row.id); setBoosterLinkUnavailable(false);
    setHighlightedSponsorId(sponsorId);
    setSchoolFilter(null);
    setHub('boosters');
    closeExplore();
  };

  useEffect(() => {
    if (hub !== 'boosters' || !highlightedSponsorId) return;
    const timer = setTimeout(() => {
      const x = sponsorX.current[highlightedSponsorId];
      if (typeof x === 'number') sponsorRailRef.current?.scrollTo({ x: Math.max(0, x - 12), animated: true });
    }, 120);
    return () => clearTimeout(timer);
  }, [highlightedSponsorId, hub]);

  const renderedRetry = { id: entryRequestedId.current, request: entrySequence.current, userId: user?.id, guard: isSessionCurrent };
  const retryBooster = () => {
    if (!renderedRetry.id || renderedRetry.request !== entrySequence.current || entryScope.current.userId !== renderedRetry.userId
      || entryScope.current.guard !== renderedRetry.guard || !entryScope.current.local || renderedRetry.guard?.() === false) return;
    void loadBoosterEntry(renderedRetry.id);
  };

  // Local left the fan bar for a Home pill, so this guard is now what `tabs.local` enforces.
  if (!live.tabs.local) {
    return <TabScreen><RuntimePaused title="Local is paused" lede="Local is unavailable right now. Please check back later." /></TabScreen>;
  }

  return (
    <TabScreen>
      <View testID="local-page" style={styles.page}>
        <View style={styles.topChrome}>
          <ScreenHeading
            compact
            kicker={live.copy.localKicker}
            title="Local"
            lede={live.copy.localLede}
            accent={FOCAL.jadeInk}
          />
          {live.layouts.localSearch ? (
            <FanSearchField value={searchQuery} onChangeText={onSearchChange}
              onFocus={() => { lightImpact(); setSearchActive(true); }}
              placeholder="Players, schools or sponsors"
              accessibilityLabel="Search players, schools, or sponsors"
              onClose={searchActive || searchQuery.length > 0 ? closeExplore : undefined} />
          ) : null}
          <LocalHubMenu items={hubs} value={hub} onChange={(id) => {
            trackFeature(`hub.${id}`);
            setHub(id);
          }} />
        </View>

        <View style={styles.hubFrame}>
          <ScrollFxScrollView
            accessibilityElementsHidden={searchingLocal}
            importantForAccessibility={searchingLocal ? 'no-hide-descendants' : 'auto'}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
            onScroll={onScroll}
          >
            <View testID="local-panel-area" style={styles.panelArea} onLayout={(event) => setPanelWidth(event.nativeEvent.layout.width)}>
            <AnimatedButton
              accessibilityRole="link"
              accessibilityLabel="Browse schools and teams"
              haptic="selection"
              contentStyle={styles.directoryEntry}
              onPress={() => router.push('/local/directory')}
            >
              <Ionicons name="school-outline" size={18} color={FOCAL.jadeInk} accessible={false} />
              <Text style={styles.directoryEntryLabel}>Schools and teams</Text>
              <Ionicons name="chevron-forward" size={16} color={FOCAL.jadeInk} accessible={false} />
            </AnimatedButton>
            {hubs.length === 0 ? (
              <EmptyState
            compact
                kicker="Local"
                title="Local boards are paused"
                lede="Local matchups, polls and booster boards are unavailable right now."
                adminHref="/admin/features"
                adminLabel="Open Features"
                accent={FOCAL.jadeInk}
              />
            ) : null}

            <View
              style={[styles.matchesPane, hub !== 'matches' ? styles.hubPaneHidden : undefined]}
              pointerEvents={hub === 'matches' ? 'auto' : 'none'}
            >
              <FilterPills
                items={regionPills}
                value={filterId}
                allowDeselect
                onChange={setFilterId}
                accessibilityLabel="Region filters"
              />

              <Text accessibilityRole="header" style={styles.sectionTitle}>Live matchups</Text>

              {loading ? (
                <View style={styles.loadingBlock}>
                  <ActivityIndicator color={FOCAL.jadeInk} size="large" />
                  <Text style={styles.muted}>Loading live scores…</Text>
                  <MatchupSkeleton />
                  <MatchupSkeleton />
                </View>
              ) : error ? (
                <EmptyState
            compact
                  kicker="Local"
                  title="Couldn’t load games"
                  lede={error}
                  actionLabel="Try again"
                  onAction={() => void refresh()}
                  adminHref="/admin/games"
                  adminLabel="Open Live games"
                  accent={FOCAL.jadeInk}
                />
              ) : filteredGames.length === 0 ? (
                <EmptyState
            compact
                  kicker="Live matchups"
                  title={games.length === 0 ? live.copy.localEmpty : 'No games in this region'}
                  lede={
                    games.length === 0
                      ? 'Games appear here when a matchup is available.'
                      : 'Try another regional tag, or clear the chip.'
                  }
                  adminHref="/admin/games"
                  adminLabel="Open Live games"
                  accent={FOCAL.jadeInk}
                />
              ) : (
                <View testID="local-game-grid" style={styles.list}>
                  {filteredGames.map((game, index) => (
                    <ScrollFxItem key={game.id} index={index} variant="tilt" style={[styles.panelCell, panelCellStyle]}>
                      <GameCard
                        game={game}
                        sponsors={sponsorsForGame(game, sponsors)}
                        onPress={() => openGame(game.id)}
                      />
                    </ScrollFxItem>
                  ))}
                </View>
              )}
            </View>

            <View
              style={[styles.pollStack, hub !== 'polls' ? styles.hubPaneHidden : undefined]}
              pointerEvents={hub === 'polls' ? 'auto' : 'none'}
            >
              <View style={styles.pollHead}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>School polls</Text>
                {schoolFilter ? (
                  <View style={styles.schoolChip}>
                    <Text style={styles.schoolChipLabel}>
                      Polls for {schoolFilter}
                    </Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Clear school poll filter" onPress={() => setSchoolFilter(null)} style={styles.clearButton}>
                      <Text style={styles.schoolChipClear}>✕</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
              <Text style={styles.hubCopy}>Choose a team to add your cheer and see the community’s support.</Text>
              {visiblePolls.length === 0 ? (
                <EmptyState
            compact
                  kicker="School polls"
                  title={schoolFilter ? `No polls for ${schoolFilter}` : 'No school polls yet'}
                  lede={
                    schoolFilter
                      ? 'Clear the school chip or search another high school.'
                      : 'School matchups appear here when a poll is available.'
                  }
                  adminHref="/admin/polls"
                  adminLabel="Open Polls"
                  accent={FOCAL.jadeInk}
                />
              ) : (
                <View testID="local-poll-grid" style={styles.list}>
                {visiblePolls.map((poll, index) => (
                  <ScrollFxItem key={poll.slug} index={index} variant={index % 2 === 0 ? 'slide-left' : 'slide-right'} style={[styles.panelCell, panelCellStyle]}>
                    <CheerPollCard
                      slug={poll.slug}
                      homeLabel={poll.homeLabel}
                      awayLabel={poll.awayLabel}
                    />
                  </ScrollFxItem>
                ))}
                </View>
              )}
            </View>

            <View
              style={[styles.boosterStack, hub !== 'boosters' ? styles.hubPaneHidden : undefined]}
              pointerEvents={hub === 'boosters' ? 'auto' : 'none'}
            >
              <Text accessibilityRole="header" style={styles.sectionTitle}>Team boosters & sponsors</Text>
              <ScrollView
                ref={sponsorRailRef}
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.sponsorRail}
              >
                {live.layouts.sponsorshipModal ? (
                <AnimatedButton
                  accessibilityLabel="+ Become a Team Sponsor"
                  haptic="none"
                  onPress={openSponsorSheet}
                  contentStyle={styles.ctaCard}
                >
                  <Text style={styles.ctaPlus}>+</Text>
                  <Text style={styles.ctaTitle}>Become a Team Sponsor</Text>
                  <Text style={styles.ctaLede}>Silver · Gold · Platinum</Text>
                </AnimatedButton>
                ) : null}
                {sponsors.map((sponsor) => (
                    <SponsorRailCard key={sponsor.id}
                      sponsor={sponsor}
                      tier={sponsorTiers.find(tier => tier.id === sponsor.tier)}
                      highlighted={highlightedSponsorId === sponsor.id}
                      onLayoutX={(x) => {
                        sponsorX.current[sponsor.id] = x;
                      }}
                      onPress={() => selectBooster(sponsor.id)}
                    />
                ))}
              </ScrollView>

              {live.layouts.topBoosters ? <>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Top Aura Boosters</Text>
              <Text style={styles.hubCopy}>
                Tap a card to peek the profile.
              </Text>
              <ScrollFxItem variant="rise">
                <TopAuraBoosters hideTitle />
              </ScrollFxItem>
              </> : null}
            </View>
            </View>
          </ScrollFxScrollView>

          {searchingLocal ? <SearchResultsOverlay
            searchQuery={searchQuery}
            extraHits={extraHits}
            onApplyQuery={setSearchQuery}
            onSelectAthlete={(playerId) => selectAthlete(playerId)}
            onSelectSchool={selectSchool}
            onSelectBooster={(sponsorId) => selectBooster(sponsorId)}
          /> : null}
        </View>
      </View>
      {boosterEntryLoading ? <Text accessibilityLiveRegion="polite" style={styles.hubCopy}>Loading booster…</Text> : null}
      {boosterEntryError ? <View style={{ padding: 12 }}><Text style={styles.hubCopy}>{boosterEntryError}</Text><AnimatedButton accessibilityRole="button" accessibilityLabel="Retry booster" onPress={retryBooster}><Text style={styles.hubCopy}>Retry booster</Text></AnimatedButton></View> : null}
      {boosterLinkUnavailable ? <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}><Text style={styles.hubCopy}>This booster listing is unavailable. Browse the current boosters instead.</Text></View> : null}
      <SponsorDetailSheet
        sponsor={selectedSponsor}
        tier={sponsorTiers.find(tier => tier.id === selectedSponsor?.tier) ?? sponsorTierById(selectedSponsor?.tier ?? 'silver')}
        onClose={() => { entrySequence.current += 1; setSelectedSponsorId(null); setEntrySponsor(null); }}
        onRefresh={() => { void refreshSponsors?.(); }}
        onPolls={live.layouts.cheerPolls ? selectSchool : undefined}
        onSponsor={live.layouts.sponsorshipModal ? () => { setSponsorSheetOpen(true); } : undefined}
      />
      <SponsorshipModal
        visible={sponsorSheetOpen}
        schoolOptions={schoolOptions}
        onClose={() => setSponsorSheetOpen(false)}
        onSponsored={recordSponsorship}
      />
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  // The shared tab shell owns the published/default canvas; don't introduce a Local-only base.
  page: {
    flex: 1,
  },
  topChrome: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  hubFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    position: 'relative',
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  panelArea: { width: '100%', gap: 12 },
  panelCell: { minWidth: 0, flexShrink: 0 },
  panelCellFull: { width: '100%' },
  directoryEntry: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    ...KIT.shadowSoft,
  },
  directoryEntryLabel: { flex: 1, minWidth: 0, color: FOCAL.jadeInk, ...TYPE.button, ...figtree('700') },
  clearButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },

  // UX-19: the one section heading every fan tab shares (was a raw 15pt/800 with a green bar).
  // With the 8pt panel gap: 12pt above, 6pt below (UX-19 spec).
  sectionTitle: {
    ...SECTION_HEADING,
    color: colors.text,
    marginTop: 4,
    marginBottom: -2,
  },
  hubCopy: {
    ...TYPE.body,
    ...figtree('600'),
    color: colors.textMuted,
  },
  pollStack: {
    gap: 12,
  },
  pollHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  schoolChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  schoolChipLabel: {
    flexShrink: 1,
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  schoolChipClear: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  sponsorRail: {
    gap: 6,
    paddingRight: 6,
    paddingBottom: 2,
  },
  ctaCard: {
    width: 132,
    minHeight: 108,
    backgroundColor: FOCAL.mistJade,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: FOCAL.jadeInk,
    padding: 10,
    gap: 4,
    alignItems: 'flex-start',
    justifyContent: 'center',
    ...cardShadow,
  },
  ctaPlus: {
    color: FOCAL.jadeInk,
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
  },
  ctaTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  ctaLede: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  boosterStack: {
    gap: 6,
  },
  hubPaneHidden: {
    display: 'none',
  },
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: 12,
  },
  matchesPane: {
    gap: 6,
  },
  loadingBlock: {
    gap: 10,
    alignItems: 'center',
    paddingTop: 6,
  },
  muted: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  empty: {
    gap: 6,
    paddingVertical: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  retry: {
    marginTop: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.deepGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryLabel: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '800',
  },
});
