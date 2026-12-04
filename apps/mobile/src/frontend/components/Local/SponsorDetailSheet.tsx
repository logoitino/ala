/** BOOSTER-DETAIL-01: all active business listings share one current-row, account-bound public detail sheet. */
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/AuthContext';
import { SheetPresentationContext } from '@/components/UI/SheetPresentationContext';
import { SheetRise } from '@/components/UI/SheetRise';
import { MenuBackdrop } from '@/components/UI/MenuChrome';
import { KitButton } from '@/components/UI/Kit';
import { useSheetFrame } from '@/hooks/useSheetFrame';
import { colors } from '@/constants/theme';
import { initialsForBusiness, type SponsorTier } from '@/data/sponsorships';
import { parseBoosterDetails } from '@/lib/boosterDetails';
import { mediaUri } from '@/lib/media';
import { fetchSponsorshipForAction } from '@/lib/sponsorships';
import { figtree, TYPE } from '@/theme/fonts';
import type { Sponsorship } from '@/types/database';

type Props = { sponsor: Sponsorship | null; tier: SponsorTier; onClose: () => void; onPolls?: (school: string) => void; onSponsor?: () => void; onRefresh?: () => void };
/** Only displayed public fields form the retained action identity; changes require explicit reopening. */
function boosterDetailKey(row: Sponsorship): string {
  return JSON.stringify([row.id, row.business_name, row.logo_url, row.school_team, row.tier, row.status ?? 'active', parseBoosterDetails(row)]);
}
export function SponsorDetailSheet(props: Props) {
  return <SheetPresentationContext.Provider value="web-workspace"><DetailBody {...props} /></SheetPresentationContext.Provider>;
}
function DetailBody({ sponsor, tier, onClose, onPolls, onSponsor, onRefresh }: Props) {
  const frame = useSheetFrame(), window = useWindowDimensions(), insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, isSessionCurrent } = useAuth();
  const key = sponsor ? boosterDetailKey(sponsor) : '';
  const opening = useRef({ key, userId: user?.id, guard: isSessionCurrent, epoch: 0 });
  if (opening.current.key !== key || opening.current.userId !== user?.id || opening.current.guard !== isSessionCurrent) {
    opening.current = { key, userId: user?.id, guard: isSessionCurrent, epoch: opening.current.epoch + 1 };
  }
  const renderedEpoch = opening.current.epoch;
  const current = useRef({ sponsor, userId: user?.id, guard: isSessionCurrent, onPolls, onSponsor });
  current.current = { sponsor, userId: user?.id, guard: isSessionCurrent, onPolls, onSponsor };
  const mounted = useRef(true), pending = useRef(false), generation = useRef(0);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState<string | null>(null);
  const rendered = { sponsor, userId: user?.id, guard: isSessionCurrent };
  const handoff = useRef<{ userId: string; guard: typeof isSessionCurrent; epoch: number } | null>(null);
  useEffect(() => { generation.current += 1; pending.current = false; setBusy(false); setMessage(null); }, [key, user?.id, isSessionCurrent]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; generation.current += 1; }; }, []);
  const real = Boolean(sponsor && parseBoosterDetails({ public_profile_id: sponsor.id }).public_profile_id);
  const details = parseBoosterDetails(sponsor);
  const logo = sponsor ? mediaUri(sponsor.logo_url) : null;
  const available = sponsor && (sponsor.status ?? 'active') === 'active';

  const run = async (perform: (row: Sponsorship, isCurrent: () => boolean) => void | Promise<void>) => {
    const origin = rendered, originGeneration = generation.current;
    if (!available || !real || !origin.sponsor || !origin.userId || origin.guard?.() === false || pending.current) return;
    const originKey = boosterDetailKey(origin.sponsor);
    if (opening.current.epoch !== renderedEpoch || !current.current.sponsor || boosterDetailKey(current.current.sponsor) !== originKey || current.current.userId !== origin.userId || current.current.guard !== origin.guard) return;
    const sameView = () => mounted.current && opening.current.epoch === renderedEpoch && generation.current === originGeneration && current.current.userId === origin.userId
      && current.current.guard === origin.guard && current.current.sponsor != null && boosterDetailKey(current.current.sponsor) === originKey;
    const actor = { userId: origin.userId, isCurrent: () => sameView() && origin.guard?.() !== false };
    pending.current = true; setBusy(true); setMessage(null);
    try {
      const fresh = await fetchSponsorshipForAction(origin.sponsor.id, actor);
      if (!actor.isCurrent()) return;
      if (!fresh || boosterDetailKey(fresh) !== originKey) {
        setMessage('This listing has changed. Reopen it to see the latest details.');
        onRefresh?.(); onClose(); return;
      }
      await perform(fresh, actor.isCurrent);
    } catch {
      if (actor.isCurrent()) setMessage('Couldn’t open this option. Please try again.');
    } finally {
      if (sameView()) { pending.current = false; setBusy(false); if (!actor.isCurrent()) setMessage('Your session changed. Sign in again to continue.'); }
    }
  };
  const share = () => run(async (row, isCurrent) => {
    const url = ExpoLinking.createURL('/local', { queryParams: { hub: 'boosters', booster: row.id } });
    if (Platform.OS === 'web' && (typeof navigator === 'undefined' || typeof navigator.share !== 'function')) {
      await Clipboard.setStringAsync(url);
      if (isCurrent()) setMessage('Booster link copied.');
    } else await Share.share({ message: `${row.business_name} on Tapua’i: ${url}`, url });
  });
  const flushHandoff = () => {
    const intent = handoff.current;
    handoff.current = null;
    if (!intent || opening.current.epoch !== intent.epoch + 1 || !mounted.current || current.current.userId !== intent.userId || current.current.guard !== intent.guard || intent.guard?.() === false
      || !current.current.onSponsor || current.current.sponsor != null) return;
    current.current.onSponsor();
  };
  useEffect(() => {
    if (available || !handoff.current || Platform.OS === 'ios') return;
    const frameId = requestAnimationFrame(flushHandoff);
    return () => cancelAnimationFrame(frameId);
  }, [Boolean(available), user?.id, isSessionCurrent]);
  // Retain the hidden host so iOS can acknowledge dismissal before another native Modal is presented.
  return <Modal visible={Boolean(available)} transparent animationType="none" onRequestClose={onClose} onDismiss={flushHandoff}>
    {available ? <View style={styles.overlay} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Dismiss booster details" onPress={onClose} />
      <View style={frame.dock}>
        <SheetRise active style={[frame.card, styles.card, { maxHeight: Math.max(0, window.height - insets.top - Number(frame.dock.paddingBottom ?? 0) - 12) }]}>
          <MenuBackdrop accent="gold" />
          <Text style={styles.kicker}>Team booster</Text>
          <ScrollView testID="booster-detail-scroll" style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">
            <View style={styles.identity}>
              {logo ? <Image source={{ uri: logo }} resizeMode="contain" accessibilityLabel={`${sponsor.business_name} logo`} style={styles.logo} />
                : <View style={styles.initialBox}><Text style={styles.initials}>{initialsForBusiness(sponsor.business_name)}</Text></View>}
              <View style={styles.nameBox}><Text accessibilityRole="header" style={styles.name}>{sponsor.business_name}</Text><Text style={[styles.tier, { color: tier.accent }]}>{tier.badge}</Text></View>
            </View>
            {sponsor.school_team ? <Text style={styles.copy}>{real ? 'Supporting' : 'Example school/team:'} {sponsor.school_team}</Text> : <Text style={styles.copy}>Community booster</Text>}
            {!real ? <><Text style={styles.sample}>Sample booster</Text><Text style={styles.copy}>An example listing to show how business boosters appear.</Text></> : <>
              <View style={styles.actions}>
                {details.public_profile_id ? <KitButton label="View Ala account" variant="tint" style={styles.action} disabled={busy} onPress={() => void run(row => { const id = parseBoosterDetails(row).public_profile_id; if (id) { onClose(); router.push(`/user/${id}?kind=profile` as Href); } })} /> : null}
                <KitButton label="Share booster" variant="secondary" style={styles.action} disabled={busy} onPress={() => void share()} />
                {details.website_url ? <KitButton label="Visit business website" style={styles.action} disabled={busy} onPress={() => void run(row => Linking.openURL(parseBoosterDetails(row).website_url!))} /> : null}
                {details.contact_email ? <KitButton label="Email business" variant="secondary" style={styles.action} disabled={busy} onPress={() => void run(row => Linking.openURL(`mailto:${encodeURIComponent(parseBoosterDetails(row).contact_email!)}`))} /> : null}
                {details.contact_phone ? <KitButton label="Call business" variant="secondary" style={styles.action} disabled={busy} onPress={() => void run(row => Linking.openURL(`tel:${encodeURIComponent(parseBoosterDetails(row).contact_phone!.replace(/[^+0-9]/g, ''))}`))} /> : null}
                {onPolls && sponsor.school_team ? <KitButton label="School/team polls" variant="tint" style={styles.action} disabled={busy} onPress={() => void run(row => { if (current.current.onPolls) { onClose(); current.current.onPolls(row.school_team); } })} /> : null}
              </View>
              {!details.website_url && !details.contact_email && !details.contact_phone ? <Text style={styles.copy}>Business links will appear when this booster publishes them.</Text> : null}
            </>}
            {busy ? <Text accessibilityLiveRegion="polite" style={styles.copy}>Checking listing…</Text> : null}
            {message ? <Text accessibilityLiveRegion="polite" style={styles.copy}>{message}</Text> : null}
            <Text accessibilityRole="header" style={styles.heading}>How boosters work</Text>
            <Text style={styles.copy}>Business boosters gain visibility in school communities. Explore a business, share its listing, or cheer for its school.</Text>
            <Text style={styles.copy}>Business tiers are separate from Top Aura Boosters. Giving to an athlete is a separate choice.</Text>
            {onSponsor ? <KitButton label="Explore sponsorship options" variant="tint" onPress={() => { if (opening.current.epoch !== renderedEpoch || !rendered.sponsor || !rendered.userId || !mounted.current || !current.current.sponsor || current.current.userId !== rendered.userId || current.current.guard !== rendered.guard || rendered.guard?.() === false || boosterDetailKey(current.current.sponsor) !== key || !current.current.onSponsor) return; handoff.current = { userId: rendered.userId, guard: rendered.guard, epoch: renderedEpoch }; onClose(); }} /> : null}
          </ScrollView>
          <KitButton label="Close booster details" variant="ghost" block onPress={onClose} />
        </SheetRise>
      </View>
    </View> : null}
  </Modal>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  card: { backgroundColor: colors.surface, gap: 8 },
  kicker: { ...TYPE.caption, ...figtree('800'), color: colors.textMuted },
  scroll: { flexShrink: 1, minHeight: 0 }, body: { gap: 12, paddingBottom: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 56, height: 56, borderRadius: 12 },
  initialBox: { minWidth: 56, minHeight: 56, padding: 8, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  initials: { ...TYPE.section, ...figtree('800'), color: colors.primary },
  nameBox: { flex: 1, minWidth: 0, gap: 4 }, name: { ...TYPE.section, ...figtree('700'), color: colors.text },
  tier: { ...TYPE.caption, ...figtree('800') }, copy: { ...TYPE.body, color: colors.textMuted },
  sample: { ...TYPE.caption, ...figtree('800'), color: colors.primary },
  action: { maxWidth: '100%', flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heading: { ...TYPE.body, ...figtree('700'), color: colors.text },
});
