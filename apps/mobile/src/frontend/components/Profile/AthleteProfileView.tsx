/** PROFILE-CREW-01 gives Crew a private member browser and routes owner community lists by account, not favorite player.
 * UX-21 puts playable Highlights first for visitors and enables the already-visible public photo preview.
 * UX-19: Story / Highlights use the shared 16pt section heading, Story is a borderless 12pt card and Share is a compact
 * jade-mist control, so owner tools stop outweighing the profile.
 * UX-23 wraps whole section controls by their content so small screens and larger text never force six equal slots.
 * UX-13 readable shared type preserves every action and required notice.
 * The public athlete page shown at /user/[id]: hero card, Aura trading card, crew and teammate badges, Rally,
 * filmer card, the viewer's "Learn {sport} with {name}" trivia card (QUIZ-03), and direct Highlights / Stats / Goals /
 * Vault / owner Manage navigation. QUIZ-05: the Learn card also receives the athlete's player id (a server-validated
 * hint for that trivia round).
 * Used by both the fan tab's own profile and any athlete opened from elsewhere. `onOpenClip` lets other
 * components (for example a Rally thank-you) jump to a specific clip in the Highlights tab.
 * Story names only the existing caller-visible authored text and social links in that same Highlights pane.
 * MULTISPORT-01: temporary sport chips select independent credentials/stats and recorded media; primary field art stays fixed.
 * Own-gallery loading/refusal and Retry stay distinct from a confirmed empty collection.
 * PROFILE-CREW-02 carries the actual public/own profile ID into account Crew controls.
 * R4-03 split (behaviour unchanged): the hero count row lives in `ProfileStatRow.tsx`, the Aura card sheet in `AuraCardFlipModal.tsx`.
 * @sideEffects Reads athlete, crew, school badge, leaderboard and reel data through hooks / lib.
 */

import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSchoolBadge } from '@/hooks/useSchoolBadge';
import { useSheetFrame } from '@/hooks/useSheetFrame';

import { VaultLockedCard } from '@/components/Profile/ExclusivePaywall';
import { AthleteReelManager } from '@/components/Profile/AthleteReelManager';
import { AthleteStatsTab } from '@/components/Profile/AthleteStatsTab';
import { AuraCardFlipModal } from '@/components/Profile/AuraCardFlipModal';
import { AuraTradingCard } from '@/components/Profile/AuraTradingCard';
import { LockerRoomWishlist } from '@/components/Profile/LockerRoomWishlist';
import { AccountTagInbox } from '@/components/Profile/AccountTagInbox';
import { ReceivedMaloPanel } from '@/components/Profile/ReceivedMaloPanel';
import { RallyCard } from '@/components/Rally/RallyCard';
import { ProfileHeroAvatar } from '@/components/Profile/ProfileHeroAvatar';
import { ProfileStatRow } from '@/components/Profile/ProfileStatRow';
import { SportIcon } from '@/components/UI/SportIcon';
import { ShareQrModal } from '@/components/Profile/ShareQrModal';
import { SubscriberQnA } from '@/components/Profile/SubscriberQnA';
import { TeamRosterStrip } from '@/components/Profile/TeamRosterStrip';
import { VaultLockCard } from '@/components/Profile/VaultLockCard';
import { TaggedReelGrid } from '@/components/Profile/TaggedReelGrid';
import { AnimatedButton } from '@/components/UI/AnimatedButton';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { cardShadow, colors, KIT, radii, space } from '@/constants/theme';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { useAuth } from '@/context/AuthContext';
import { isClipVaultOnly } from '@/data/exclusive';
import {
  HIGHLIGHT_TAB_LABEL,
  STATS_TAB_LABEL,
  VAULT_TAB_LABEL,
  type HighlightClip,
} from '@/data/highlights';
import { TAGLINE_HEADLINE } from '@/data/malo';
import { SHARE_FUND_CTA } from '@/data/share';
import { applyAthleteStatsPlaybook, emptyAthleteStats, type AthleteStatsBundle } from '@/data/athleteStats';
import { isWishlistFunded } from '@/data/wishlist';
import type { VerificationStatus } from '@/data/verification';
import { useSportConfigs } from '@/hooks/useSportConfigs';
import { fetchAthleteHighlightViews } from '@/lib/leaderboards';
import { nonEmptySocialLinks, resolveSocialLinkUrl, socialLinkLabel } from '@/lib/socialLinks';
import type { Player, ProfileSocialLinks, UserRole } from '@/types/database';
import type { ReelHype } from '@/lib/reels';
import type { AthleteSportEntry } from '@/lib/athleteSports';
import { VaultLibraryPanel } from '@/components/Profile/VaultLibraryPanel';
import { isVaultSealed } from '@/lib/vault';
import { fetchWishlistItems } from '@/lib/wishlist';
import { FOCAL } from '@/theme/motion';
import { ProfileFriendActions } from '@/components/Profile/ProfileFriendActions';
import { LearnSportCard } from '@/components/SportQuiz/LearnSportCard';
import { MoreText } from '@/components/UI/MoreText';
import { SECTION_HEADING, TYPE, figtree } from '@/theme/fonts';

export type AthleteProfileTab = 'highlights' | 'stats' | 'goals' | 'vault' | 'team' | 'manage';

const PROFILE_TABS: { id: AthleteProfileTab; label: string }[] = [
  { id: 'highlights', label: HIGHLIGHT_TAB_LABEL },
  { id: 'stats', label: STATS_TAB_LABEL },
  { id: 'goals', label: 'Goals' },
  { id: 'vault', label: VAULT_TAB_LABEL },
  { id: 'team', label: 'Team' },
  { id: 'manage', label: 'Manage' },
];

type AthleteProfileViewProps = {
  player: Player;
  clips: HighlightClip[];
  /** Own-gallery read failure must remain distinct from a confirmed empty gallery. */
  clipRead?: { loading: boolean; error: string | null; retry: () => void };
  stats: AthleteStatsBundle;
  statsLoading?: boolean;
  primarySport?: string | null;
  displaySport?: string | null;
  sportEntries?: AthleteSportEntry[];
  onDisplaySportChange?: (sport: string | null) => void;
  name: string;
  /** Public visibility flag prevents roster fallback/confirmed crest from restoring a hidden school. */
  schoolVisible?: boolean;
  username?: string | null;
  jersey?: string | number;
  bio?: string;
  /** Real, user-authored about-me text (`profiles.bio`) — separate from `bio` above, which is an
   * auto-generated position/school summary line shown only on the flip-card back face. Rendered
   * as the "Story" section within Highlights when present. */
  aboutBio?: string | null;
  /** `profiles.social_links`, already visibility-filtered by the caller for a public sheet. */
  socialLinks?: ProfileSocialLinks | null;
  role?: UserRole;
  roles?: string[] | null;
  auraPoints: number;
  teamName?: string | null;
  mascot?: string | null;
  divisionBadge?: string | null;
  subscriberCrest?: boolean;
  totalTipsReceived?: number;
  totalTipsDropped?: number;
  pollVotes?: number;
  sekiCount?: number;
  subscribed?: boolean;
  manageVault?: boolean;
  tipping?: boolean;
  vaultBusy?: boolean;
  vaultLocked?: boolean | null;
  vaultLockBusy?: boolean;
  /** School roster for Active Team Roster under Highlights. */
  rosterPlayers?: Player[];
  /** Athletes see Claimed / Unclaimed on the roster. */
  showClaimBadges?: boolean;
  /** Controlled Aura trading-card flip sheet (hamburger / hero control). */
  auraCardOpen?: boolean;
  onAuraCardOpenChange?: (open: boolean) => void;
  verificationStatus?: VerificationStatus;
  schoolClaimed?: boolean;
  onClaimVerification?: () => void;
  avatarUrl?: string | null;
  canEditAvatar?: boolean;
  /** True only on the visitor route; a photo preview also needs a privacy-filtered source. */
  viewerProfile?: boolean;
  previewAvatar?: boolean;
  subjectProfileId?: string;
  /** Explicit current hydrated/filtered profile ID from the route; never a roster/name inference. */
  vaultLibraryProfileId?: string;
  onAvatarUploaded?: (url: string) => void;
  /** Hide the nested stack title — back chevron on public `/user/[id]`. */
  onBack?: () => void;
  /** Own hub account hamburger. Public sheets omit this. */
  headerRight?: ReactNode;
  onDropMalo?: () => void;
  /** `qr_link` when this sheet was opened from a gift QR, so locker chip-ins keep that arrival. */
  tipEntry?: 'in_app' | 'qr_link';
  leading?: ReactNode;
  actions?: ReactNode;
  trailing?: ReactNode;
  /** Existing caller-supplied Filmer content belongs only to the Highlights section. */
  highlightsFooter?: ReactNode;
  /** UX-43 own-account Stats when no athlete credentials exist; public routes omit it. */
  ownStats?: ReactNode;
  /** UX-43 own web profile: Upload sits beside the section tabs; native keeps the dock ＋. */
  onUpload?: () => void;
  onOpenAthlete?: (playerId: string) => void;
  onHypeChange?: (reelId: string, hype: ReelHype) => void;
  onBacked?: (nextCount: number) => void;
  onVaultChange?: (reelId: string, vaultOnly: boolean) => void;
  onFlashUnlock?: (reelId: string, until: string) => void;
  onUnlockVault?: () => void;
  onVaultLockChange?: (locked: boolean) => void;
};

/**
 * @purpose One athlete sheet for the Profile tab and `/user/[id]`: hero, Crew, compact Donate/Share and direct Highlights / Stats / Goals / Vault / Manage sections.
 * UX-43 adds own Stats parity for non-athlete accounts and a web Upload action beside the section tabs.
 * VAULT-02 adds an explicitly scoped metadata library; existing one-time access stays separate and unchanged.
 * UX-40 mounts caller-supplied Filmer content only under Highlights, never below Vault/Manage/Stats.
 * @param onBack Public sheet back control (stack header is hidden so chrome matches the hub).
 * @param headerRight Own-hub account menu, rendered on the compact hero identity row (not a separate nav bar).
 * @param onDropMalo Donate — hidden on your own claimed row. One-time Exclusive stays on the Vault tab and a locked Highlight.
 * @sideEffects Child grids / vault / Q&A / `useCrew`; wishlist lights Flip-card glow when opened; `ShareQrModal`; own-hub `ProfileAvatarPicker`.
 */
export function AthleteProfileView({
  player,
  clips,
  clipRead,
  stats,
  statsLoading = false,
  primarySport,
  displaySport,
  sportEntries = [],
  onDisplaySportChange,
  name,
  schoolVisible = true,
  username,
  jersey,
  bio,
  aboutBio,
  socialLinks,
  role,
  roles,
  auraPoints,
  teamName,
  mascot,
  divisionBadge,
  subscriberCrest = false,
  totalTipsReceived = 0,
  totalTipsDropped = 0,
  pollVotes = 0,
  sekiCount = 0,
  subscribed = false,
  manageVault = false,
  tipping = false,
  vaultBusy = false,
  vaultLocked,
  vaultLockBusy = false,
  rosterPlayers = [],
  showClaimBadges = false,
  auraCardOpen,
  onAuraCardOpenChange,
  verificationStatus = 'unverified',
  schoolClaimed = false,
  onClaimVerification,
  avatarUrl,
  canEditAvatar = false,
  viewerProfile = false,
  previewAvatar = false,
  subjectProfileId,
  vaultLibraryProfileId,
  onAvatarUploaded,
  onBack,
  headerRight,
  onDropMalo,
  tipEntry,
  leading,
  actions,
  trailing,
  highlightsFooter,
  ownStats,
  onUpload,
  onOpenAthlete,
  onHypeChange,
  onBacked,
  onVaultChange,
  onFlashUnlock,
  onUnlockVault,
  onVaultLockChange,
}: AthleteProfileViewProps) {
  const insets = useSafeAreaInsets();
  const frame = useSheetFrame();
  const { live } = useAppRuntime();
  const { profile } = useAuth();
  const { configFor } = useSportConfigs();
  const athleteIdentity = role === 'athlete' || Boolean(roles?.includes('athlete'));
  // Matching display names are not proof that another roster row owns the viewer's credentials.
  const ownCredentials = athleteIdentity && Boolean(profile?.player_id && profile.player_id === player.id);
  const editAvatar = Boolean(canEditAvatar && (ownCredentials || headerRight));
  const ownerTools = ownCredentials || Boolean(headerRight);
  const primary = primarySport?.trim() || (ownCredentials ? profile?.athlete_sport?.trim() : '') || stats.career.sport;
  const selectedEntry = sportEntries.find(entry => entry.sport === displaySport);
  const selectedSport = selectedEntry?.sport || primary;
  const sportStats = applyAthleteStatsPlaybook(
    selectedSport.trim().toLowerCase() === stats.career.sport.trim().toLowerCase()
      ? stats : emptyAthleteStats(player, selectedSport),
    configFor(selectedSport),
  );
  const maloAmount = live.catalog.maloAmounts[0] ?? 5;
  const showFanSupport = !ownCredentials && !headerRight && Boolean(onDropMalo && live.buttons.malo);
  const showDonateTagline = showFanSupport && athleteIdentity && Boolean(onDropMalo && live.buttons.malo);
  const [tab, setTab] = useState<AthleteProfileTab>('highlights');
  const [openClipId, setOpenClipId] = useState<string | null>(null);
  const [wishlistFulfilled, setWishlistFulfilled] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const schoolBadge = useSchoolBadge(athleteIdentity && schoolVisible ? player.id : null);
  const [highlightViews, setHighlightViews] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    setHighlightViews(null);
    void fetchAthleteHighlightViews(player.id).then((total) => {
      if (alive) setHighlightViews(total);
    });
    return () => {
      alive = false;
    };
  }, [player.id]);
  const [internalFlip, setInternalFlip] = useState(false);
  const flipOpen = auraCardOpen ?? internalFlip;
  const setFlipOpen = onAuraCardOpenChange ?? setInternalFlip;

  const displayClips = useMemo(() => clips.filter(clip => !displaySport || clip.sport === displaySport), [clips, displaySport]);
  const publicClips = useMemo(() => displayClips.filter((clip) => !isClipVaultOnly(clip)), [displayClips]);
  // Public callers already filter these fields; a new section must never fall back to viewer or roster data.
  const storyText = aboutBio?.trim();
  const visibleSocialLinks = nonEmptySocialLinks(socialLinks);
  const sekiPeak = Math.max(player.seki_count ?? 0, sekiCount, ...publicClips.map((clip) => clip.sekiCount ?? 0));
  const flexPeak = Math.max(player.flex_count ?? 0, ...publicClips.map((clip) => clip.flexCount ?? 0));
  // Rally thank-you can point at one of the athlete's own confirmed clips ("what it paid for").
  const rallyClips = useMemo(
    () =>
      publicClips
        .filter((clip) => clip.playerId === player.id && clip.tagStatus !== 'pending' && clip.tagStatus !== 'rejected')
        .map((clip) => ({ id: clip.id, title: clip.tag })),
    [player.id, publicClips],
  );
  const vaultClips = useMemo(() => displayClips.filter((clip) => isClipVaultOnly(clip)), [displayClips]);
  const sealed = isVaultSealed(vaultLocked);
  const vaultUnlocked = manageVault || subscribed || !sealed;
  const schoolLabel = schoolVisible ? teamName?.trim() || player.school_name : '';
  const tabs = PROFILE_TABS.filter((item) => {
    if (item.id === 'vault') return live.buttons.vault && live.profile.showVault;
    if (item.id === 'stats') return (athleteIdentity || Boolean(ownStats)) && live.profile.showStats;
    if (item.id === 'goals') return athleteIdentity && (live.layouts.wishlist || live.buttons.malo || ownCredentials);
    if (item.id === 'team') return athleteIdentity && rosterPlayers.some(row => row.school_name?.trim() === schoolLabel?.trim());
    if (item.id === 'manage') return ownerTools;
    return true;
  });

  useEffect(() => {
    if (tab === 'vault' && (!live.buttons.vault || !live.profile.showVault)) setTab('highlights');
    if (!tabs.some(item => item.id === tab)) setTab('highlights');
  }, [live.buttons.vault, live.profile.showStats, live.profile.showVault, live.layouts.wishlist, live.buttons.malo, athleteIdentity, ownerTools, rosterPlayers, schoolLabel, tab]);

  useEffect(() => {
    if (athleteIdentity && live.profile.statsFirst && live.profile.showStats) setTab('stats');
  }, [athleteIdentity, live.profile.showStats, live.profile.statsFirst]);

  useEffect(() => {
    let cancelled = false;
    void fetchWishlistItems(player.id).then((items) => {
      if (cancelled) return;
      setWishlistFulfilled(
        items.some((item) => item.player_id === player.id && isWishlistFunded(item)),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [player.id]);

  const grid = (rows: HighlightClip[], opts?: { vaultBadge?: boolean; lock?: boolean }) =>
    manageVault ? (
      <AthleteReelManager
        clips={rows}
        player={player}
        tipping={tipping}
        onOpenAthlete={onOpenAthlete}
        onHypeChange={onHypeChange}
        onBacked={onBacked}
        onVaultChange={onVaultChange}
        onFlashUnlock={onFlashUnlock}
        openClipId={openClipId}
      />
    ) : (
      <TaggedReelGrid
        clips={rows}
        player={player}
        tipping={tipping}
        subscribed={opts?.lock ? vaultUnlocked : true}
        showVaultBadge={opts?.vaultBadge}
        onLockedPress={live.buttons.subscribe ? onUnlockVault : undefined}
        onOpenAthlete={onOpenAthlete}
        onHypeChange={onHypeChange}
        onBacked={onBacked}
        openClipId={openClipId}
      />
    );

  const tradingCard = live.profile.showCard ? (
    <AuraTradingCard
      name={name}
      username={username}
      role={role}
      roles={roles}
      jersey={jersey}
      auraPoints={auraPoints}
      subscriberCrest={subscriberCrest}
      bio={bio}
      teamName={schoolVisible ? teamName : undefined}
      mascot={schoolVisible ? mascot : undefined}
      divisionBadge={schoolVisible ? divisionBadge : undefined}
      gamesPlayed={athleteIdentity ? sportStats.career.gamesPlayed ?? undefined : undefined}
      highlightReels={publicClips.length}
      reelsUploaded={clips.length}
      totalTipsReceived={totalTipsReceived}
      totalTipsDropped={totalTipsDropped}
      pollVotes={pollVotes}
      seasonPoints={auraPoints}
      sekiCount={sekiCount}
      highlightViews={highlightViews ?? player.view_count ?? 0}
      careerPreview={athleteIdentity ? sportStats.topThree : undefined}
      sport={athleteIdentity ? sportStats.career.sport : undefined}
      wishlistFulfilled={wishlistFulfilled}
      verificationStatus={verificationStatus}
      schoolClaimed={schoolClaimed}
      onClaimVerification={onClaimVerification}
      schoolBadge={schoolVisible ? schoolBadge : null}
    />
  ) : null;

  const fanSupport = showFanSupport ? (
    <View style={styles.actionRow}>
      {live.buttons.malo && onDropMalo ? (
        <AnimatedButton
          accessibilityLabel={`Give ${maloAmount} dollars to ${name}`}
          disabled={tipping}
          haptic="medium"
          onPress={onDropMalo}
          style={styles.actionFlex}
          contentStyle={[styles.primaryAction, tipping && styles.disabled]}
        >
          <Text style={styles.primaryActionLabel}>
            Give ${maloAmount}
          </Text>
          </AnimatedButton>
      ) : null}
    </View>
  ) : null;

  const quickActions = (
    <>
      <View style={styles.quickActions}>
        {fanSupport}
        <AnimatedButton accessibilityLabel={SHARE_FUND_CTA} haptic="selection"
          onPress={() => setShareOpen(true)} contentStyle={styles.shareHit}>
          <Ionicons name="share-outline" size={16} color={colors.text} />
          <Text style={styles.shareLabel}>Share</Text>
        </AnimatedButton>
      </View>
      {/* Someone else's profile: friend / block and the private-profile note (PRIV-01). */}
      {!ownerTools ? <ProfileFriendActions playerId={player.id} /> : null}
      {/* QUIZ-03: the viewer's own trivia round about this athlete's sport; nothing reaches the athlete. */}
      {!ownerTools && athleteIdentity ? <LearnSportCard sport={selectedSport} athleteName={name} athletePlayerId={player.id} /> : null}
    </>
  );

  const highlightSection = (
    <View style={styles.highlightSection}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>Highlights</Text>
      {clipRead?.error ? <View>
        <Text accessibilityRole="alert" style={styles.highlightEmpty}>{clipRead.error}</Text>
        <AnimatedButton accessibilityLabel="Retry profile Highlights" onPress={clipRead.retry} contentStyle={styles.shareHit}>
          <Text style={styles.shareLabel}>Retry Highlights</Text>
        </AnimatedButton>
      </View> : clipRead?.loading && publicClips.length === 0
        ? <Text accessibilityLiveRegion="polite" style={styles.highlightEmpty}>Loading your Highlights…</Text>
        : publicClips.length === 0 ? (
          <Text style={styles.highlightEmpty}>No public Highlights to show here yet.</Text>
        ) : grid(publicClips)}
    </View>
  );
  const highlightsFirst = viewerProfile && publicClips.length > 0;

  return (
    <View style={styles.root}>
      {onBack ? (
        <View style={styles.navRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            haptic="selection"
            onPress={onBack}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <View style={styles.navHit} />
        </View>
      ) : null}
      {leading}
      <ProfileHeroAvatar
        compact
        name={name}
        school={schoolLabel}
        jersey={jersey}
        athlete={athleteIdentity}
        sport={athleteIdentity ? primary : undefined}
        position={athleteIdentity ? (ownCredentials ? profile?.athlete_position?.trim() || player.position : player.position) : undefined}
        classYear={ownCredentials ? profile?.athlete_class_year : undefined}
        auraPoints={auraPoints}
        subscriberCrest={subscriberCrest}
        showFlipControl={live.profile.showCard}
        onFlipAura={() => setFlipOpen(true)}
        verificationStatus={verificationStatus}
        schoolClaimed={schoolClaimed}
        onClaimVerification={onClaimVerification}
        avatarUrl={avatarUrl}
        canEditAvatar={editAvatar}
        previewAvatar={viewerProfile && previewAvatar}
        onAvatarUploaded={onAvatarUploaded}
        schoolBadge={schoolVisible ? schoolBadge : null}
        headerAction={headerRight}
        footer={
          <ProfileStatRow
            player={player}
            sekiCount={sekiPeak}
            flexCount={flexPeak}
            showCrew={live.profile.showCrew}
            community={!athleteIdentity}
            subjectProfileId={subjectProfileId ?? (!viewerProfile ? profile?.id : undefined)}
            name={name}
            onOpenAthlete={onOpenAthlete}
          />
        }
      />
      {athleteIdentity && sportEntries.length && onDisplaySportChange ? <View style={styles.sportPicker}>
        <View accessibilityRole="tablist" accessibilityLabel="Athlete sports" style={styles.sportChips}>
          {[null, ...sportEntries.map(entry => entry.sport)].map(sport => <Pressable key={sport ?? 'all'}
            accessibilityRole="tab" accessibilityLabel={sport ? `${sport} sport` : 'All sports'}
            accessibilityState={{ selected: (displaySport ?? null) === sport }} onPress={() => onDisplaySportChange(sport)}
            style={[styles.sportChip, (displaySport ?? null) === sport && styles.sportChipOn]}>
            <SportIcon sport={sport} size={15} color={(displaySport ?? null) === sport ? colors.background : colors.text} />
            <Text style={(displaySport ?? null) === sport ? styles.sportLabelOn : styles.sportLabel}>{sport ?? 'All'}{sport === primary ? ' · Primary' : ''}</Text>
          </Pressable>)}
        </View>
        {selectedEntry ? <View><View style={styles.sectionHeading}><SportIcon sport={selectedEntry.sport} size={16} color={colors.text} /><Text style={styles.sportLabel}>Viewing {selectedEntry.sport}</Text></View>
          <Text style={styles.sectionHint}>{[schoolVisible ? selectedEntry.teamName : null, selectedEntry.position,
            selectedEntry.jersey ? `Jersey ${selectedEntry.jersey}` : null].filter(Boolean).join(' · ') || 'No sport details shared.'}</Text>
          {/* Participation details are self-recorded; the primary school crest above confirms only its existing school. */}
          <Text style={styles.sectionHint}>Recorded sport details · Primary: {primary}</Text>
        </View> : <Text style={styles.sectionHint}>All recorded Highlights, including those without a sport tag. Stats: {primary}.</Text>}
      </View> : null}
      {live.profile.actionsOnTop ? null : quickActions}
      {/* Brand line (BRAND-01) only where this athlete can actually be donated to; plain text, not a heading. */}
      {showDonateTagline ? <><Text style={styles.donateTagline}>{TAGLINE_HEADLINE}</Text><Text style={styles.donateTagline}>Gifts to individual athletes are personal gifts and are not tax-deductible.</Text></> : null}
      <View style={styles.sectionRow}>
      <View accessibilityRole="tablist" accessibilityLabel="Athlete profile sections" style={[styles.sectionNav, styles.sectionNavFlex]}>
        {tabs.map(item => <AnimatedButton key={item.id} accessibilityRole="tab"
          accessibilityLabel={item.label} accessibilityState={{ selected: tab === item.id }}
          haptic="selection" onPress={() => setTab(item.id)} style={styles.sectionItem}
          contentStyle={[styles.sectionButton, tab === item.id && styles.sectionButtonOn]}>
          <Ionicons name={({ highlights: 'flash-outline', stats: 'stats-chart-outline', goals: 'gift-outline',
            vault: 'lock-closed-outline', team: 'people-outline', manage: 'settings-outline' } as const)[item.id]}
            size={15} color={tab === item.id ? colors.text : colors.textMuted} />
          <Text style={[styles.sectionLabel, tab === item.id && styles.sectionLabelOn]}>
            {item.id === 'highlights' ? 'Highlights' : item.id === 'stats' ? 'Stats' : item.id === 'vault' ? 'Vault' : item.label}
          </Text>
        </AnimatedButton>)}
      </View>
        {/* Beside the tabs visually, but a regular button outside the tab list for assistive technology. */}
        {onUpload && Platform.OS === 'web' ? <AnimatedButton accessibilityRole="button" accessibilityLabel="Upload a Highlight"
          haptic="selection" onPress={onUpload} style={styles.uploadItem} contentStyle={[styles.sectionButton, styles.uploadButton]}>
          <Ionicons name="add-circle-outline" size={15} color={colors.onAccent} />
          <Text style={[styles.sectionLabel, styles.uploadLabel]}>Upload</Text>
        </AnimatedButton> : null}
      </View>
      {/* Look desk "Actions on top" (profile.actionsOnTop): parks Donate / Share under the section tabs. */}
      {live.profile.actionsOnTop ? quickActions : null}

      {tab === 'highlights' ? (
        <View style={styles.highlightsPane}>
          {highlightsFirst ? highlightSection : null}
          {storyText || visibleSocialLinks.length > 0 ? (
            <View style={styles.story}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Story</Text>
              {storyText ? <MoreText style={styles.storyBio} lines={4}>{storyText}</MoreText> : null}
              {visibleSocialLinks.length > 0 ? (
                <View style={styles.socialRow}>
                  {visibleSocialLinks.map(([platform, value]) => (
                    <Pressable
                      key={platform}
                      accessibilityRole="link"
                      accessibilityLabel={`Open ${socialLinkLabel(platform)}`}
                      haptic="selection"
                      onPress={() => void WebBrowser.openBrowserAsync(resolveSocialLinkUrl(platform, value))}
                      style={styles.socialChip}
                    >
                      <Text style={styles.socialChipLabel}>{socialLinkLabel(platform)}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {!highlightsFirst ? highlightSection : null}
          {highlightsFooter}
        </View>
      ) : null}

      {tab === 'team' ? <View style={styles.statsPane}>
          <TeamRosterStrip
            schoolName={schoolLabel}
            players={rosterPlayers}
            activePlayerId={player.id}
            showClaimBadges={showClaimBadges}
            onOpenPlayer={(id) => onOpenAthlete?.(id)}
          />
      </View> : null}

      {tab === 'stats' ? (
        <View style={styles.statsPane}>
          {athleteIdentity ? <AthleteStatsTab stats={sportStats} loading={statsLoading} config={configFor(selectedSport)} /> : ownStats}
        </View>
      ) : null}

      {tab === 'goals' ? (
        <View style={styles.statsPane}>
          <View style={styles.sectionHeading}>
            <Ionicons name="gift-outline" size={22} color={FOCAL.goldInk} />
            <View style={styles.sectionCopy}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Sports goals</Text>
              <Text style={styles.sectionHint}>Wishlist and gifts for sports costs.</Text>
            </View>
          </View>
          {live.layouts.wishlist ? <LockerRoomWishlist player={player} athleteName={name}
            username={username} tipEntry={tipEntry} onEquipped={() => setWishlistFulfilled(true)} /> : null}
          {live.buttons.malo || ownCredentials ? <RallyCard player={player} athleteName={name}
            username={username} manage={ownCredentials} tipEntry={tipEntry} clips={rallyClips}
            onOpenClip={(reelId) => { setTab('highlights'); setOpenClipId(reelId); }} /> : null}
        </View>
      ) : null}

      {tab === 'manage' && ownerTools ? (
        <View style={styles.statsPane}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Your locker room</Text>
          {actions}
          {trailing}
          {manageVault && live.buttons.vault ? <VaultLockCard locked={sealed} busy={vaultLockBusy}
            onToggle={(next) => onVaultLockChange?.(next)} /> : null}
          {ownCredentials ? <AccountTagInbox /> : null}
          {ownCredentials ? <ReceivedMaloPanel playerId={player.id} /> : null}
        </View>
      ) : null}

      {tab === 'vault' && live.buttons.vault && live.profile.showVault ? (
        <View style={styles.vault}>
          <VaultLibraryPanel ownerProfileId={vaultLibraryProfileId} name={name} clips={clips.map(clip=>({id:clip.id,title:clip.tag,uploadedBy:clip.uploadedBy}))}/>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Existing one-time Exclusive</Text>
          <Text style={styles.sectionHint}>This existing access path is separate from the new Vault library and its future subscriptions.</Text>
          {manageVault ? (
            <Text style={styles.empty}>
              Long-press a clip on Highlights ⚡ or here to move it into the Vault. Lock the Vault so fans
              subscribe to watch.
            </Text>
          ) : sealed && !subscribed && live.buttons.subscribe ? (
            <VaultLockedCard busy={vaultBusy} onUnlock={() => onUnlockVault?.()} />
          ) : subscribed ? (
            <SubscriberQnA athleteId={player.id} athleteName={player.name} />
          ) : null}
          {vaultClips.length === 0 ? (
            <Text style={styles.empty}>No Vault clips yet.</Text>
          ) : (
            grid(vaultClips, { vaultBadge: true, lock: true })
          )}
        </View>
      ) : null}



      <AuraCardFlipModal
        flipOpen={flipOpen}
        setFlipOpen={setFlipOpen}
        tradingCard={tradingCard}
        insets={insets}
        frame={frame}
      />
      <ShareQrModal
        visible={shareOpen}
        athleteName={name}
        username={username}
        playerId={player.id}
        onClose={() => setShareOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sportPicker: { gap: 6, paddingVertical: 4 }, sportChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sportChip: { maxWidth: '100%', minHeight: 44, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', gap: 6, alignItems: 'center' },
  sportChipOn: { minHeight: 44, backgroundColor: colors.text, borderColor: colors.text },
  sportLabel: { color: colors.text, ...TYPE.body, ...figtree('700'), flexShrink: 1 }, sportLabelOn: { color: colors.background, ...TYPE.body, ...figtree('700'), flexShrink: 1 },
  root: {
    gap: 8,
    overflow: 'visible',
  },
  highlightsPane: {
    gap: 8,
  },
  vault: {
    gap: 8,
  },
  statsPane: {
    gap: 8,
  },
  story: {
    gap: 4,
    padding: 12,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    ...cardShadow,
  },
  storyBio: { ...figtree('400'),
    ...TYPE.body,

    color: colors.text,
  },
  highlightSection: {
    gap: space.sm,
  },
  highlightEmpty: { ...figtree('400'),
    padding: 12,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    color: colors.textMuted,
    ...TYPE.body,

  },
  socialRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
  },
  socialChip: {
    minHeight: 44,
    minWidth: 44,
    maxWidth: '100%',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  socialChipLabel: {
    ...TYPE.body,
    ...figtree('700'),
    color: colors.primary,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  navHit: {
    width: 44,
    height: 44,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  // Content-sized segments wrap as whole controls instead of squeezing six labels into tiny equal slots.
  // Keep the muted track, icon-over-label hierarchy and selected white surface.
  sectionNav: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, padding: 4, borderRadius: 14, backgroundColor: FOCAL.mistSlate },
  sectionItem: { minHeight: 44, minWidth: 44, maxWidth: '100%', flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  sectionButton: { minHeight: 44, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radii.sm, flexDirection: 'column', gap: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  sectionButtonOn: { minHeight: 44, backgroundColor: colors.surface, ...cardShadow },
  sectionLabel: { color: colors.textMuted, ...TYPE.caption, ...figtree('800'), flexShrink: 1, maxWidth: '100%', textAlign: 'center' },
  sectionLabelOn: { color: colors.text },
  sectionRow: { flexDirection: 'row', gap: 6, alignItems: 'stretch' },
  sectionNavFlex: { flex: 1, minWidth: 0 },
  uploadItem: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  uploadButton: { backgroundColor: colors.primary, minHeight: 52, borderRadius: 14 },
  uploadLabel: { color: colors.onAccent },
  donateTagline: { ...TYPE.caption,  ...figtree('700'), color: colors.textMuted },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'stretch' },
  actionRow: { flex: 1, flexDirection: 'row', gap: 8, minWidth: 180 },
  sectionHeading: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  sectionCopy: { flex: 1 },
  sectionTitle: { ...SECTION_HEADING, color: colors.text },
  sectionHint: { ...figtree('400'), ...TYPE.body, color: colors.textMuted, marginTop: 3 },
  actionFlex: { minHeight: 44,
    flex: 1,
  },
  primaryAction: {
    flex: 1,
    minHeight: 48,
    borderRadius: KIT.controlRadius,
    backgroundColor: colors.primary,
    ...KIT.shadowSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  primaryActionLabel: {
    color: '#FFFFFF',
    ...TYPE.body,
    ...figtree('800'),
    textAlign: 'center',
  },
  disabled: { minHeight: 44,
    opacity: 0.55,
  },
  shareHit: {
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    borderRadius: KIT.controlRadius,
    backgroundColor: FOCAL.mistJade,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  shareLabel: {
    color: colors.text,
    ...TYPE.body,
    ...figtree('800'),
    textAlign: 'center',
  },
  empty: { ...figtree('400'),
    color: colors.textMuted,
    ...TYPE.body,
    textAlign: 'center',
    paddingVertical: 12,
  },
});
