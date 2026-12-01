/** Bound preferences transport must never fall back to another account's mutable global client. */
import { fetchFeedPrefs, saveFeedPrefs } from '../feedPrefs';
import type { OfflineActorClient } from '../offlineActor';
import { supabase } from '../supabase';
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { from: jest.fn(() => { throw new Error('Global client used'); }) } }));
it('reads and writes only through the supplied originating client and exact owner', async () => {
 const owner = 'original-account';
 const eq = jest.fn((_column: string, _owner: string) => ({ maybeSingle: async () => ({ data: null, error: null }) }));
 const upsert = jest.fn((_payload: unknown, _options: unknown) => ({ select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }));
 const from = jest.fn(() => ({ select: () => ({ eq }), upsert }));
 const client = { from } as unknown as OfflineActorClient;
 expect(await fetchFeedPrefs(owner, client)).toMatchObject({ available: true, error: null });
 const draft = { sports: ['Football'], schools: [], categoryPref: 'all' as const, personalizationOn: false };
 expect(await saveFeedPrefs(owner, draft, client)).toEqual({ prefs: draft, error: null });
 expect(eq).toHaveBeenCalledWith('user_id', owner); expect(upsert.mock.calls[0][0]).toMatchObject({ user_id: owner });
 expect(supabase.from).not.toHaveBeenCalled();
});
