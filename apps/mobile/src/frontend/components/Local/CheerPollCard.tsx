/** UX-28 gives polls landing-style night intros, neutral field art and roomy separated identity/share choices.
 * Full team names, policy, selected cue and existing vote/status authority remain; no new motion or game claims.
 * @sideEffects Existing useCheerPoll votes, usage telemetry and haptic feedback.
 */
import { useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type GestureResponderEvent, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { AnimatedPressable } from '@/components/UI/AnimatedPressable';
import { SportField } from '@/components/Effects/SportField';
import { cardShadow, colors, radii, SCOREBOARD_DIGITS } from '@/constants/theme';
import { COMPLIANCE_POLL } from '@/data/legal';
import { useSoftWall } from '@/context/SoftWallContext';
import { useCheerPoll, type CheerSide } from '@/hooks/useCheerPoll';
import { telemetry } from '@/services/TelemetryManager';
import { FOCAL, SPRING_CARD } from '@/theme/motion';
import { DISPLAY_TEXT, figtree, TYPE } from '@/theme/fonts';

type CheerPollCardProps = {
  slug?: string;
  homeLabel?: string;
  awayLabel?: string;
};

type VoteFloat = {
  id: number;
  side: CheerSide;
  x: number;
  y: number;
};

const DEFAULT_HOME = 'Westlake Thunder';
const DEFAULT_AWAY = 'Lone Peak Knights';
const FLOAT_MS = 720;
const FLOAT_RISE = -60;

/**
 * @purpose Live community cheer poll (Westlake Thunder vs Lone Peak Knights). Share bar: jade home /
 *   violet away; LIVE heat stays ember. Chosen side is a white button with an ink border and a visible Selected cue.
 *   Tap springs the bar, Medium haptics, floats +1 Vote ⚡, persists via `cast_cheer_vote`.
 * @param slug `cheer_polls.slug` (featured rivalry is `westlake-lone-peak`).
 * @param homeLabel Home school display name.
 * @param awayLabel Away school display name.
 * @returns Interactive poll card with AnimatedPressable options.
 * @sideEffects `useCheerPoll` Realtime + `cast_cheer_vote`, AsyncStorage vote side, `Haptics.impactAsync(Medium)`.
 */
export function CheerPollCard({
  slug = 'westlake-lone-peak',
  homeLabel = DEFAULT_HOME,
  awayLabel = DEFAULT_AWAY,
}: CheerPollCardProps) {
  const { poll, myVote, vote, status, error, refresh, voteBusy, voteError, queued } = useCheerPoll(slug, homeLabel, awayLabel);
  const { requireAuth } = useSoftWall();
  const rawTotal = poll.home_votes + poll.away_votes;
  const known = status === 'ready' || status === 'missing';
  const disabled = voteBusy || !known;
  const homePct = !known || rawTotal === 0 ? 0 : Math.round((poll.home_votes / rawTotal) * 100);
  const awayPct = !known || rawTotal === 0 ? 0 : 100 - homePct;
  const total = rawTotal;
  const leading: CheerSide | null = homePct === awayPct ? null : homePct > awayPct ? 'home' : 'away';
  const homeWidth = useSharedValue(0);
  const awayWidth = useSharedValue(0);
  const replayFromZero = useRef(false);
  const [trackW, setTrackW] = useState(0);
  const [floats, setFloats] = useState<VoteFloat[]>([]);
  const floatSeq = useRef(0);

  useEffect(() => {
    if (replayFromZero.current) {
      homeWidth.value = 0;
      awayWidth.value = 0;
      replayFromZero.current = false;
    }
    homeWidth.value = withSpring(homePct, SPRING_CARD);
    awayWidth.value = withSpring(awayPct, SPRING_CARD);
  }, [awayPct, awayWidth, homePct, homeWidth]);

  const homeBar = useAnimatedStyle(() => ({
    width: trackW > 0 ? (homeWidth.value / 100) * trackW : 0,
  }));
  const awayBar = useAnimatedStyle(() => ({
    width: trackW > 0 ? (awayWidth.value / 100) * trackW : 0,
  }));

  const handleVote = (side: CheerSide, event?: GestureResponderEvent) => {
    if (disabled || myVote === side) return;
    const x = event?.nativeEvent.locationX ?? 48;
    const y = event?.nativeEvent.locationY ?? 18;
    // One cheer per account (20261022130000): guests sign in first, then the vote lands; signed-in fans vote at once.
    requireAuth({ kind: 'signin', resume: () => castVote(side, x, y) });
  };

  const castVote = (side: CheerSide, x: number, y: number) => {
    telemetry.trackFeature('cheer_poll', 'local');
    void vote(side, () => {
      replayFromZero.current = true;
      try {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      } catch {
        // Web / simulator may not expose a haptics engine.
      }
      const id = ++floatSeq.current;
      setFloats(current => [...current, { id, side, x, y }]);
    });
  };

  const dropFloat = (id: number) => {
    setFloats((current) => current.filter((item) => item.id !== id));
  };

  return (
    <View style={styles.card} accessibilityRole="summary" accessibilityLabel="Cheer poll">
      <View style={styles.header}>
        <View testID="poll-field-decoration" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={styles.headerArt}>
          <SportField color={colors.onVideo} opacity={0.1} labels={false} />
        </View>
      <View style={styles.top}>
        <Text style={styles.kicker}>{status === 'ready' ? 'Live cheer poll' : 'Cheer poll'}</Text>
        {status === 'ready' ? <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.liveLabel}>LIVE</Text>
        </View> : null}
        <Text style={styles.voteCount}>{known ? `${total.toLocaleString()} cheers` : status === 'loading' ? 'Loading…' : 'Totals unavailable'}</Text>
      </View>
      <Text style={styles.title}>Who are you riding with?</Text>
      <Text style={styles.matchup}>
        <Text style={styles.homeName}>{poll.home_label}</Text>
        {'  vs  '}
        <Text style={styles.awayName}>{poll.away_label}</Text>
      </Text>
      </View>
      <View style={styles.body}>
      <Text style={styles.policy}>{COMPLIANCE_POLL}</Text>

      <View accessibilityLiveRegion="polite">
        {status === 'missing' ? <Text style={styles.policy}>No cheers yet. Be the first to cheer.</Text> : null}
        {status === 'unavailable' ? <View style={styles.recovery}>
          <Text style={[styles.policy, styles.recoveryCopy]}>{error}</Text>
          <AnimatedPressable disabled={voteBusy} onPress={() => { void refresh(); }} accessibilityLabel="Retry cheer totals" contentStyle={styles.retry}>
            <Text style={styles.retryLabel}>Retry</Text>
          </AnimatedPressable>
        </View> : null}
        {voteBusy ? <Text style={styles.policy}>Sending cheer…</Text> : queued ? <Text style={styles.policy}>Cheer saved on this device for offline delivery.</Text> : null}
        {voteError ? <Text style={styles.policy}>{voteError}</Text> : null}
      </View>
      <View
        style={styles.track}
        onLayout={(event) => setTrackW(event.nativeEvent.layout.width)}
      >
        <Animated.View style={[styles.homeFill, homeBar]}>
          {/* An internal divider separates real shares without adding width or marking a zero-percent side. */}
          {homePct > 0 && awayPct > 0 ? <View pointerEvents="none" style={styles.trackDivider} /> : null}
        </Animated.View>
        <Animated.View style={[styles.awayFill, awayBar]} />
      </View>

      <View style={styles.actions}>
        <TeamVoteButton
          side="home"
          label={poll.home_label}
          pct={known ? homePct : null}
          disabled={disabled}
          leading={leading === 'home'}
          selected={myVote === 'home'}
          floats={floats}
          onDropFloat={dropFloat}
          onPress={(event) => handleVote('home', event)}
        />
        <TeamVoteButton
          side="away"
          label={poll.away_label}
          pct={known ? awayPct : null}
          disabled={disabled}
          leading={leading === 'away'}
          selected={myVote === 'away'}
          floats={floats}
          onDropFloat={dropFloat}
          onPress={(event) => handleVote('away', event)}
        />
      </View>
      </View>
    </View>
  );
}

function TeamVoteButton({
  side,
  label,
  pct,
  leading,
  selected,
  disabled,
  floats,
  onDropFloat,
  onPress,
}: {
  side: CheerSide;
  label: string;
  pct: number | null;
  leading: boolean;
  selected: boolean;
  disabled: boolean;
  floats: VoteFloat[];
  onDropFloat: (id: number) => void;
  onPress: (event: GestureResponderEvent) => void;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    // Large native text gets the whole row rather than squeezing the team name beside its percentage.
    <View style={[styles.actionFlex, fontScale > 1.3 && styles.actionFull]}>
      {floats
        .filter((item) => item.side === side)
        .map((item) => (
          <CheerVoteFloat key={item.id} x={item.x} y={item.y} side={side} onDone={() => onDropFloat(item.id)} />
        ))}
      <AnimatedPressable
        haptic="none"
        scaleTo={0.94}
        accessibilityLabel={`Cheer ${label}, ${pct === null ? 'totals unavailable' : `${pct}%`}`}
        disabled={disabled}
        accessibilityState={{ selected }}
        onPress={onPress}
        contentStyle={[
          styles.teamBtn,
          side === 'home' ? styles.homeBtn : styles.awayBtn,
          selected && (side === 'home' ? styles.homeChosen : styles.awayChosen),
        ]}
      >
        <View style={styles.teamIdentity}>
        <View style={[styles.teamDot, side === 'home' ? styles.teamDotHome : styles.teamDotAway, selected && styles.teamDotChosen]} />
        <View style={styles.teamCopy}>
          <Text style={[styles.teamBtnLabel, side === 'home' ? styles.homeLabelOn : styles.awayLabelOn]}>
            {label}
          </Text>
          {selected ? <View style={styles.selectionCue}>
            <Ionicons name="checkmark-circle" size={14} color={side === 'home' ? FOCAL.jadeInk : FOCAL.violetInk} accessible={false} />
            <Text style={[styles.selectionLabel, side === 'home' ? styles.homeLabelOn : styles.awayLabelOn]}>Selected</Text>
          </View> : null}
        </View>
        </View>
        <Text style={[side === 'home' ? styles.homePct : styles.awayPct, leading && styles.pctLeading]}>{pct === null ? '—' : `${pct}%`}</Text>
      </AnimatedPressable>
    </View>
  );
}

function CheerVoteFloat({ x, y, side, onDone }: { x: number; y: number; side: CheerSide; onDone: () => void }) {
  const rise = useSharedValue(0);
  const fade = useSharedValue(1);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const style = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: rise.value }],
  }));

  useEffect(() => {
    rise.value = withTiming(FLOAT_RISE, { duration: FLOAT_MS });
    fade.value = withTiming(0, { duration: FLOAT_MS });
    const timer = setTimeout(() => doneRef.current(), FLOAT_MS + 40);
    return () => clearTimeout(timer);
  }, [fade, rise]);

  return (
    <Animated.Text
      pointerEvents="none"
      style={[
        styles.floatBadge,
        side === 'home' ? styles.floatHome : styles.floatAway,
        { left: x - 42, top: y - 12 },
        style,
      ]}
    >
      +1 Vote ⚡
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  recovery: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  recoveryCopy: { flex: 1 },
  retry: { minHeight: 44, minWidth: 64, justifyContent: 'center', alignItems: 'center', borderRadius: radii.md, borderWidth: 1, borderColor: FOCAL.jadeInk, paddingHorizontal: 12 },
  retryLabel: { ...TYPE.body, color: FOCAL.jadeInk },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 0,
    overflow: 'visible',
    ...cardShadow,
  },
  header: { backgroundColor: colors.videoSurface, padding: 16, gap: 8, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg, overflow: 'hidden' },
  headerArt: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  body: { backgroundColor: colors.surface, padding: 16, gap: 12, borderBottomLeftRadius: radii.lg, borderBottomRightRadius: radii.lg },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  kicker: {
    color: FOCAL.islandCyan,
    ...TYPE.caption,
    ...figtree('800'),
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1.5,
    borderColor: FOCAL.ember,
    backgroundColor: FOCAL.mistEmber,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: FOCAL.ember,
  },
  liveLabel: {
    color: FOCAL.emberInk,
    ...TYPE.caption,
    ...figtree('800'),
    letterSpacing: 0.8,
  },
  title: {
    color: colors.onVideo,
    ...TYPE.title,
    ...DISPLAY_TEXT,
    letterSpacing: -0.2,
  },
  matchup: {
    color: colors.onVideoMuted,
    ...TYPE.body,
    ...figtree('600'),
  },
  homeName: {
    color: colors.onVideo,
    ...figtree('900'),
  },
  awayName: {
    color: colors.onVideo,
    ...figtree('900'),
  },
  // Required policy stays fully visible at the same readable size as the matchup copy.
  policy: {
    color: colors.textMuted,
    ...TYPE.body,
    ...figtree('600'),
  },
  track: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: FOCAL.mistViolet,
    borderWidth: 1,
    borderColor: colors.border,
  },
  homeFill: {
    height: 8,
    backgroundColor: FOCAL.jadeInk,
    overflow: 'hidden',
  },
  trackDivider: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.surface,
  },
  awayFill: {
    height: 8,
    backgroundColor: FOCAL.violetInk,
  },
  homePct: {
    ...SCOREBOARD_DIGITS,
    color: FOCAL.jadeInk,
    fontSize: 24,
    lineHeight: 32,
    textAlign: 'center',
  },
  awayPct: {
    ...SCOREBOARD_DIGITS,
    color: FOCAL.violetInk,
    fontSize: 24,
    lineHeight: 32,
    textAlign: 'center',
  },
  pctLeading: {
    fontSize: 26,
  },
  voteCount: {
    marginLeft: 'auto',
    color: colors.onVideoMuted,
    ...TYPE.caption,
    ...figtree('800'),
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    overflow: 'visible',
  },
  // A real width basis wraps choices before identity text is squeezed; enlarged text gets its own row.
  actionFull: { flexBasis: '100%' },
  actionFlex: {
    flexGrow: 1,
    flexBasis: 150,
    minWidth: 140,
    overflow: 'visible',
  },
  teamBtn: {
    minHeight: 80,
    flexDirection: 'column',
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  teamIdentity: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  teamDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
  },
  teamDotHome: {
    backgroundColor: FOCAL.jadeInk,
  },
  teamDotAway: {
    backgroundColor: FOCAL.violetInk,
  },
  homeBtn: {
    borderColor: FOCAL.jadeInk,
    backgroundColor: FOCAL.mistJade,
  },
  awayBtn: {
    borderColor: FOCAL.violetInk,
    backgroundColor: FOCAL.mistViolet,
  },
  homeChosen: {
    backgroundColor: colors.surface,
    borderColor: FOCAL.jadeInk,
    borderWidth: 2.5,
  },
  awayChosen: {
    backgroundColor: colors.surface,
    borderColor: FOCAL.violetInk,
    borderWidth: 2.5,
  },
  teamDotChosen: {
    borderWidth: 2,
    borderColor: colors.surface,
  },
  teamCopy: { flex: 1, minWidth: 0, gap: 3 },
  selectionCue: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 4 },
  selectionLabel: { ...TYPE.caption, ...figtree('700'), flexShrink: 1, textAlign: 'center' },
  teamBtnLabel: {
    color: colors.text,
    ...TYPE.button,
    ...figtree('800'),
    textAlign: 'center',
    minWidth: 0,
  },
  homeLabelOn: {
    color: FOCAL.jadeInk,
  },
  awayLabelOn: {
    color: FOCAL.violetInk,
  },
  floatBadge: {
    position: 'absolute',
    width: 84,
    zIndex: 4,
    textAlign: 'center',
    fontSize: 13,
    ...figtree('800'),
  },
  floatHome: {
    color: FOCAL.jadeInk,
  },
  floatAway: {
    color: FOCAL.violetInk,
  },
});
