/**
 * Account transitions must never show another account's profile or accept an older refresh.
 * Deferred Auth/database/team/storage boundaries exercise the real provider's publication order.
 * RELEASE-AUDIT-01 cold-start failures must settle into gated retry, never an endless spinner or guest bypass.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Profile } from '@/types/database';
import { AuthProvider, useAuth } from '../AuthContext';
import { offlineQueue } from '@/services/OfflineQueue';
import { authPublication } from '@/lib/supabase';
import { GuestAccessBoundary } from '@/components/Auth/GuestAccessBoundary';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({ type: 'unknown', isConnected: false, isInternetReachable: null, details: null })),
  },
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function sessionFor(id: string): Session {
  return {
    access_token: `token-${id}`, refresh_token: `refresh-${id}`, expires_in: 3600,
    token_type: 'bearer',
    user: { id, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2020-01-01' },
  };
}
function mockProfileFor(id: string, name = id): Profile {
  return {
    id: `profile-${id}`, user_id: id, role: 'fan', full_name: name,
    is_verified: false, age_confirmed_13_plus: true, school_id: null,
  };
}

let mockAuthListener: (_event: string, session: Session | null) => void;
let mockDeepLink: (url: string) => void;
const mockGetSession = jest.fn();
const mockEnsureGuestId = jest.fn();
const mockEnsureFanProfile = jest.fn();
const mockReadOnboarding = jest.fn();
const mockFetchTeam = jest.fn();
const mockPasswordSignIn = jest.fn();
const mockCompleteRedirect = jest.fn();
const mockSignOutRemote = jest.fn();
const mockConfirmAge = jest.fn();
const mockRecordBirth = jest.fn();
const mockSaveOnboarding = jest.fn();
const mockProfileUpdate = jest.fn();
const mockRoleUpdate = jest.fn();
const mockProfileReads = new Map<string, Array<Promise<{ data: Profile | null }>>>();
let mockUpdatesChannel: string | null = null;
jest.mock('expo-updates', () => ({ get channel() { return mockUpdatesChannel; } }));

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }), usePathname: () => '/profile' }));
jest.mock('@/context/SoftWallContext', () => ({ useSoftWall: () => ({ requireAuth: jest.fn(), close: jest.fn() }) }));
jest.mock('@/components/Auth/GuestHighlightsPreview', () => {
  const { Text: PreviewText } = require('react-native');
  return { GuestHighlightsPreview: () => <PreviewText>Guest preview</PreviewText> };
});
jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  authPublication: jest.requireActual('@tapuai/shared-types/admin/authPublication').createAuthPublicationScope(),
  supabase: {
    auth: {
      getSession: () => mockGetSession(),
      onAuthStateChange: (callback: typeof mockAuthListener) => {
        mockAuthListener = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
    },
    from: () => ({
      update: (patch: unknown) => ({ eq: (_column: string, id: string) => mockProfileUpdate(id, patch) }),
      select: () => ({ eq: (_column: string, id: string) => ({
        maybeSingle: () => mockProfileReads.get(id)?.shift() ?? Promise.resolve({ data: mockProfileFor(id) }),
      }) }),
    }),
    rpc: (...args: unknown[]) => mockRoleUpdate(...args),
  },
}));
jest.mock('@/lib/auth', () => ({
  ensureGuestId: () => mockEnsureGuestId(),
  ensureFanProfile: (user: Session['user']) => mockEnsureFanProfile(user),
  subscribeAuthDeepLinks: (callback: typeof mockDeepLink) => { mockDeepLink = callback; return jest.fn(); },
  completeAuthRedirect: () => mockCompleteRedirect(),
  isNewAuthUser: () => false,
  signInWithEmailPassword: (...args: unknown[]) => mockPasswordSignIn(...args),
  signOutRemote: () => mockSignOutRemote(),
  confirmAge13Plus: (...args: unknown[]) => mockConfirmAge(...args),
}));
jest.mock('@/lib/teams', () => ({
  readAthleteOnboarding: () => mockReadOnboarding(),
  fetchSchoolTeam: (id: string) => mockFetchTeam(id),
  saveAthleteOnboardingRemote: (...args: unknown[]) => mockSaveOnboarding(...args),
}));
jest.mock('@/lib/minors', () => ({ recordMyBirthMonth: (...args: unknown[]) => mockRecordBirth(...args) }));
jest.mock('@/lib/offlineActor', () => {
  const real = jest.requireActual('@/lib/offlineActor');
  return { ...real, createOfflineActorClient: async (actor: { userId: string; isCurrent: () => boolean }) => {
    real.assertCurrent(actor);
    return jest.requireMock('@/lib/supabase').supabase;
  } };
});
jest.mock('@/lib/aura', () => ({ subscribeProfileAura: () => jest.fn() }));

let api: ReturnType<typeof useAuth>;
const snapshots: Array<{ user: string | null; profile: string | null }> = [];
function Probe() {
  api = useAuth();
  snapshots.push({ user: api.user?.id ?? null, profile: api.profile?.user_id ?? null });
  return <Text>{`${api.user?.id ?? 'guest'}:${api.profile?.full_name ?? 'none'}`}</Text>;
}
async function flush() { await act(async () => {}); }
async function changeUser(id: string | null) {
  await act(async () => { mockAuthListener('SIGNED_IN', id ? sessionFor(id) : null); });
}
function queueRead(id: string, promise: Promise<{ data: Profile | null }>) {
  const reads = mockProfileReads.get(id) ?? [];
  reads.push(promise); mockProfileReads.set(id, reads);
}
async function start(id = 'A') {
  mockGetSession.mockResolvedValue({ data: { session: sessionFor(id) } });
  const view = await render(<AuthProvider><Probe /></AuthProvider>);
  await flush();
  return view;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  snapshots.length = 0;
  mockProfileReads.clear();
  mockUpdatesChannel = null;
  mockEnsureFanProfile.mockResolvedValue(undefined);
  mockEnsureGuestId.mockResolvedValue('guest');
  mockReadOnboarding.mockResolvedValue(null);
  mockFetchTeam.mockResolvedValue(null);
  mockSignOutRemote.mockResolvedValue(undefined);
  mockConfirmAge.mockResolvedValue(undefined);
  mockRecordBirth.mockResolvedValue('ok');
  mockSaveOnboarding.mockResolvedValue(undefined);
  mockProfileUpdate.mockResolvedValue({ data: null, error: null });
  mockRoleUpdate.mockResolvedValue({ data: null, error: null });
});

async function inBuild(dev: boolean, env: string | undefined, channel: string | null, check: () => Promise<void>) {
  const oldDev = Object.getOwnPropertyDescriptor(globalThis, '__DEV__');
  const oldEnv = process.env.EXPO_PUBLIC_APP_ENV;
  Object.defineProperty(globalThis, '__DEV__', { configurable: true, writable: true, value: dev });
  if (env === undefined) delete process.env.EXPO_PUBLIC_APP_ENV; else process.env.EXPO_PUBLIC_APP_ENV = env;
  mockUpdatesChannel = channel;
  try { await check(); }
  finally {
    if (oldDev) Object.defineProperty(globalThis, '__DEV__', oldDev); else delete (globalThis as Record<string, unknown>).__DEV__;
    if (oldEnv === undefined) delete process.env.EXPO_PUBLIC_APP_ENV; else process.env.EXPO_PUBLIC_APP_ENV = oldEnv;
  }
}

it('cold-start profile failure exposes existing setup Retry and never mounts private data before recovery', async () => {
  mockGetSession.mockResolvedValue({ data: { session: sessionFor('A') } });
  mockEnsureFanProfile.mockRejectedValueOnce(new Error('Synthetic profile failure'));
  const view = await render(<AuthProvider><Probe /><GuestAccessBoundary><Text>Private destination</Text></GuestAccessBoundary></AuthProvider>);
  await flush();
  expect(api.loading).toBe(false);
  expect(api.accountReady).toBe(false);
  expect(screen.queryByText('Private destination')).toBeNull();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry account setup' }));
  expect(api.accountReady).toBe(true);
  expect(screen.getByText('Private destination')).toBeTruthy();
  await view.unmount();
});

it.each(['guest storage', 'session read', 'session error'])('cold-start %s failure stays gated and provides restoration Retry', async stage => {
  mockGetSession.mockResolvedValue({ data: { session: sessionFor('A') }, error: null });
  if (stage === 'guest storage') mockEnsureGuestId.mockRejectedValueOnce(new Error('Synthetic storage failure'));
  else if (stage === 'session read') mockGetSession.mockRejectedValueOnce(new Error('Synthetic session read failure'));
  else mockGetSession.mockResolvedValueOnce({ data: { session: null }, error: { message: 'Synthetic session error' } });
  const view = await render(<AuthProvider><Probe /><GuestAccessBoundary><Text>Private destination</Text></GuestAccessBoundary></AuthProvider>);
  await flush();
  expect(api.loading).toBe(false);
  expect(screen.queryByText('Private destination')).toBeNull();
  expect(screen.queryByText('Guest preview')).toBeNull();
  expect(screen.getByText('Couldn’t restore your sign-in')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry sign-in restoration' }));
  await flush();
  expect(api.user?.id).toBe('A');
  expect(api.accountReady).toBe(true);
  expect(screen.getByText('Private destination')).toBeTruthy();
  await view.unmount();
});

for (const [dev, env, channel] of [[false, 'production', 'production'], [false, undefined, null], [false, 'preview', 'production'], [false, 'preview', null], [true, 'production', null]] as const) {
  it(`refuses stored Studio/admin privilege outside eligible preview (${dev}/${env}/${channel})`, async () => inBuild(dev, env, channel, async () => {
    await AsyncStorage.setItem('tapuai.studioUnlocked', '1');
    await AsyncStorage.setItem('tapuai.devRole', 'admin');
    const view = await start();
    expect(api.isAdmin).toBe(false); expect(api.studioUnlocked).toBe(false);
    expect(api.roles).not.toContain('admin');
    await act(async () => { await api.unlockStudio(); await api.previewAsRole('operator'); await api.switchRole('admin'); });
    expect(api.isAdmin).toBe(false); expect(api.studioUnlocked).toBe(false);
    expect(api.roles).not.toContain('admin'); expect(api.role).toBe('fan');
    await view.unmount();
  }));
}
for (const [dev, env, channel] of [[true, 'development', null], [false, 'preview', 'preview']] as const) {
  it(`preserves explicit eligible Studio preview (${dev}/${env}/${channel})`, async () => inBuild(dev, env, channel, async () => {
    const view = await start();
    await act(async () => { await api.previewAsRole('operator'); });
    expect(api.studioUnlocked).toBe(true); expect(api.isAdmin).toBe(true); expect(api.role).toBe('operator');
    await view.unmount();
  }));
}
it('real server-admin profile remains authorized in production without Studio', async () => inBuild(false, 'production', 'production', async () => {
  queueRead('A', Promise.resolve({ data: { ...mockProfileFor('A'), is_admin: true } }));
  const view = await start();
  expect(api.isAdmin).toBe(true); expect(api.studioUnlocked).toBe(false);
  await view.unmount();
}));
it('a retained production admin role cannot authorize the incoming fan account', async () => inBuild(false, 'production', 'production', async () => {
  queueRead('A', Promise.resolve({ data: { ...mockProfileFor('A'), role: 'admin', roles: ['admin'] } }));
  const view = await start();
  const oldSwitch = api.switchRole;
  await act(async () => { await oldSwitch('admin'); });
  expect(api.isAdmin).toBe(true);
  await changeUser('B');
  await act(async () => { await oldSwitch('admin'); });
  expect(api.isAdmin).toBe(false); expect(api.role).toBe('fan'); expect(api.roles).not.toContain('admin');
  await view.unmount();
}));
it('production direct unlock/preview/role callbacks cannot grant a fan admin access', async () => inBuild(false, 'production', 'production', async () => {
  const view = await start();
  await act(async () => { await api.unlockStudio(); await api.previewAsRole('admin'); await api.switchRole('admin'); });
  expect(api.studioUnlocked).toBe(false); expect(api.isAdmin).toBe(false); expect(api.role).toBe('fan');
  expect(await AsyncStorage.getItem('tapuai.studioUnlocked')).not.toBe('1');
  await view.unmount();
}));
it('production restores a stored role only when the current server profile owns that capability', async () => inBuild(false, 'production', 'production', async () => {
  await AsyncStorage.setItem('tapuai.devRole', 'operator');
  queueRead('A', Promise.resolve({ data: { ...mockProfileFor('A'), roles: ['fan', 'operator'] } }));
  const view = await start();
  expect(api.role).toBe('operator'); expect(api.isAdmin).toBe(false); expect(api.studioUnlocked).toBe(false);
  await view.unmount();
}));

it('binds replay ownership before a pending profile load and invalidates it at provider cleanup', async () => {
  const view = await start();
  const actor = offlineQueue.captureActor('A')!;
  expect(actor.isCurrent()).toBe(true);
  const pending = deferred<{ data: Profile | null }>();
  queueRead('B', pending.promise);
  await changeUser('B');
  expect(actor.isCurrent()).toBe(false);
  const incoming = offlineQueue.captureActor('B')!;
  expect(incoming.isCurrent()).toBe(true);
  await view.unmount();
  expect(incoming.isCurrent()).toBe(false);
  await act(async () => pending.resolve({ data: mockProfileFor('B') }));
});

it('clears the outgoing profile before rendering an incoming account whose profile is pending', async () => {
  await start();
  const incoming = deferred<{ data: Profile | null }>();
  queueRead('B', incoming.promise);
  await changeUser('B');
  expect(api.user?.id).toBe('B');
  expect(api.profile).toBeNull();
  expect(snapshots).not.toContainEqual({ user: 'B', profile: 'A' });
  await act(async () => incoming.resolve({ data: mockProfileFor('B') }));
  expect(api.profile?.user_id).toBe('B');
});

it('returns null from a pending old-owner refresh after the incoming profile loads', async () => {
  await start();
  const outgoing = deferred<{ data: Profile | null }>();
  queueRead('A', outgoing.promise);
  let result!: Promise<Profile | null>;
  await act(async () => { result = api.refreshProfile(); });
  await changeUser('B');
  await act(async () => outgoing.resolve({ data: mockProfileFor('A', 'old') }));
  expect(await result).toBeNull();
  expect(api.profile?.user_id).toBe('B');
});

it('only publishes the newest refresh when two reads finish in reverse order', async () => {
  await start();
  const older = deferred<{ data: Profile | null }>();
  const newer = deferred<{ data: Profile | null }>();
  queueRead('A', older.promise); queueRead('A', newer.promise);
  let first!: Promise<Profile | null>; let second!: Promise<Profile | null>;
  await act(async () => { first = api.refreshProfile(); second = api.refreshProfile(); });
  await act(async () => newer.resolve({ data: mockProfileFor('A', 'latest') }));
  expect((await second)?.full_name).toBe('latest');
  await act(async () => older.resolve({ data: mockProfileFor('A', 'outdated') }));
  expect(await first).toBeNull();
  expect(api.profile?.full_name).toBe('latest');
});

it('rejects a retained refresh callback across A to B to A', async () => {
  await start();
  const oldRefresh = api.refreshProfile;
  await changeUser('B'); await changeUser('A');
  queueRead('A', Promise.resolve({ data: mockProfileFor('A', 'obsolete callback') }));
  let value: Profile | null = null;
  await act(async () => { value = await oldRefresh(); });
  expect(value).toBeNull();
  expect(api.profile?.full_name).toBe('A');
});

it('discards a refresh that was still hydrating its school when the account changed', async () => {
  await start();
  const school = deferred<null>();
  mockFetchTeam.mockReturnValueOnce(school.promise);
  queueRead('A', Promise.resolve({ data: { ...mockProfileFor('A'), school_id: 'school-A' } }));
  let result!: Promise<Profile | null>;
  await act(async () => { result = api.refreshProfile(); });
  await changeUser('B');
  await act(async () => school.resolve(null));
  expect(await result).toBeNull();
  expect(api.profile?.user_id).toBe('B');
});

it('discards a refresh that was hydrating local onboarding when signed out', async () => {
  await start();
  const local = deferred<null>();
  mockReadOnboarding.mockReturnValueOnce(local.promise);
  let result!: Promise<Profile | null>;
  await act(async () => { result = api.refreshProfile(); });
  await changeUser(null);
  await act(async () => local.resolve(null));
  expect(await result).toBeNull();
  expect(api.profile).toBeNull();
});

it('does not let a late bootstrap session replace a newer auth event', async () => {
  const bootstrap = deferred<{ data: { session: Session | null } }>();
  mockGetSession.mockReturnValue(bootstrap.promise);
  await render(<AuthProvider><Probe /></AuthProvider>); await flush();
  await changeUser('B');
  await act(async () => bootstrap.resolve({ data: { session: sessionFor('A') } }));
  expect(api.user?.id).toBe('B');
  expect(api.profile?.user_id).toBe('B');
  expect(api.loading).toBe(false);
});

it('ignores a delayed profile ensure after a newer account has hydrated', async () => {
  await start();
  const ensure = deferred<void>();
  mockEnsureFanProfile.mockReturnValueOnce(ensure.promise);
  await changeUser('C'); await changeUser('B');
  await act(async () => ensure.resolve(undefined));
  expect(api.user?.id).toBe('B');
  expect(api.profile?.user_id).toBe('B');
});

it('does not reinstall an old completed sign-in after another account arrives', async () => {
  await start();
  const signIn = deferred<Session>();
  mockPasswordSignIn.mockReturnValueOnce(signIn.promise);
  let result!: Promise<void>;
  await act(async () => { result = api.signInWithEmailPassword('a@example.test', 'unused'); });
  await changeUser('B');
  await act(async () => signIn.resolve(sessionFor('A')));
  await result;
  expect(api.user?.id).toBe('B');
  expect(api.profile?.user_id).toBe('B');
});

it('returns null when an outstanding refresh completes after its provider unmounts', async () => {
  const view = await start();
  const outgoing = deferred<{ data: Profile | null }>();
  queueRead('A', outgoing.promise);
  let result!: Promise<Profile | null>;
  await act(async () => { result = api.refreshProfile(); });
  await view.unmount();
  await act(async () => outgoing.resolve({ data: mockProfileFor('A') }));
  expect(await result).toBeNull();
});

it('keeps the current profile visible during a same-owner session refresh', async () => {
  await start();
  const updated = deferred<{ data: Profile | null }>();
  queueRead('A', updated.promise);
  await changeUser('A');
  expect(api.profile?.full_name).toBe('A');
  await act(async () => updated.resolve({ data: mockProfileFor('A', 'updated') }));
  expect(api.profile?.full_name).toBe('updated');
});

it('ignores an outgoing scoped Auth notification before it can replace the incoming account', async () => {
  await start('B');
  mockEnsureFanProfile.mockClear();
  let current = true;
  await expect(authPublication.run('token-A', () => {
    if (!current) throw new Error('Account changed');
  }, async () => {
    current = false;
    await act(async () => { mockAuthListener('SIGNED_IN', sessionFor('A')); });
  })).rejects.toThrow('Account changed');
  expect(api.user?.id).toBe('B');
  expect(api.profile?.user_id).toBe('B');
  expect(mockEnsureFanProfile).not.toHaveBeenCalled();
  expect(offlineQueue.captureActor('B')?.isCurrent()).toBe(true);
});

it('accepts a current scoped token refresh and ordinary sign-out without changing the owner lifetime', async () => {
  await start();
  const lifetime = api.isSessionCurrent;
  const refreshed = { ...sessionFor('A'), access_token: 'refreshed-A' };
  await authPublication.run(refreshed.access_token, () => undefined, async () => {
    await act(async () => { mockAuthListener('TOKEN_REFRESHED', refreshed); });
  });
  expect(api.session?.access_token).toBe('refreshed-A');
  expect(api.isSessionCurrent).toBe(lifetime);
  await act(async () => { mockAuthListener('SIGNED_OUT', null); });
  expect(api.user).toBeNull();
  expect(api.profile).toBeNull();
  expect(lifetime?.()).toBe(false);
});

it('clears account role overrides while keeping the explicit Studio preview', async () => {
  await start();
  await act(async () => { await api.previewAsRole('operator'); await api.addUserRole('athlete'); });
  expect(api.isAthlete).toBe(true);
  await changeUser('B');
  expect(api.roles).toEqual(['fan', 'operator']);
  expect(api.activeRole).toBe('fan');
  expect(api.studioUnlocked).toBe(true);
  expect(api.role).toBe('operator');
});

it('rejects a profile response whose owner does not match the active account', async () => {
  await start();
  queueRead('A', Promise.resolve({ data: mockProfileFor('B') }));
  let result: Profile | null = null;
  await act(async () => { result = await api.refreshProfile(); });
  expect(result).toBeNull();
  expect(api.profile).toBeNull();
});

it('does not transfer the birth-prompt dismissal to an incoming account', async () => {
  await start();
  queueRead('A', Promise.resolve({ data: { ...mockProfileFor('A'), birth_year: null, age_check_required: false } }));
  await act(async () => { await api.refreshProfile(); api.dismissBirthPrompt(); });
  expect(api.birthPrompt).toBeNull();
  queueRead('B', Promise.resolve({ data: { ...mockProfileFor('B'), birth_year: null, age_check_required: false } }));
  await changeUser('B');
  expect(api.birthPrompt).toBe('optional');
});

it('invalidates a retained account guard across auth turnover batched into one render', async () => {
  await start();
  const oldGuard = api.isSessionCurrent;
  expect(oldGuard?.()).toBe(true);
  await act(async () => {
    mockAuthListener('SIGNED_IN', sessionFor('B'));
    mockAuthListener('SIGNED_IN', sessionFor('A'));
    expect(oldGuard?.()).toBe(false);
  });
  expect(api.user?.id).toBe('A');
  expect(api.isSessionCurrent?.()).toBe(true);
  expect(api.isSessionCurrent).not.toBe(oldGuard);
});

it('preserves the account guard through a same-owner token refresh', async () => {
  await start();
  const guard = api.isSessionCurrent;
  expect(guard?.()).toBe(true);
  await act(async () => mockAuthListener('TOKEN_REFRESHED', {
    ...sessionFor('A'), access_token: 'refreshed-A',
  }));
  expect(guard?.()).toBe(true);
  expect(api.isSessionCurrent).toBe(guard);
  expect(api.session?.access_token).toBe('refreshed-A');
});


it('refuses a retained edit callback before it changes the incoming profile or writes', async () => {
  await start();
  const oldEdit = api.updateProfile;
  await changeUser('B');
  await act(async () => { await expect(oldEdit({ full_name: 'A edit' })).rejects.toThrow(/account changed/); });
  expect(api.profile?.full_name).toBe('B');
  expect(mockProfileUpdate).not.toHaveBeenCalled();
});

it('refuses retained role callbacks across A to B to A without restoring obsolete capabilities', async () => {
  await start();
  const oldAdd = api.addUserRole;
  const oldActive = api.setActiveRole;
  await changeUser('B'); await changeUser('A');
  await act(async () => {
    await expect(oldAdd('athlete')).rejects.toThrow(/account changed/);
    await expect(oldActive('athlete')).rejects.toThrow(/account changed/);
  });
  expect(api.isAthlete).toBe(false);
  expect(api.activeRole).toBe('fan');
  expect(mockRoleUpdate).not.toHaveBeenCalled();
  expect(mockProfileUpdate).not.toHaveBeenCalled();
});

it('does not publish a deferred age confirmation into an incoming account', async () => {
  await start();
  const pending = deferred<void>();
  mockConfirmAge.mockReturnValueOnce(pending.promise);
  let task!: Promise<void>;
  await act(async () => { task = api.confirmAge13Plus(); });
  queueRead('B', Promise.resolve({ data: { ...mockProfileFor('B'), age_confirmed_13_plus: false } }));
  await changeUser('B');
  await act(async () => pending.resolve(undefined));
  await task;
  expect(api.profile?.age_confirmed_13_plus).toBe(false);
});

it('returns a deferred under-13 block for A without signing out incoming B', async () => {
  await start();
  const pending = deferred<'blocked'>();
  mockRecordBirth.mockReturnValueOnce(pending.promise);
  let task!: Promise<'ok' | 'blocked'>;
  await act(async () => { task = api.recordBirthMonth(2020, 2); });
  await changeUser('B');
  await act(async () => pending.resolve('blocked'));
  expect(await task).toBe('blocked');
  expect(api.user?.id).toBe('B');
  expect(mockSignOutRemote).not.toHaveBeenCalled();
});

it('does not publish A birth month into B after a deferred successful birth update', async () => {
  await start();
  const pending = deferred<'ok'>();
  mockRecordBirth.mockReturnValueOnce(pending.promise);
  let task!: Promise<'ok' | 'blocked'>;
  await act(async () => { task = api.recordBirthMonth(1990, 7); });
  await changeUser('B');
  await act(async () => pending.resolve('ok'));
  expect(await task).toBe('ok');
  expect(api.profile?.birth_year).toBeUndefined();
});

it('does not merge a deferred role grant into B or continue A onboarding as B', async () => {
  await start();
  const pending = deferred<{ data: string[]; error: null }>();
  mockRoleUpdate.mockReturnValueOnce(pending.promise);
  const onboard = { team: { id: 'school-A', name: 'School A', division: 'varsity' }, sport: 'rugby', jersey: '', position: '', classYear: '' } as Parameters<typeof api.completeAthleteOnboarding>[0];
  let task!: Promise<void>;
  await act(async () => { task = api.completeAthleteOnboarding(onboard); });
  await changeUser('B');
  await act(async () => pending.resolve({ data: ['fan', 'athlete'], error: null }));
  await task;
  expect(api.isAthlete).toBe(false);
  expect(api.profile?.school_id).toBeNull();
  expect(mockSaveOnboarding).not.toHaveBeenCalled();
});

it('does not publish deferred onboarding into B after its A role step completed', async () => {
  await start();
  const pending = deferred<void>();
  mockSaveOnboarding.mockReturnValueOnce(pending.promise);
  const onboard = { team: { id: 'school-A', name: 'School A', division: 'varsity' }, sport: 'rugby', jersey: '', position: '', classYear: '' } as Parameters<typeof api.completeAthleteOnboarding>[0];
  let task!: Promise<void>;
  await act(async () => { task = api.completeAthleteOnboarding(onboard); });
  await changeUser('B');
  await act(async () => pending.resolve(undefined));
  await task;
  expect(api.profile?.school_id).toBeNull();
  expect(api.profile?.team).toBeUndefined();
});

it('keeps a valid mutation alive through same-owner token refresh and still signs out a blocked current minor', async () => {
  await start();
  const pending = deferred<'ok'>();
  mockRecordBirth.mockReturnValueOnce(pending.promise);
  let task!: Promise<'ok' | 'blocked'>;
  await act(async () => { task = api.recordBirthMonth(1990, 7); });
  await changeUser('A');
  await act(async () => pending.resolve('ok'));
  expect(await task).toBe('ok');
  expect(api.profile?.birth_year).toBe(1990);
  mockRecordBirth.mockResolvedValueOnce('blocked');
  await act(async () => { expect(await api.recordBirthMonth(2020, 2)).toBe('blocked'); });
  expect(api.user).toBeNull();
  expect(mockSignOutRemote).toHaveBeenCalledTimes(1);
});

it('ignores a retained birth-prompt dismissal instead of hiding B prompt', async () => {
  await start();
  const oldDismiss = api.dismissBirthPrompt;
  queueRead('B', Promise.resolve({ data: { ...mockProfileFor('B'), birth_year: null, age_check_required: false } }));
  await changeUser('B');
  await act(async () => oldDismiss());
  expect(api.birthPrompt).toBe('optional');
  expect(await AsyncStorage.getItem('tapuai.birthPrompt.snoozedUntil.A')).toBeNull();
});


it('refuses retained age, birth and onboarding callbacks before any new-account mutation', async () => {
  await start();
  const oldAge = api.confirmAge13Plus;
  const oldBirth = api.recordBirthMonth;
  const oldOnboard = api.completeAthleteOnboarding;
  await changeUser('B');
  await act(async () => {
    await expect(oldAge()).rejects.toThrow(/account changed/);
    await expect(oldBirth(1990, 7)).rejects.toThrow(/account changed/);
    await expect(oldOnboard({} as Parameters<typeof oldOnboard>[0])).rejects.toThrow(/account changed/);
  });
  expect(api.profile?.full_name).toBe('B');
  expect(api.isAthlete).toBe(false);
  expect(mockConfirmAge).not.toHaveBeenCalled();
  expect(mockRecordBirth).not.toHaveBeenCalled();
  expect(mockSaveOnboarding).not.toHaveBeenCalled();
});

it('refuses an outgoing account retained signOut callback without ending B session', async () => {
  await start();
  const oldSignOut = api.signOut;
  await changeUser('B');
  await act(async () => { await expect(oldSignOut()).rejects.toThrow(/account changed/); });
  expect(api.user?.id).toBe('B');
  expect(mockSignOutRemote).not.toHaveBeenCalled();
});

it('does not clear B when a signOut already issued by A settles after the switch', async () => {
  await start();
  const pending = deferred<void>();
  mockSignOutRemote.mockReturnValueOnce(pending.promise);
  let task!: Promise<void>;
  await act(async () => { task = api.signOut(); });
  await changeUser('B');
  await act(async () => pending.resolve(undefined));
  await task;
  expect(api.user?.id).toBe('B');
  expect(api.profile?.user_id).toBe('B');
  expect(mockSignOutRemote).toHaveBeenCalledTimes(1);
});

it('preserves current-account edit, role selection, age and explicit signOut behavior', async () => {
  await start();
  await act(async () => { await api.updateProfile({ full_name: 'Updated A' }); await api.addUserRole('athlete'); });
  expect(api.profile?.full_name).toBe('Updated A');
  expect(api.isAthlete).toBe(true);
  await act(async () => { await api.setActiveRole('fan'); await api.confirmAge13Plus(); });
  expect(api.activeRole).toBe('fan');
  expect(mockProfileUpdate.mock.calls).toEqual([
    ['A', { full_name: 'Updated A' }], ['A', { active_role: 'fan' }],
  ]);
  expect(mockConfirmAge.mock.calls[0][0]).toBe('A');
  await act(async () => { await api.signOut(); });
  expect(api.user).toBeNull();
  expect(api.profile).toBeNull();
  expect(mockSignOutRemote).toHaveBeenCalledTimes(1);
});


it('does not publish a denied current-owner profile edit as saved', async () => {
  await start();
  mockProfileUpdate.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Permission denied' } });
  await act(async () => { await expect(api.updateProfile({ full_name: 'Denied name' })).rejects.toMatchObject({ message: 'Permission denied' }); });
  expect(api.profile?.full_name).toBe('A');
});

// The existing consent workflow owns the selected roster UUID; Auth forwards it without deriving a name match.
it.each(['33333333-3333-4333-8333-333333333333', null])('forwards explicit roster choice %s through the captured onboarding actor', async (selectedId) => {
  await start();
  const onboard = { team: { id: 'school-A', name: 'School A', division: 'varsity' }, sport: 'rugby', jersey: '', position: '', classYear: '' } as Parameters<typeof api.completeAthleteOnboarding>[0];
  const completeSelected = api.completeAthleteOnboarding as (payload: typeof onboard, selectedId?: string | null) => Promise<void>;
  await act(async () => { await completeSelected(onboard, selectedId); });
  expect(mockSaveOnboarding).toHaveBeenCalled();
  expect(mockSaveOnboarding.mock.calls[0][2].userId).toBe('A');
  expect(mockSaveOnboarding.mock.calls[0][3]).toBe(selectedId);
});

// A session event alone must never unlock account screens before its eligibility record arrives.
it('keeps account access pending through delayed profile creation and hydration', async () => {
  await start();
  expect(api.accountReady).toBe(true);
  const ensure = deferred<void>();
  mockEnsureFanProfile.mockReturnValueOnce(ensure.promise);
  await changeUser('B');
  expect(api.user?.id).toBe('B'); expect(api.accountReady).toBe(false);
  const profile = deferred<{ data: Profile | null }>();
  queueRead('B', profile.promise);
  await act(async () => ensure.resolve(undefined));
  expect(api.accountReady).toBe(false);
  await act(async () => profile.resolve({data:mockProfileFor('B')}));
  expect(api.accountReady).toBe(true);
});
it('keeps failed profile setup gated and allows a profile retry to recover', async () => {
  await start();
  queueRead('B', Promise.resolve({data:null}));
  await changeUser('B');
  expect(api.accountReady).toBe(false);
  await act(async () => { await api.refreshProfile(); });
  expect(api.accountReady).toBe(true);
});
