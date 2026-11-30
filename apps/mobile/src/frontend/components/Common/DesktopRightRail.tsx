/** UX-26 keeps navigation on the left and the right for eligible game/community context only.
 * Source hooks, exact summary values and retry behavior remain; native uses its existing screens.
 */
import { type Href, usePathname, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AppRuntimeConfig } from '@/lib/runtime';

import { useLiveScores } from '@/hooks/useLiveScores';
import { useAuraBoosters } from '@/hooks/useAuraBoosters';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { colors, space } from '@/constants/theme';
import { FONT, TYPE } from '@/theme/fonts';
import type { Game } from '@/types/database';

type Navigate = (href: Href) => void;

function scoreLine(game: Game): string {
  const home = game.home_score ?? 0;
  const away = game.away_score ?? 0;
  const status = game.status || '';
  if (status === 'Final') return `${home}–${away} · Final`;
  const clock = game.clock?.trim();
  const quarter = game.quarter?.trim() || status;
  if (clock) return `${home}–${away} · ${quarter} ${clock}`;
  if (quarter) return `${home}–${away} · ${quarter}`;
  return `${home}–${away}`;
}

function teamPair(game: Game): string {
  const home = game.home_team?.trim() || game.home_school?.trim() || 'Home';
  const away = game.away_team?.trim() || game.away_school?.trim() || 'Away';
  return `${home} vs ${away}`;
}

/** Only an eligible, visible panel subscribes to the existing scoreboard source. */
function LiveMatchupsPanel({ navigate, excludeGameId }: { navigate: Navigate; excludeGameId?: string }) {
  const { visibleGames, loading, error, refresh } = useLiveScores();
  const games = visibleGames.filter(game => game.id !== excludeGameId).slice(0, 3);
  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.panelTitle}>Live matchups</Text>
    {loading ? <ActivityIndicator accessibilityLabel="Loading matchups" color={colors.primary} /> : null}
    {error ? <>
      <Text accessibilityRole="alert" style={styles.muted}>{error}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Retry scoreboard" disabled={loading}
        accessibilityState={{ disabled: loading }} onPress={() => void refresh()} style={styles.linkBtn}>
        <Text style={styles.linkText}>Try again</Text>
      </Pressable>
    </> : null}
    {!loading && !error && games.length === 0 ? <Text style={styles.muted}>{excludeGameId ? 'No other live or upcoming games to show.' : 'No live or upcoming games to show.'}</Text> : null}
    {!error ? games.map(game => <Pressable key={game.id} onPress={() => navigate(`/local/game/${game.id}` as Href)}
      accessibilityRole="link" accessibilityLabel={`${teamPair(game)}. ${scoreLine(game)}. Open game.`} style={styles.row}>
      <Text style={styles.rowMain}>{teamPair(game)}</Text>
      <Text style={styles.rowMeta}>{scoreLine(game)}</Text>
    </Pressable>) : null}
    <Pressable onPress={() => navigate('/local')} accessibilityRole="link" accessibilityLabel="Open Local" style={styles.linkBtn}>
      <Text style={styles.linkText}>See more in Local</Text>
    </Pressable>
  </View>;
}

/** The existing community source retains its own loading and fallback contract. */
function CommunityPanel() {
  const { boosters, loading } = useAuraBoosters();
  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.panelTitle}>Top Aura Boosters</Text>
    <Text style={styles.muted}>Aura is earned by posting, cheering and showing up — never by giving money.</Text>
    {loading ? <ActivityIndicator accessibilityLabel="Loading boosters" color={colors.primary} /> : null}
    {!loading && boosters.length === 0 ? <Text style={styles.muted}>No boosters to show yet.</Text> : null}
    {boosters.slice(0, 5).map((booster, index) => <View key={booster.id} style={styles.row}>
      <Text style={styles.rowMain}>{index + 1}. {booster.full_name}</Text>
      <Text style={styles.rowMeta}>{booster.aura_points} pts</Text>
    </View>)}
  </View>;
}

/** Pure presentation policy shared with the shell; no fetch is needed to decide whether extras have a purpose. */
export function desktopExtrasPanels(pathname: string, live: Pick<AppRuntimeConfig, 'tabs' | 'layouts'>) {
  const localHub = pathname === '/local' || pathname === '/local/index';
  const showLocalSummaries = live.tabs.local !== false && !localHub;
  return {
    matchups: showLocalSummaries && live.layouts.liveMatches !== false,
    boosters: showLocalSummaries && live.layouts.topBoosters !== false,
  };
}

/** The right side provides context, not another menu; navigation destinations stay in the left rail. */
export function DesktopRightRail({ drawer = false, onNavigate }: { drawer?: boolean; onNavigate?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const { live } = useAppRuntime();
  const panels = desktopExtrasPanels(pathname, live);
  const gameId = pathname.startsWith('/local/game/') ? pathname.slice('/local/game/'.length).split('/')[0] : undefined;
  const navigate: Navigate = href => { router.push(href); onNavigate?.(); };
  if (!panels.matchups && !panels.boosters) return null;
  return <View style={[styles.root, drawer && styles.drawerRoot]} accessibilityLabel="Extras">
    <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.lede}>Stay close to the action.</Text>
      {panels.matchups ? <LiveMatchupsPanel navigate={navigate} excludeGameId={gameId} /> : null}
      {panels.boosters ? <CommunityPanel /> : null}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  drawerRoot: { width: '100%', flex: 1 },
  root: {
    width: 288,
    flexShrink: 0,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
    backgroundColor: colors.background,
  },
  scrollFlex: {
    flex: 1,
  },
  scroll: {
    padding: space.md,
    gap: space.md,
    paddingBottom: space.xl,
  },
  lede: {
    fontFamily: FONT.regular,
    ...TYPE.caption,
    color: colors.textMuted,

  },
  panel: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    padding: space.md,
    gap: space.sm,
  },
  panelTitle: {
    fontFamily: FONT.bold,
    ...TYPE.body,
    color: colors.text,
  },
  muted: {
    fontFamily: FONT.regular,
    ...TYPE.caption,
    color: colors.textMuted,

  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingVertical: 6,
    minHeight: 44,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT.medium,
    ...TYPE.body,
    color: colors.text,
  },
  rowMeta: {
    flexShrink: 1,
    fontFamily: FONT.semibold,
    ...TYPE.caption,
    color: colors.primary,
  },
  linkBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.primary,
    minHeight: 44,
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: FONT.semibold,
    ...TYPE.body,
    color: colors.primary,
  },
});
