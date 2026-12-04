/** PROFILE-CREW-02 uses actual account summaries for known profiles, retaining legacy graphs only for unclaimed roster subjects. PROFILE-CREW-01 opens read-only member lists from counts; community Crew never uses a favorite athlete graph. Guest Join resumes only its mounted athlete, and unknown Crew loads offer Retry. UX-13 readable shared type preserves every action and required notice.
 * UX-36 keeps Riding as Flex and groups truthful Crew/Squad connections separately with bounded wrapping/recovery.
 * UX-32 skips hidden/reduced teammate decoration and cancels its full-variant loop; Crew/data/actions remain authoritative.
 * The count row under the athlete hero: Seki, Riding, Crew and Squad, with the Join control at the end of the row
 * and the pulsing Teammates badge for a mutual follow (split out of AthleteProfileView.tsx for R4-03; behaviour unchanged).
 * The parent passes peak Seki / Flex; Crew and Squad come from `useCrew`, and Join goes through the soft wall.
 * @sideEffects `useCrew` RPC and toggle; SoftWall on Join.
 */
import { useEffect, useRef, useState } from 'react';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AnimatedButton } from '@/components/UI/AnimatedButton';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { colors, radii, SCOREBOARD_DIGITS } from '@/constants/theme';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { useAuth } from '@/context/AuthContext';
import { useSoftWall } from '@/context/SoftWallContext';
import {
  IN_CREW_LABEL,
  JOIN_CREW_LABEL,
  TEAMMATES_BADGE,
} from '@/data/crew';
import { useCrew } from '@/hooks/useCrew';
import { ProfileAccountCrewControls } from '@/components/Profile/ProfileAccountCrewControls';
import { ProfileCrewSheet } from '@/components/Profile/ProfileCrewSheet';
import type { CrewDirection } from '@/lib/crewDirectory';
import { formatCompactCount } from '@/lib/hype';
import type { Player } from '@/types/database';
import { FOCAL } from '@/theme/motion';
import { TYPE, figtree } from '@/theme/fonts';

/**
 * @purpose Seki, Riding, Crew, and Squad as separate counts on one compact line. Join sits at the end of the row.
 * @param player Athlete whose Crew graph we load.
 * @param sekiCount Peak Seki on this athlete.
 * @param flexCount Peak Flex on this athlete.
 * @param showCrew When false, the Crew column is omitted.
 * @sideEffects `useCrew` RPC; SoftWall on Join.
 */
export function ProfileStatRow({
  player,
  sekiCount,
  flexCount,
  showCrew,
  community = false,
  subjectProfileId,
  name,
  onOpenAthlete,
}: {
  player: Player;
  sekiCount: number;
  flexCount: number;
  showCrew: boolean;
  community?: boolean;
  subjectProfileId?: string;
  name?: string;
  onOpenAthlete?: (id: string) => void;
}) {
  const { profile, user, isGuest, isSessionCurrent } = useAuth();
  const { live } = useAppRuntime();
  const { requireAuth } = useSoftWall();
  const crew = useCrew(community || subjectProfileId ? undefined : player.id);
  const subject = community ? { profileId: subjectProfileId } : { athleteId: player.id };
  const identity = `${user?.id ?? 'guest'}/${community ? 'profile' : 'athlete'}:${community ? subjectProfileId ?? '' : player.id}`;
  const lifetime = useRef({ identity, guard: isSessionCurrent, showCrew });
  if (lifetime.current.identity !== identity || lifetime.current.guard !== isSessionCurrent || lifetime.current.showCrew !== showCrew) lifetime.current = { identity, guard: isSessionCurrent, showCrew };
  const scope = lifetime.current;
  const [open, setOpen] = useState<{ scope: typeof scope; direction: CrewDirection } | null>(null);
  const openList = (direction: CrewDirection) => {
    if (lifetime.current !== scope || !(isSessionCurrent?.() ?? true)) return;
    if (!user?.id || isGuest || user.is_anonymous) { requireAuth({ kind: 'signin', resume: () => undefined }); return; }
    setOpen({ scope, direction });
  };
  const isOwn = Boolean(profile?.player_id && profile.player_id === player.id);

  const onJoin = () => {
    requireAuth({
      kind: 'crew',
      athleteName: player.name,
      athleteId: player.id,
      resume: () => {
        if (crew.signedIn === false) crew.resumeGuestJoin();
        else void crew.toggle();
      },
    });
  };

  const showJoin = showCrew && live.buttons.crew && !isOwn && !community;

  const join = showJoin ? (
    crew.mutual ? (
      <TeammatesBadge onPress={onJoin} disabled={crew.busy || crew.loading || Boolean(crew.error)} compact />
    ) : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={crew.following ? IN_CREW_LABEL : JOIN_CREW_LABEL}
        accessibilityState={{ disabled: crew.busy || crew.loading || Boolean(crew.error), selected: crew.following }}
        disabled={crew.busy || crew.loading || Boolean(crew.error)}
        haptic="medium"
        hitSlop={8}
        onPress={onJoin}
        style={[styles.joinIcon, crew.following && styles.joinIconOn]}
      >
        <Ionicons
          name={crew.following ? 'checkmark' : 'flash'}
          size={15}
          color={crew.following ? FOCAL.jadeInk : '#FFFFFF'}
        />
      </Pressable>
    )
  ) : null;

  return (
    <>
    <View style={styles.statRow}>
      {/* Reaction and connection groups wrap together, rather than scattering small counters across a wide hero. */}
      <View style={styles.reactionGroup}>
      <ProfileCount value={sekiCount} label="Seki" color={FOCAL.cyanInk} accessibilityLabel={`${formatCompactCount(sekiCount)} Seki`} />
      <ProfileCount value={flexCount} label="Riding" color={FOCAL.goldInk} accessibilityLabel={`${formatCompactCount(flexCount)} riding with ${player.name}`} />
      </View>
      {showCrew && subjectProfileId ? <View style={styles.socialGroup}><ProfileAccountCrewControls profileId={subjectProfileId} name={name ?? player.name} /></View> : showCrew ? (
        <View style={styles.socialGroup}>
        <View style={styles.legacyMetrics}>
          <ProfileCount
            value={community ? undefined : crew.loading || crew.error ? null : crew.crew_count}
            label="Crew" color={FOCAL.jadeInk}
            accessibilityLabel={community ? 'View your Crew' : `View ${player.name}’s Crew`}
            onPress={() => openList(community ? 'following' : 'followers')}
          />
          {!community ? <ProfileCount
            value={crew.loading || crew.error ? null : crew.squad_count}
            label="Squad" color={colors.text}
            accessibilityLabel={`View ${player.name}’s Squad`}
            onPress={() => openList('following')}
          /> : null}
        </View>
          {crew.error ? <View style={styles.recovery} accessibilityLiveRegion="polite"><Text style={styles.recoveryText}>Couldn’t load or update connections.</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry Crew" onPress={() => void crew.refresh()} style={styles.retry}><Text style={styles.statLabel}>Retry</Text></Pressable></View> : join ? <View style={styles.joinCell}>{join}</View> : null}
        </View>
      ) : null}
    </View>
    <ProfileCrewSheet visible={Boolean(showCrew && open?.scope === scope && user?.id && !isGuest && (isSessionCurrent?.() ?? true))}
      subject={subject} name={name ?? player.name} initialDirection={open?.direction ?? 'followers'} community={community}
      onClose={() => { if (lifetime.current === scope) setOpen(null); }} onOpenAthlete={onOpenAthlete} />
    </>
  );
}

function ProfileCount({
  value,
  label,
  color,
  accessibilityLabel,
  onPress,
}: {
  value: number | null | undefined;
  label: string;
  color: string;
  accessibilityLabel: string;
  onPress?: () => void;
}) {
  const body = <>
    {value === undefined ? <Ionicons name="people-outline" size={16} color={color} /> : <Text style={[styles.statValue, { color }]}>{value === null ? '—' : formatCompactCount(value)}</Text>}
    <Text style={styles.statLabel}>{label}</Text>
  </>;
  return onPress ? <Pressable style={[styles.stat, { minHeight: 44, minWidth: 44 }]} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
    accessibilityHint="Opens searchable Crew lists" onPress={onPress}>{body}</Pressable>
    : <View style={styles.stat} accessibilityRole="text" accessibilityLabel={accessibilityLabel}>{body}</View>;
}

function TeammatesBadge({
  onPress,
  disabled,
  compact = false,
}: {
  onPress: () => void;
  disabled: boolean;
  compact?: boolean;
}) {
  const reduced = useReduceMotion();
  const pulse = useSharedValue(0.42);
  // Compact Crew shows only the icon, not this decorative glow; don't run a hidden infinite animation.
  useEffect(() => {
    if (compact || reduced) { cancelAnimation(pulse); pulse.value = 0.42; return; }
    pulse.value = withRepeat(withTiming(1, { duration: 1400 }), -1, true);
    return () => cancelAnimation(pulse);
  }, [pulse, compact, reduced]);

  const glowStyle = useAnimatedStyle(() => reduced ? ({ opacity: 0.6, transform: [{ scale: 1 }] }) : ({
    opacity: pulse.value,
    transform: [{ scale: 0.92 + pulse.value * 0.12 }],
  }));

  return (
    <AnimatedButton
      accessibilityRole="button"
      accessibilityLabel={TEAMMATES_BADGE}
      disabled={disabled}
      haptic="light"
      onPress={onPress}
      style={styles.teammatesWrap}
      contentStyle={[styles.teammatesHit, compact && styles.teammatesHitCompact]}
    >
      {compact ? (
        <View style={styles.joinIcon}>
          <Ionicons name="people" size={18} color="#FFFFFF" />
        </View>
      ) : (
        <>
          <Reanimated.View pointerEvents="none" style={[styles.teammatesGlow, glowStyle]} />
          <View style={styles.teammatesBadge}>
            <Text style={styles.teammatesLabel} numberOfLines={1}>
              {TEAMMATES_BADGE}
            </Text>
          </View>
        </>
      )}
    </AnimatedButton>
  );
}

const styles = StyleSheet.create({
  statRow: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'flex-start',
    width: '100%', maxWidth: 720, gap: 12, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: 'rgba(15,20,22,0.08)',
  },
  reactionGroup: { flexDirection: 'row', gap: 8, flexGrow: 1, flexShrink: 1, flexBasis: 180, maxWidth: 260 },
  socialGroup: { flexGrow: 1, flexShrink: 1, flexBasis: 260, maxWidth: 360, minWidth: 0, gap: 6 },
  legacyMetrics: { flexDirection: 'row', gap: 8 },
  recovery: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  recoveryText: { ...TYPE.caption, ...figtree('500'), color: colors.textMuted, flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  retry: { minWidth: 44, minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  stat: {
    flex: 1, minWidth: 44, minHeight: 64, maxWidth: 126, alignItems: 'center', justifyContent: 'center',
    gap: 2, paddingHorizontal: 8, paddingVertical: 10, borderRadius: 14, backgroundColor: FOCAL.mistSlate,
  },
  statValue: { ...figtree('400'),
    ...SCOREBOARD_DIGITS,
    ...TYPE.body,

  },
  statLabel: {
    color: colors.text,
    ...TYPE.caption,
    ...figtree('800'),
    textAlign: 'center',
  },
  joinCell: { alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center' },
  // Fixed44pt icon target keeps the15pt visual mark compact.
  joinIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: FOCAL.jadeInk,
  },
  joinIconOn: { minHeight: 44,
    backgroundColor: FOCAL.mistJade,
    borderWidth: 1.5,
    borderColor: FOCAL.jadeInk,
  },
  squadHint: {
    color: colors.textMuted,
    ...TYPE.caption,
    ...figtree('700'),
    textAlign: 'center',
  },
  crewBlock: {
    gap: 0,
  },
  crewCounts: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: FOCAL.mistGold,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'rgba(138,100,0,0.22)',
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 4,
  },
  crewStat: {
    flexShrink: 0,
    minWidth: 64,
    alignItems: 'center',
    gap: 0,
    paddingHorizontal: 4,
  },
  crewValue: {
    color: colors.text,
    ...TYPE.body,
    ...figtree('800'),
  },
  crewLabel: {
    color: FOCAL.goldInk,
    ...TYPE.caption,
    ...figtree('800'),
    textAlign: 'center',
  },
  crewDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(138,100,0,0.22)',
  },
  crewCta: {
    flex: 1,
    marginLeft: 4,
  },
  // Gold is for awards only (Lovable plan); Join Crew is a jade tint action.
  joinCrew: {
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  joinCrewLabel: {
    color: colors.primary,
    ...TYPE.body,
    ...figtree('800'),
  },
  inCrew: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: FOCAL.goldInk,
  },
  inCrewLabel: {
    color: FOCAL.goldInk,
  },
  teammatesWrap: {
    alignSelf: 'stretch',
  },
  teammatesHit: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teammatesHitCompact: {
    minHeight: 44,
    // AnimatedButton has no hitSlop, so the mutual-follow badge keeps a full 44pt width itself.
    minWidth: 44,
  },
  teammatesGlow: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,215,0,0.28)',
  },
  teammatesBadge: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: FOCAL.ember,
    backgroundColor: FOCAL.mistEmber,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  teammatesBadgeCompact: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  teammatesLabel: {
    color: FOCAL.emberInk,
    ...TYPE.body,
    ...figtree('800'),
    letterSpacing: 0.3,
  },
  teammatesLabelCompact: { ...figtree('400'),
    ...TYPE.caption,
  },
});
