/**
 * Account-bound paid Local Team Boosters: loads active sponsorships (a demo rail when there are none) and records new ones. The database
 * and Storage calls (including the logo upload) live in `lib/sponsorships`.
 * @sideEffects `sponsorships` read and insert through lib/.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { assertCurrent } from '@/lib/offlineActor';
import type { PaymentActor } from '@/lib/payments';
import { useAuth } from '@/context/AuthContext';
import { DEMO_SPONSORSHIPS, sponsorTierById } from '@/data/sponsorships';
import { fetchActiveSponsorships, insertSponsorship } from '@/lib/sponsorships';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { Sponsorship, SponsorshipTierId } from '@/types/database';

export type RecordSponsorshipInput = {
  businessName: string;
  logoUrl: string;
  schoolTeam: string;
  tier: SponsorshipTierId;
};

/**
 * @purpose Load active Local Team Boosters from `sponsorships` (demo rail when empty / RPC missing).
 * @returns `{ sponsors, loading, refresh, recordSponsorship }`.
 * @sideEffects `sponsorships` SELECT on focus and INSERT after PaymentSheet, both through `lib/sponsorships`.
 */
export function useSponsorships() {
  const { user, isSessionCurrent } = useAuth();
  const scope = useRef({ userId: user?.id, guard: isSessionCurrent });
  scope.current = { userId: user?.id, guard: isSessionCurrent };
  const sequence = useRef(0);
  const [rows, setRows] = useState<Sponsorship[]>(DEMO_SPONSORSHIPS);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const origin = scope.current, request = ++sequence.current;
    const sameView = () => sequence.current === request && scope.current.userId === origin.userId && scope.current.guard === origin.guard;
    const actor = { userId: origin.userId ?? '', isCurrent: () => sameView() && Boolean(origin.userId) && origin.guard?.() !== false };
    setLoading(true);
    if (!isSupabaseConfigured || !actor.isCurrent()) { setRows(DEMO_SPONSORSHIPS); setLoading(false); return; }
    try {
      const next = await fetchActiveSponsorships(actor);
      if (!actor.isCurrent()) { if (sameView()) setRows(DEMO_SPONSORSHIPS); return; }
      setRows(next?.length ? next : DEMO_SPONSORSHIPS);
    } catch {
      if (sameView()) setRows(DEMO_SPONSORSHIPS);
    } finally {
      if (sameView()) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    setRows(DEMO_SPONSORSHIPS);
    void refresh();
    return () => { sequence.current += 1; };
  }, [refresh, user?.id, isSessionCurrent]));

  const recordSponsorship = useCallback(
    async ({ businessName, logoUrl, schoolTeam, tier }: RecordSponsorshipInput, payment?: PaymentActor) => {
      if (payment) assertCurrent(payment.actor);
      const pack = sponsorTierById(tier);
      const payload = {
        sponsor_user_id: payment?.actor.userId ?? user?.id ?? null,
        business_name: businessName.trim(),
        logo_url: logoUrl.trim(),
        school_team: schoolTeam.trim(),
        tier: pack.id,
        amount_cents: Math.round(pack.dollars * 100),
        aura_points: pack.auraPoints,
        billing_interval: 'month',
        status: 'active',
      };

      if (!isSupabaseConfigured) {
        setRows((current) => [
          {
            id: `local-${Date.now()}`,
            ...payload,
            created_at: new Date().toISOString(),
          },
          ...current,
        ]);
        return;
      }

      const saved = await insertSponsorship(payload, payment?.client);
      if (payment) assertCurrent(payment.actor);
      if (!saved.ok) throw new Error('Your sponsorship payment went through, but its record could not be saved. Contact support before paying again.');
      const parsed = saved.sponsorship;
      if (parsed) {
        setRows((current) => [parsed, ...current.filter((row) => row.id !== parsed.id && !row.id.startsWith('demo-'))]);
      } else {
        void refresh();
      }
    },
    [refresh, user?.id],
  );

  const sponsors = useMemo(
    () => rows.filter((row) => (row.status ?? 'active') === 'active'),
    [rows],
  );

  return { sponsors, loading, refresh, recordSponsorship };
}
