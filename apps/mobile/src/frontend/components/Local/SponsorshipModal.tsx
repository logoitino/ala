/** UX-39 bounds the one form scroll body and keeps Cancel fixed; resizing/motion never resets the sponsor draft or payment authority.
 * UX-32 keeps Silver text readable on the selected tint; tiers, prices, accents and payment followups stay unchanged.
 * Paid followups stay bound to the initiating account. Fan menu uses shared Daylight chrome.
 */
import { assertCurrent } from '@/lib/offlineActor';
import type { PaymentActor } from '@/lib/payments';
import { MenuBackdrop } from '@/components/UI/MenuChrome';
import { SheetHandle } from '@/components/UI/SheetHandle';
import { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SheetRise } from '@/components/UI/SheetRise';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';

import { AnimatedButton } from '@/components/UI/AnimatedButton';
import { HapticPressable as Pressable } from '@/components/UI/HapticPressable';
import { CardShine } from '@/components/Effects/CardShine';
import { colors, MENU_METRICS, radii } from '@/constants/theme';
import { useSheetFrame } from '@/hooks/useSheetFrame';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import { useSoftWall } from '@/context/SoftWallContext';
import {
  catalogSponsorTiers,
  formatSponsorDollars,
  initialsForBusiness,
  type SponsorTier,
} from '@/data/sponsorships';
import { useTipCheckout } from '@/hooks/useTipCheckout';
import type { RecordSponsorshipInput } from '@/hooks/useSponsorships';
import { uploadSponsorLogo } from '@/lib/sponsorships';
import { FOCAL } from '@/theme/motion';
import type { SponsorshipTierId } from '@/types/database';
import { TYPE, figtree } from '@/theme/fonts';

type SponsorshipModalProps = {
  visible: boolean;
  schoolOptions?: string[];
  onClose: () => void;
  onSponsored: (input: RecordSponsorshipInput, payment?: PaymentActor) => Promise<void>;
};

const IMAGE_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.85,
};

function fireLight() {
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Simulator / web may not expose haptics.
  }
}

/**
 * @purpose Local booster Sponsorship Tier sheet: Silver / Gold / Platinum, business identity, Stripe PaymentSheet.
 * @param visible Opens the modal over Local.
 * @param schoolOptions Live match school chips for Targeted School Team.
 * @param onClose Dismiss (locked while PaymentSheet is open).
 * @param onSponsored Persist `sponsorships` after a successful one-time charge.
 * @returns Bottom sheet with Silver / Gold / Platinum cards, logo, and Complete Sponsorship checkout.
 * @sideEffects Soft-Wall for guests before Complete Sponsorship; ImagePicker, Storage logo upload, `useTipCheckout` PaymentSheet, `add_user_aura` (payer), Light `impactAsync` on tier change, Success notification from checkout.
 */
export function SponsorshipModal({
  visible,
  schoolOptions = [],
  onClose,
  onSponsored,
}: SponsorshipModalProps) {
  const frame = useSheetFrame();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const dockBottom = typeof frame.dock.paddingBottom === 'number' ? frame.dock.paddingBottom : insets.bottom;
  const sheetMaxHeight = Math.max(0, height - insets.top - dockBottom - 16);
  const { live } = useAppRuntime();
  const { requireAuth } = useSoftWall();
  const { startCheckout, busy } = useTipCheckout();
  const tiers = catalogSponsorTiers(live.catalog.sponsorTiers);
  const [tierId, setTierId] = useState<SponsorshipTierId>('silver');
  const [businessName, setBusinessName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [schoolTeam, setSchoolTeam] = useState('');

  useEffect(() => {
    if (!visible) return;
    setTierId('silver');
    setBusinessName('');
    setLogoUrl('');
    setSchoolTeam('');
  }, [visible]);

  const tier = tiers.find((item) => item.id === tierId) ?? tiers[0];

  const dismiss = () => {
    if (busy) return;
    onClose();
  };

  const selectTier = (next: SponsorTier) => {
    if (next.id === tierId) return;
    fireLight();
    setTierId(next.id);
  };

  const pickLogo = async () => {
    if (busy) return;
    fireLight();
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Photo library', 'Allow photo access to upload a brand logo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync(IMAGE_OPTIONS);
      if (result.canceled || !result.assets[0]?.uri) return;
      setLogoUrl(result.assets[0].uri);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not open the photo library.';
      Alert.alert('Logo upload', message);
    }
  };

  const checkout = () => {
    const name = businessName.trim();
    const school = schoolTeam.trim();
    if (!name) {
      Alert.alert('Business name', 'Add the business name that will appear on the booster rail.');
      return;
    }
    if (!school) {
      Alert.alert('School team', 'Pick the high school team this sponsorship backs.');
      return;
    }

    requireAuth({
      kind: 'signin',
      resume: () => {
        void startCheckout({
          tipAmount: tier.dollars,
          coverFees: false,
          skipBacker: true,
          auraPoints: tier.auraPoints,
          successToast: `${tier.name} locked 🏆 +${tier.auraPoints.toLocaleString()} Aura`,
          onPaid: async (payment) => {
            assertCurrent(payment.actor);
            const storedLogo = logoUrl.trim() ? await uploadSponsorLogo(logoUrl.trim(), payment) : '';
            assertCurrent(payment.actor);
            await onSponsored({
              businessName: name,
              logoUrl: storedLogo,
              schoolTeam: school,
              tier: tier.id,
            }, payment);
            assertCurrent(payment.actor);
            onClose();
          },
        });
      },
    });
  };

  const previewName = businessName.trim() || 'Your business';

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={dismiss}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdropWrap}
      >
        <Pressable accessibilityLabel="Dismiss sponsorship" haptic="none" disabled={busy} style={styles.backdrop} onPress={dismiss}>
          <BlurView intensity={48} tint="dark" pointerEvents="none" style={styles.blur} />
        </Pressable>
        <View pointerEvents="box-none" style={frame.dock}>
          <SheetRise active={visible} style={[styles.sheet, frame.card, { maxHeight: sheetMaxHeight }]}>
          <MenuBackdrop accent="jade" />
          <SheetHandle onDismiss={busy ? undefined : dismiss} />
            <ScrollView testID="sponsor-form-scroll" style={styles.formScroll}
              keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={Platform.OS === 'web'} contentContainerStyle={styles.form}>
            <Text style={styles.kicker}>Local boosters</Text>
            <Text style={styles.title}>Become a Team Sponsor</Text>
            <Text style={styles.blurb}>
              Back a high school program. This charge is one time through Stripe PaymentSheet; the rail lists you as {formatSponsorDollars(tier.dollars)}.
            </Text>

              {tiers.map((option) => {
                const selected = option.id === tierId;
                // Tier accents frame the choice; shared ink stays readable on every pale face.
                const textInk = colors.text;
                return (
                  <AnimatedButton
                    key={option.id}
                    accessibilityLabel={`${option.name}, ${formatSponsorDollars(option.dollars)}`}
                    accessibilityState={{ selected }}
                    haptic="none"
                    onPress={() => selectTier(option)}
                    contentStyle={[
                      styles.tierCard,
                      { backgroundColor: option.id === 'gold' ? FOCAL.mistGold : option.id === 'platinum' ? FOCAL.mistViolet : FOCAL.mistSlate },
                      selected && styles.tierCardOn,
                      selected && { borderColor: option.accent },
                    ]}
                  >
                    {selected ? (
                      <CardShine tint={`${option.accent}55`} color="rgba(255,255,255,0.85)" width={38} loopMs={2600} />
                    ) : null}
                    <View style={styles.tierHead}>
                      <View style={[styles.radio, { borderColor: selected ? option.accent : colors.border }]}>
                        {selected ? <View style={[styles.radioDot, { backgroundColor: option.accent }]} /> : null}
                      </View>
                      <Text style={[styles.tierName, selected && { color: textInk }]}>{option.name}</Text>
                      <View style={[styles.badge, { borderColor: option.accent }]}>
                        <Text style={[styles.badgeLabel, { color: textInk }]}>{option.badge}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tierPrice, { color: textInk }]}>{formatSponsorDollars(option.dollars)}</Text>
                    <Text style={styles.tierPerks}>{option.perks}</Text>
                  </AnimatedButton>
                );
              })}

              <Text style={styles.fieldLabel}>Business Name</Text>
              <TextInput
                value={businessName}
                onChangeText={setBusinessName}
                editable={!busy}
                placeholder="Island Grill"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="words"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>Logo Upload / URL</Text>
              <View style={styles.logoRow}>
                <View style={styles.logoPreview}>
                  {logoUrl.trim() ? (
                    <Image source={{ uri: logoUrl.trim() }} style={styles.logoImage} />
                  ) : (
                    <Text style={styles.logoInitials}>{initialsForBusiness(previewName)}</Text>
                  )}
                </View>
                <View style={styles.logoFields}>
                  <TextInput
                    value={logoUrl}
                    onChangeText={setLogoUrl}
                    editable={!busy}
                    placeholder="https://… or pick a photo"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                  <AnimatedButton
                    accessibilityLabel="Upload logo from photo library"
                    disabled={busy}
                    haptic="none"
                    onPress={() => void pickLogo()}
                    contentStyle={styles.uploadBtn}
                  >
                    <Text style={styles.uploadLabel}>Upload logo</Text>
                  </AnimatedButton>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Targeted School Team</Text>
              <TextInput
                value={schoolTeam}
                onChangeText={setSchoolTeam}
                editable={!busy}
                placeholder="Westlake Thunder"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="words"
                style={styles.input}
              />
              {schoolOptions.length > 0 ? (
                <View style={styles.schoolChips}>
                  {schoolOptions.slice(0, 8).map((school) => {
                    const selected = schoolTeam.trim().toLowerCase() === school.toLowerCase();
                    return (
                      <AnimatedButton
                        key={school}
                        accessibilityLabel={`Target ${school}`}
                        accessibilityState={{ selected }}
                        haptic="none"
                        onPress={() => {
                          fireLight();
                          setSchoolTeam(school);
                        }}
                        contentStyle={[styles.schoolChip, selected && styles.schoolChipOn]}
                      >
                        <Text style={[styles.schoolChipLabel, selected && styles.schoolChipLabelOn]}>
                          {school}
                        </Text>
                      </AnimatedButton>
                    );
                  })}
                </View>
              ) : null}

              <AnimatedButton
                accessibilityLabel={`Complete Sponsorship, ${tier.name} for ${formatSponsorDollars(tier.dollars)}`}
                disabled={busy}
                onPress={checkout}
                contentStyle={[styles.pay, busy && styles.payOff]}
              >
                <Text style={styles.payLabel}>{busy ? 'Opening checkout…' : 'Complete Sponsorship'}</Text>
                {busy ? null : (
                  <Text style={styles.payMeta}>
                    {tier.name} · {formatSponsorDollars(tier.dollars)}
                  </Text>
                )}
              </AnimatedButton>
            </ScrollView>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={dismiss}
              style={[styles.close, busy && styles.closeDisabled]}
            >
              <Text style={styles.closeLabel}>{busy ? 'Finish payment to close' : 'Cancel'}</Text>
            </Pressable>
          </SheetRise>
          </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdropWrap: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
    height: '100%',
    ...Platform.select({
      web: {
        ...StyleSheet.absoluteFill,
        zIndex: 50,
      },
      default: {},
    }),
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.videoScrimSoft,
  },
  blur: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    flexShrink: 1, minHeight: 0,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  formScroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  kicker: {
    color: colors.primary,
    ...TYPE.caption,
    ...figtree('800'),
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  title: {
    color: colors.text,
    ...TYPE.title,
    ...figtree('800'),
  },
  blurb: {
    color: colors.textMuted,
    ...TYPE.body,

    ...figtree('600'),
  },
  form: {
    gap: 10,
    paddingBottom: 8,
  },
  tierCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: 14,
    gap: 6,
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  tierCardOn: {
    borderWidth: 2,
  },
  tierHead: {
    flexDirection: 'row', flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tierName: {
    flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0,
    color: colors.text,
    ...TYPE.body,
    ...figtree('800'),
  },
  badge: {
    maxWidth: '100%', backgroundColor: colors.surface,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeLabel: {
    ...TYPE.caption,
    ...figtree('800'),
  },
  tierPrice: {
    ...TYPE.body,
    ...figtree('800'),
  },
  tierPerks: {
    color: colors.textMuted,
    ...TYPE.caption,

    ...figtree('600'),
  },
  fieldLabel: {
    color: colors.textMuted,
    ...TYPE.caption,
    ...figtree('800'),
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  input: {
    minHeight: 48,
    borderRadius: MENU_METRICS.controlRadius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 12,
    ...TYPE.body,
    ...figtree('600'),
  },
  logoRow: {
    flexDirection: 'row', flexWrap: 'wrap',
    gap: 10,
    alignItems: 'flex-start',
  },
  logoPreview: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.photoPlaceholder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImage: {
    width: 56,
    height: 56,
  },
  logoInitials: {
    color: colors.primary,
    ...TYPE.section,
    ...figtree('800'),
  },
  logoFields: {
    flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0,
    gap: 8,
  },
  uploadBtn: {
    minHeight: 44,
    borderRadius: MENU_METRICS.controlRadius,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadLabel: {
    color: colors.primary,
    ...TYPE.body,
    ...figtree('800'),
  },
  schoolChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  schoolChip: {
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  schoolChipOn: {
    borderColor: colors.primary,
    backgroundColor: colors.accentSoft,
  },
  schoolChipLabel: {
    color: colors.textMuted,
    ...TYPE.caption,
    ...figtree('700'),
  },
  schoolChipLabelOn: {
    color: colors.primary,
  },
  pay: {
    minHeight: 52,
    borderRadius: MENU_METRICS.controlRadius,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 6,
    gap: 2,
  },
  payOff: {
    opacity: 0.55,
  },
  payLabel: {
    color: colors.onAccent,
    ...TYPE.body,
    ...figtree('800'),
    textAlign: 'center',
  },
  payMeta: {
    color: colors.onAccent,
    ...TYPE.caption,
    ...figtree('700'),
    opacity: 0.85,
    textAlign: 'center',
  },
  close: {
    flexShrink: 0,
    minHeight: 44,
    borderWidth: 1, borderColor: colors.border, borderRadius: MENU_METRICS.controlRadius,
    backgroundColor: FOCAL.mistSlate, paddingHorizontal: 12, paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeDisabled: {
    opacity: 0.55,
  },
  closeLabel: {
    color: colors.textMuted,
    ...TYPE.body,
    ...figtree('700'),
  },
});
