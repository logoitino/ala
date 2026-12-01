/** Server view counting uses the real SDK with captured actor credentials, never a mutable global token. */
import { recordReelView, resetReelViewSessionForTests } from '../leaderboards';
import { supabase } from '../supabase';
import type { FeedSignalActor } from '../feedPrefs';
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { auth: { getSession: jest.fn() }, rpc: jest.fn(async () => ({ data: 1, error: null })) } }));
const USER_A = '11111111-1111-4111-8111-111111111111', USER_B = '22222222-2222-4222-8222-222222222222';
const REEL = '33333333-3333-4333-8333-333333333333';
const originalFetch = globalThis.fetch, originalUrl = process.env.EXPO_PUBLIC_SUPABASE_URL, originalKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
let current = true, actor: FeedSignalActor, transport: jest.Mock;
const session = (id = USER_A, token = 'synthetic-account-a-token') => ({ data: { session: { user: { id }, access_token: token } }, error: null });
const flush = () => new Promise(resolve => setImmediate(resolve));
beforeEach(() => {
 resetReelViewSessionForTests(); current = true; actor = { userId: USER_A, isAnonymous: false, isCurrent: () => current };
 process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://view-test.invalid'; process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'synthetic-public-key';
 jest.mocked(supabase.auth.getSession).mockReset().mockResolvedValue(session() as never); jest.mocked(supabase.rpc).mockClear();
 transport = jest.fn(async () => new Response('1', { status: 200, headers: { 'Content-Type': 'application/json' } })); globalThis.fetch = transport as typeof fetch;
});
afterEach(() => { globalThis.fetch = originalFetch;
 if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL; else process.env.EXPO_PUBLIC_SUPABASE_URL = originalUrl;
 if (originalKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY; else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = originalKey;
});
it('dispatches only the originating token even if the global session changes after capture', async () => {
 jest.mocked(supabase.auth.getSession).mockImplementationOnce(async () => { jest.mocked(supabase.auth.getSession).mockResolvedValue(session(USER_B, 'synthetic-b-token') as never); return session() as never; });
 expect(recordReelView(REEL, true, actor)).toBe(true); await flush();
 expect(transport).toHaveBeenCalledTimes(1);
 expect(new Headers(transport.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer synthetic-account-a-token');
 expect(supabase.rpc).not.toHaveBeenCalled();
});
it('refuses a current actor that expires while the session read is held', async () => {
 let finish!: (value: ReturnType<typeof session>) => void;
 jest.mocked(supabase.auth.getSession).mockImplementationOnce(() => new Promise(done => { finish = done; }) as never);
 expect(recordReelView(REEL, true, actor)).toBe(true); expect(supabase.auth.getSession).toHaveBeenCalledTimes(1);
 current = false; finish(session()); await flush();
 expect(transport).not.toHaveBeenCalled(); expect(supabase.rpc).not.toHaveBeenCalled();
});
it('never dispatches for missing, anonymous or already expired actors', async () => {
 expect(recordReelView(REEL, true)).toBe(false);
 expect(recordReelView(REEL, true, { ...actor, isAnonymous: true })).toBe(false);
 current = false; expect(recordReelView(REEL, true, actor)).toBe(false); await flush();
 expect(supabase.auth.getSession).not.toHaveBeenCalled(); expect(transport).not.toHaveBeenCalled(); expect(supabase.rpc).not.toHaveBeenCalled();
});
it('deduplicates per actor so another registered account can count the same clip', async () => {
 expect(recordReelView(REEL, true, actor)).toBe(true); expect(recordReelView(REEL, true, actor)).toBe(false); await flush();
 jest.mocked(supabase.auth.getSession).mockResolvedValue(session(USER_B, 'synthetic-b-token') as never);
 expect(recordReelView(REEL, true, { ...actor, userId: USER_B })).toBe(true); await flush();
 expect(transport).toHaveBeenCalledTimes(2);
 expect(new Headers(transport.mock.calls[1][1]?.headers).get('Authorization')).toBe('Bearer synthetic-b-token');
});
it('ignores an outgoing missing-function reply before disabling later actors server views', async () => {
 let finish!: (response: Response) => void;
 transport.mockImplementationOnce(() => new Promise<Response>(done => { finish = done; }));
 expect(recordReelView(REEL, true, actor)).toBe(true); await flush(); expect(transport).toHaveBeenCalledTimes(1);
 current = false; finish(new Response(JSON.stringify({ code: '42883', message: 'function missing' }), { status: 404, headers: { 'Content-Type': 'application/json' } })); await flush();
 current = true; jest.mocked(supabase.auth.getSession).mockResolvedValue(session(USER_B, 'synthetic-b-token') as never);
 expect(recordReelView(REEL, true, { ...actor, userId: USER_B })).toBe(true); await flush(); expect(transport).toHaveBeenCalledTimes(2);
});
