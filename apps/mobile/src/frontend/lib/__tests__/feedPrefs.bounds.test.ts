/** FEED-01 bounded labels: preserve real names, reject oversized saves before network writes. */
import { parseFeedPrefs, saveFeedPrefs } from '@/lib/feedPrefs';
import { supabase } from '@/lib/supabase';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { from: jest.fn() } }));
const from = supabase.from as jest.Mock;
const base = { sports: ['Football'], schools: ['East'], categoryPref: 'all' as const, personalizationOn: false };
beforeEach(() => {
  from.mockReset();
  from.mockReturnValue({ upsert: () => ({ select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) });
});

it('omits oversized legacy labels without inventing truncated catalog names', () => {
  expect(parseFeedPrefs({ sports: ['x'.repeat(161), ' Football ', 'Football'], schools: ['y'.repeat(161), 'East'], personalization_on: false }))
    .toEqual(base);
});
it.each(['sports', 'schools'] as const)('rejects an oversized %s choice without calling Supabase or losing the draft', async field => {
  const next = { ...base, [field]: ['🏈'.repeat(161)] };
  const result = await saveFeedPrefs('owner', next);
  expect(result.prefs).toBe(next);
  expect(result.error).toMatch(/160/);
  expect(from).not.toHaveBeenCalled();
});
it('accepts 160 Unicode code points, trims and deduplicates picks while preserving category and opt-out', async () => {
  const upsert = jest.fn((_payload: unknown, _options: unknown) => ({ select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }));
  from.mockReturnValue({ upsert });
  const result = await saveFeedPrefs('owner', { ...base, sports: [' 🏈'.trim() + '🏈'.repeat(159) + ' '], schools: [' East ', 'East', 'West', 'North', 'South'], categoryPref: 'game_play' });
  expect(result.error).toBeNull();
  expect(result.prefs).toEqual({ ...base, sports: ['🏈'.repeat(160)], schools: ['East', 'West', 'North'], categoryPref: 'game_play' });
  expect(upsert.mock.calls[0][0]).toMatchObject({ user_id: 'owner', personalization_on: false });
});

it('drops whitespace-only legacy labels consistently with the SQL helper', () => {
  expect(parseFeedPrefs({ sports: ['\t', '\n', '\u00a0', '\ufeff', 'Football'] }).sports).toEqual(['Football']);
});
