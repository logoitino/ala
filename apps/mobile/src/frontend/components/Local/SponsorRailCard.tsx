/**
 * UX-39 separates actual tier faces, readable badges and search-highlight framing without inventing profile/Highlight identity links.
 * BOOSTER-DETAIL-01 shares published tier labels with the detail sheet and preserves whole business logos.
 * Compact sponsor card on Local Boosters: logo or initials, full business/school names and tier badge.
 * UX-12 keeps names readable while reducing logo/padding bulk; content determines height.
 * Reports its x offset so the hub can scroll a searched booster into view
 * (split out of app/(tabs)/local/index.tsx for R4-03; behaviour unchanged).
 */

import { Image, StyleSheet, Text, View } from 'react-native';

import { AnimatedButton } from '@/components/UI/AnimatedButton';
import { cardShadow, colors, radii } from '@/constants/theme';
import { initialsForBusiness, sponsorTierById, type SponsorTier } from '@/data/sponsorships';
import { mediaUri } from '@/lib/media';
import { FOCAL } from '@/theme/motion';
import { figtree, TYPE } from '@/theme/fonts';
import type { Sponsorship } from '@/types/database';

export function SponsorRailCard({
  sponsor,
  highlighted,
  onLayoutX,
  onPress,
  tier,
}: {
  sponsor: Sponsorship;
  tier?: SponsorTier;
  highlighted: boolean;
  onLayoutX: (x: number) => void;
  onPress: () => void;
}) {
  const pack = tier ?? sponsorTierById(sponsor.tier);
  const logo = mediaUri(sponsor.logo_url);
  return (
    <View onLayout={(event) => onLayoutX(event.nativeEvent.layout.x)}>
      <AnimatedButton
        accessibilityRole="button"
        accessibilityLabel={`${sponsor.business_name}, ${pack.badge}, ${sponsor.school_team}`}
        haptic="selection"
        onPress={onPress}
        contentStyle={[
          styles.sponsorCard,
          { backgroundColor: sponsor.tier === 'gold' ? FOCAL.mistGold : sponsor.tier === 'platinum' ? FOCAL.mistViolet : FOCAL.mistSlate,
            borderColor: pack.accent },
          highlighted ? styles.sponsorCardOn : undefined,
        ]}
      >
        <View style={[styles.sponsorLogo, !logo && styles.sponsorInitialsBox]}>
          {logo ? (
            <Image source={{ uri: logo }} resizeMode="contain" style={styles.sponsorLogoImage} />
          ) : (
            <Text style={styles.sponsorInitials}>{initialsForBusiness(sponsor.business_name)}</Text>
          )}
        </View>
        <Text style={styles.sponsorName}>
          {sponsor.business_name}
        </Text>
        {sponsor.school_team ? (
          <Text style={styles.sponsorSchool}>
            {sponsor.school_team}
          </Text>
        ) : null}
        <View style={[styles.tierBadge, { borderColor: pack.accent }]}>
          <Text style={[styles.tierBadgeLabel, { color: colors.text }]}>{pack.badge}</Text>
        </View>
      </AnimatedButton>
    </View>
  );
}

const styles = StyleSheet.create({
  sponsorCard: {
    width: 168,
    minHeight: 44,
    backgroundColor: FOCAL.mistJade,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 8,
    ...cardShadow,
  },
  sponsorCardOn: {
    borderWidth: 2,
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  // Initials can grow with text scaling; actual logo images keep their 32pt render size.
  sponsorLogo: {
    alignSelf: 'flex-start',
    minWidth: 32,
    minHeight: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.photoPlaceholder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sponsorInitialsBox: { padding: 3 },
  sponsorLogoImage: {
    width: 32,
    height: 32,
  },
  sponsorInitials: {
    color: colors.primary,
    ...TYPE.body,
    ...figtree('800'),
  },
  sponsorName: {
    color: colors.text,
    ...TYPE.body,
    ...figtree('700'),
  },
  sponsorSchool: {
    color: colors.primary,
    ...TYPE.caption,
    ...figtree('700'),
  },
  tierBadge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tierBadgeLabel: {
    ...TYPE.caption,
    ...figtree('800'),
  },
});
