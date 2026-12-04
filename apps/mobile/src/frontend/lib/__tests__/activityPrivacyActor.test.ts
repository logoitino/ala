/** Actual SDK transport proves own Activity reads/responses use the supplied originating client and refuse stale dispatch. */
import { supabase } from '@/lib/supabase';
import { createOfflineActorClient, type OfflineActorClient } from '@/lib/offlineActor';
import { fetchMyFriends, respondFriend } from '@/lib/privacy';
import { fetchMyCrewAlerts, clearMyCrewAlerts } from '@/lib/crew';

jest.mock('@/lib/supabase', () => {
  const current = require('@supabase/supabase-js').createClient('https://activity-test.invalid', 'public-test-key', {
    accessToken: async () => 'synthetic-B', auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { isSupabaseConfigured: true, supabase: { auth: { getSession: jest.fn() }, from: current.from.bind(current), rpc: current.rpc.bind(current) } };
});
const owner = '11111111-1111-4111-8111-111111111111';
const originalFetch = globalThis.fetch, originalUrl = process.env.EXPO_PUBLIC_SUPABASE_URL, originalKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
let live: boolean, client: OfflineActorClient, http: jest.Mock<ReturnType<typeof fetch>, Parameters<typeof fetch>>;
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
// Intended optional signatures also run on the baseline, which silently ignores these extra arguments.
const friends = fetchMyFriends as (client?: OfflineActorClient) => ReturnType<typeof fetchMyFriends>;
const respond = respondFriend as (id: string, accept: boolean, client?: OfflineActorClient) => Promise<void>;
const alerts = fetchMyCrewAlerts as (limit?: number, client?: OfflineActorClient) => ReturnType<typeof fetchMyCrewAlerts>;
const clear = clearMyCrewAlerts as (client?: OfflineActorClient) => Promise<number>;
beforeEach(async () => {
  live = true;
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://activity-test.invalid'; process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'public-test-key';
  jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({ data: { session: { user: { id: owner }, access_token: 'synthetic-A' } }, error: null } as never);
  http = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(async (url) => {
    const path = String(url);
    if (path.includes('respond_friend')) return response('declined');
    if (path.includes('clear_my_crew_alerts')) return response(3);
    return response([]);
  });
  globalThis.fetch = http;
  client = await createOfflineActorClient({ userId: owner, isCurrent: () => live });
});
afterEach(() => {
  jest.restoreAllMocks(); globalThis.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL; else process.env.EXPO_PUBLIC_SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY; else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = originalKey;
});
it('binds all four private methods to A while the default SDK would use B, preserving exact wire arguments', async () => {
  await friends(client); await respond('request-A', false, client); await alerts(7, client); await expect(clear(client)).resolves.toBe(3);
  expect(http.mock.calls.map(([, init]) => new Headers(init?.headers).get('Authorization'))).toEqual(Array(4).fill('Bearer synthetic-A'));
  expect(http.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual(['/rest/v1/rpc/list_my_friends', '/rest/v1/rpc/respond_friend', '/rest/v1/crew_push_queue', '/rest/v1/rpc/clear_my_crew_alerts']);
  expect(JSON.parse(String(http.mock.calls[1][1]?.body))).toEqual({ request_id: 'request-A', accept: false });
  const query = new URL(String(http.mock.calls[2][0])).searchParams;
  expect(query.get('select')).toBe('id,title,body,reel_id,athlete_id,created_at'); expect(query.get('order')).toBe('created_at.desc'); expect(query.get('limit')).toBe('7');
});
it.each(['friends', 'respond', 'alerts', 'clear'] as const)('refuses %s if the actor leaves in the SDK token-await gap, without issuing a B request', async (method) => {
  // The actual SDK retries GET fetch rejection; advance its real timer policy without changing the guard or SDK.
  if (method === 'alerts') jest.useFakeTimers();
  try {
    const pending = method === 'friends' ? friends(client) : method === 'respond' ? respond('request-A', true, client) : method === 'alerts' ? alerts(20, client) : clear(client);
    live = false;
    const refused = expect(pending).rejects.toThrow('account changed');
    if (method === 'alerts') await jest.runAllTimersAsync();
    await refused; expect(http).not.toHaveBeenCalled();
  } finally { jest.useRealTimers(); }
});
it('keeps configured private read denial distinct from a genuinely empty Crew inbox', async () => {
  http.mockResolvedValueOnce(response({ code: '42501', message: 'Synthetic private denial' }, 403));
  await expect(alerts(20, client)).rejects.toThrow();
  await expect(alerts(20, client)).resolves.toEqual([]);
});
it('preserves current-owner null clear count and friend denial without hidden mutation fallback', async () => {
  http.mockResolvedValueOnce(response(null)); await expect(clear(client)).resolves.toBe(0);
  http.mockResolvedValueOnce(response({ code: '42501', message: 'Synthetic denied response' }, 403));
  await expect(respond('request-A', true, client)).rejects.toThrow('Synthetic denied response'); expect(http).toHaveBeenCalledTimes(2);
});
