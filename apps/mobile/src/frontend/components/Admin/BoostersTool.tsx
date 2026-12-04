/** BOOSTER-DETAIL-01: publish explicit business destinations with confirmed, account-bound admin writes. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Href, useFocusEffect, useRouter } from 'expo-router';

import {
  AdminBtn,
  AdminEmpty,
  AdminField,
  AdminFieldRow,
  AdminNotice,
  AdminPage,
  AdminPanel,
  AdminPills,
  AdminRow,
  AdminSuggest,
} from '@/components/Admin/AdminChrome';
import { catalogSponsorTiers } from '@/data/sponsorships';
import { formatTeamBadge, type SchoolTeam } from '@/data/teams';
import {
  centsFromDollarsInput,
  dollarsInputFromCents,
  fetchAdminBoosters,
  fetchAdminSchools,
  upsertBooster,
} from '@/lib/adminCatalog';
import { formatTipDollars } from '@/lib/reels';
import { useAuth } from '@/context/AuthContext';
import { createOfflineActorClient, type OfflineActor } from '@/lib/offlineActor';
import { validateBoosterDetails } from '@/lib/boosterDetails';
import { useAppRuntime } from '@/context/AppRuntimeContext';
import type { Sponsorship, SponsorshipTierId } from '@/types/database';

const empty = {
  id: '',
  business_name: '',
  school_team: '',
  logo_url: '',
  tier: 'silver' as SponsorshipTierId,
  amount: '50.00',
  status: 'active',
  website_url: '',
  contact_email: '',
  contact_phone: '',
  public_profile_id: '',
};

type RailFilter = 'all' | 'active' | 'paused';

/**
 * @purpose Local Top Boosters desk: tier chips fill dollars, school picker, pause/activate.
 * @sideEffects `sponsorships` INSERT / UPDATE.
 */
export function BoostersTool() {
  const router = useRouter();
  const { live } = useAppRuntime();
  const { user, isAdmin, isSessionCurrent } = useAuth();
  const scope = useRef({ userId: user?.id, isAdmin, guard: isSessionCurrent });
  scope.current = { userId: user?.id, isAdmin, guard: isSessionCurrent };
  const mounted = useRef(true);
  const sequence = useRef(0);
  const lifetime = useRef(0);
  const saving = useRef(false);
  const capture = useCallback((): OfflineActor => {
    const origin = scope.current;
    const originLifetime = lifetime.current;
    if (!origin.userId || !origin.isAdmin || origin.guard?.() === false) throw new Error('Sign in as an admin to manage boosters.');
    return { userId: origin.userId, isCurrent: () => mounted.current && lifetime.current === originLifetime && scope.current.userId === origin.userId && scope.current.isAdmin && scope.current.guard === origin.guard && origin.guard?.() !== false };
  }, []);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; sequence.current += 1; }; }, []);
  const tiers = catalogSponsorTiers(live.catalog.sponsorTiers);
  const [rows, setRows] = useState<Sponsorship[]>([]);
  const [schools, setSchools] = useState<SchoolTeam[]>([]);
  const [form, setForm] = useState(empty);
  const [filter, setFilter] = useState<RailFilter>('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    const view = scope.current, generation = lifetime.current;
    const sameView = () => mounted.current && lifetime.current === generation && scope.current.userId === view.userId && scope.current.guard === view.guard;
    let actor: OfflineActor | undefined;
    setLoading(true);
    setError(null);
    try {
      actor = capture();
      const client = await createOfflineActorClient(actor);
      const [nextRows, nextSchools] = await Promise.all([fetchAdminBoosters(client), fetchAdminSchools(client)]);
      if (!actor.isCurrent()) throw new Error('Session changed. Sign in again and refresh Boosters.');
      if (request !== sequence.current) return;
      setRows(nextRows);
      setSchools(nextSchools);
    } catch (caught) {
      if (sameView() && request === sequence.current) setError(caught instanceof Error ? caught.message : 'Could not load boosters.');
    } finally {
      if (sameView() && request === sequence.current) setLoading(false);
    }
  }, [capture]);

  useFocusEffect(useCallback(() => {
    lifetime.current += 1;
    setRows([]); setSchools([]); setForm(empty); setMessage(null); setBusy(false); saving.current = false;
    void refresh();
    return () => { sequence.current += 1; lifetime.current += 1; };
  }, [refresh, user?.id, isAdmin, isSessionCurrent]));

  const schoolOptions = useMemo(
    () => schools.map((row) => ({ id: row.id, title: row.name, meta: formatTeamBadge(row) })),
    [schools],
  );

  const visible = useMemo(() => {
    if (filter === 'active') return rows.filter((row) => (row.status || 'active') === 'active');
    if (filter === 'paused') return rows.filter((row) => row.status === 'paused');
    return rows;
  }, [filter, rows]);

  const changeForm = (update: (current: typeof empty) => typeof empty) => { if (!saving.current) setForm(update); };

  const applyTier = (tier: SponsorshipTierId) => {
    const pack = tiers.find((item) => item.id === tier) ?? tiers[0];
    if (saving.current) return;
    setForm((current) => ({
      ...current,
      tier,
      amount: pack.dollars.toFixed(2),
    }));
  };

  const save = async (extra?: Partial<Sponsorship> & { amount?: string }) => {
    if (saving.current) return;
    const view = scope.current, generation = lifetime.current;
    const sameView = () => mounted.current && lifetime.current === generation && scope.current.userId === view.userId && scope.current.guard === view.guard;
    saving.current = true;
    setBusy(true);
    setMessage(null);
    let actor: OfflineActor | undefined;
    try {
      actor = capture();
      // Row actions use that row's entire reviewed public record, never an unrelated draft.
      const details = validateBoosterDetails(extra?.id ? extra : form);
      const client = await createOfflineActorClient(actor);
      if (!actor.isCurrent()) throw new Error('Session changed. Sign in again and refresh Boosters.');
      const amountCents = extra?.amount_cents ?? centsFromDollarsInput(extra?.amount ?? form.amount);
      const tier = extra?.tier === 'gold' || extra?.tier === 'platinum' ? extra.tier : extra?.tier === 'silver' ? 'silver' : form.tier;
      const pack = tiers.find((item) => item.id === tier) ?? tiers[0];
      await upsertBooster({
        id: extra?.id ?? (form.id || undefined),
        business_name: extra?.business_name ?? form.business_name,
        school_team: extra?.school_team ?? form.school_team,
        logo_url: extra?.logo_url ?? form.logo_url,
        tier,
        amount_cents: amountCents,
        aura_points: extra?.aura_points ?? pack.auraPoints,
        status: extra?.status ?? form.status,
        ...details,
      }, client, actor);
      if (!actor.isCurrent()) throw new Error('Session changed. Sign in again and refresh Boosters.');
      if (!extra?.id || extra.id === form.id) setForm(empty);
      setMessage((extra?.status ?? form.status) === 'paused' ? 'Paused in Ala. Clear these fields to remove the stored public links.' : 'Saved and confirmed. On Local.');
      await refresh();
    } catch (caught) {
      if (sameView()) setMessage(caught instanceof Error ? caught.message : 'Could not save this booster.');
    } finally {
      if (sameView()) { saving.current = false; setBusy(false); }
    }
  };

  return (
    <AdminPage
      title="Boosters"
      lede="Publish reviewed business listings on Local. Contact details are optional and public. Pause hides the listing in Ala; clear its fields to remove stored public links."
      refreshing={loading}
      onRefresh={() => void refresh()}
      error={error}
      saveMode="instant"
    >
      <AdminBtn label="View Local boosters" onPress={() => router.push('/local' as Href)} />
      <AdminBtn label="Edit tier prices" onPress={() => router.push('/admin/catalog' as Href)} />
      <AdminPills
        label="Rail"
        items={[
          { id: 'active', label: 'On Local' },
          { id: 'paused', label: 'Paused' },
          { id: 'all', label: 'All' },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <AdminPanel title={form.id ? 'Edit booster' : 'New booster'}>
        <AdminNotice text="Publish only contacts the business has approved for public use. Never copy private account or sign-in details. Account links require the exact reviewed Ala profile ID from People, not an Auth user ID." />
        <AdminFieldRow>
          <AdminField label="Business" value={form.business_name} onChangeText={(business_name) => changeForm((c) => ({ ...c, business_name }))} placeholder="Saratoga Springs Pizza" />
          <AdminSuggest
            label="School"
            value={form.school_team}
            onChangeText={(school_team) => changeForm((c) => ({ ...c, school_team }))}
            options={schoolOptions}
            placeholder="Westlake High"
            onPick={(option) => changeForm((c) => ({ ...c, school_team: option.title }))}
          />
        </AdminFieldRow>
        <AdminPills
          label="Tier"
          items={tiers.map((tier) => ({ id: tier.id, label: `${tier.name} · $${tier.dollars}` }))}
          value={form.tier}
          onChange={applyTier}
        />
        <AdminFieldRow>
          <AdminField label="Amount" value={form.amount} onChangeText={(amount) => changeForm((c) => ({ ...c, amount }))} keyboardType="decimal-pad" />
          <AdminField label="Logo URL" value={form.logo_url} onChangeText={(logo_url) => changeForm((c) => ({ ...c, logo_url }))} />
        </AdminFieldRow>
        <AdminField label="Public business website" value={form.website_url} onChangeText={(website_url) => { if (!saving.current) setForm(c => ({ ...c, website_url })); }} placeholder="https://example.com" />
        <AdminFieldRow>
          <AdminField label="Public business email" value={form.contact_email} onChangeText={(contact_email) => { if (!saving.current) setForm(c => ({ ...c, contact_email })); }} />
          <AdminField label="Public business phone" value={form.contact_phone} onChangeText={(contact_phone) => { if (!saving.current) setForm(c => ({ ...c, contact_phone })); }} />
        </AdminFieldRow>
        <AdminField label="Reviewed Ala profile ID" value={form.public_profile_id} onChangeText={(public_profile_id) => { if (!saving.current) setForm(c => ({ ...c, public_profile_id })); }} placeholder="Optional canonical profile UUID" />
        <AdminBtn label={busy ? 'Saving…' : 'Save booster'} kind="primary" disabled={busy} onPress={() => void save()} />
        {form.id ? <AdminBtn label="Clear form" disabled={busy} onPress={() => setForm(empty)} /> : null}
        <AdminNotice text={message} />
      </AdminPanel>
      {visible.length === 0 ? (
        <AdminEmpty text="No boosters in this rail." />
      ) : (
        visible.map((row) => (
          <AdminRow
            key={row.id}
            title={row.business_name}
            meta={`${row.school_team || 'All schools'} · ${formatTipDollars(row.amount_cents)} · ${row.tier} · ${row.status === 'active' || !row.status ? 'On Local' : 'Paused'}`}
          >
            <AdminBtn
              label="Edit"
              disabled={busy}
              onPress={() =>
                setForm({
                  id: row.id,
                  business_name: row.business_name,
                  school_team: row.school_team,
                  logo_url: row.logo_url,
                  tier: row.tier === 'gold' || row.tier === 'platinum' ? row.tier : 'silver',
                  amount: dollarsInputFromCents(row.amount_cents),
                  status: row.status || 'active',
                  website_url: row.website_url ?? '',
                  contact_email: row.contact_email ?? '',
                  contact_phone: row.contact_phone ?? '',
                  public_profile_id: row.public_profile_id ?? '',
                })
              }
            />
            <AdminBtn
              disabled={busy}
              label={row.status === 'active' || !row.status ? 'Pause' : 'Activate'}
              onPress={() => void save({ ...row, status: row.status === 'active' || !row.status ? 'paused' : 'active' })}
            />
          </AdminRow>
        ))
      )}
    </AdminPage>
  );
}
