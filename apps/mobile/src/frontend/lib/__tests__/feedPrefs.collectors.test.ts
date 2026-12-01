/**
 * FEED-01: Phase 2 collectors must not write AsyncStorage while the counsel flag is off.
 */
const mockStore = new Map<string, string>();
let mockCurrentUser = 'a';
const actor = (userId = mockCurrentUser) => ({ userId, isAnonymous: false, isCurrent: () => userId === mockCurrentUser });

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
}));

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: { from: jest.fn() },
}));

describe('FEED-01 Phase 2 collectors', () => {
  const original = process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS;

  beforeEach(() => {
    mockStore.clear();
    mockCurrentUser = 'a';
    jest.resetModules();
  });

  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS;
    else process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = original;
  });

  it('does not persist view/save/hide history when the flag is off', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '0';
    const {
      rememberFeedViewTouch,
      rememberFeedSaveTouch,
      rememberFeedHideAthlete,
      readFeedViewTouches,
      readFeedSaveTouches,
      readFeedHideDemotions,
    } = await import('@/lib/feedPrefs');

    await rememberFeedViewTouch({
      clipId: 'c1',
      athleteId: 'a1',
      school: 'East',
      sport: 'Football',
      atMs: Date.now(),
    }, actor());
    await rememberFeedSaveTouch({
      clipId: 'c1',
      athleteId: 'a1',
      school: 'East',
      sport: 'Football',
      atMs: Date.now(),
    }, actor());
    await rememberFeedHideAthlete('a1', actor());
    await rememberFeedHideAthlete('a1', actor());

    expect(await readFeedViewTouches(actor())).toEqual([]);
    expect(await readFeedSaveTouches(actor())).toEqual([]);
    expect((await readFeedHideDemotions(actor())).size).toBe(0);
    expect(mockStore.size).toBe(0);
  });

  it('persists when the flag is on', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '1';
    const { rememberFeedViewTouch, readFeedViewTouches } = await import('@/lib/feedPrefs');
    await rememberFeedViewTouch({
      clipId: 'c2',
      athleteId: 'a2',
      sport: 'Soccer',
      atMs: 123,
    }, actor());
    const views = await readFeedViewTouches(actor());
    expect(views).toHaveLength(1);
    expect(views[0].clipId).toBe('c2');
  });
  it('isolates current accounts and leaves unassigned device-wide history untouched', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '1';
    const { rememberFeedViewTouch, readFeedViewTouches } = await import('@/lib/feedPrefs');
    mockStore.set('tapuai.feedViewTouches', JSON.stringify([{ clipId: 'legacy', atMs: 1 }]));
    await rememberFeedViewTouch({ clipId: 'a-clip', atMs: 2 }, actor());
    mockCurrentUser = 'b';
    expect(await readFeedViewTouches(actor())).toEqual([]);
    await rememberFeedViewTouch({ clipId: 'b-clip', atMs: 3 }, actor());
    expect((await readFeedViewTouches(actor())).map(row => row.clipId)).toEqual(['b-clip']);
    mockCurrentUser = 'a';
    expect((await readFeedViewTouches(actor())).map(row => row.clipId)).toEqual(['a-clip']);
    expect(mockStore.get('tapuai.feedViewTouches')).toBe(JSON.stringify([{ clipId: 'legacy', atMs: 1 }]));
  });
  it('refuses missing, anonymous and expired actors before any local signal read or write', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '1';
    const { rememberFeedViewTouch, readFeedViewTouches } = await import('@/lib/feedPrefs');
    for (const denied of [undefined, { ...actor(), isAnonymous: true }, { ...actor(), isCurrent: () => false }]) {
      await rememberFeedViewTouch({ clipId: 'denied', atMs: 1 }, denied);
      expect(await readFeedViewTouches(denied)).toEqual([]);
    }
    expect(mockStore.size).toBe(0);
  });
  it('serializes concurrent same-account modifications without losing local intents', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '1';
    const { rememberFeedSaveTouch, readFeedSaveTouches, rememberFeedHideAthlete, readFeedHideDemotions } = await import('@/lib/feedPrefs');
    await Promise.all([rememberFeedSaveTouch({ clipId: 'first', atMs: 1 }, actor()), rememberFeedSaveTouch({ clipId: 'second', atMs: 2 }, actor())]);
    expect((await readFeedSaveTouches(actor())).map(row => row.clipId)).toEqual(['second', 'first']);
    await Promise.all([rememberFeedHideAthlete('athlete', actor()), rememberFeedHideAthlete('athlete', actor())]);
    expect((await readFeedHideDemotions(actor())).has('athlete')).toBe(true);
  });
  it('drops a departed actor after a held storage read before dispatching any write', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '1';
    const storage = (await import('@react-native-async-storage/async-storage')).default;
    const { rememberFeedSaveTouch } = await import('@/lib/feedPrefs');
    let resolve!: (raw: string | null) => void;
    (storage.getItem as jest.Mock).mockImplementationOnce(() => new Promise<string | null>(done => { resolve = done; }));
    const pending = rememberFeedSaveTouch({ clipId: 'departed', atMs: 1 }, actor());
    await Promise.resolve(); await Promise.resolve();
    mockCurrentUser = 'b'; resolve(null); await pending;
    expect(mockStore.size).toBe(0);
  });
  it('does not return a held outgoing read to the incoming account', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '1';
    const storage = (await import('@react-native-async-storage/async-storage')).default;
    const { readFeedViewTouches } = await import('@/lib/feedPrefs');
    let resolve!: (raw: string | null) => void;
    (storage.getItem as jest.Mock).mockImplementationOnce(() => new Promise<string | null>(done => { resolve = done; }));
    const pending = readFeedViewTouches(actor()); await Promise.resolve(); await Promise.resolve();
    mockCurrentUser = 'b'; resolve(JSON.stringify([{ clipId: 'private-a', atMs: 1 }]));
    expect(await pending).toEqual([]);
  });
  it('recovers the per-key queue after storage rejects and preserves the existing200-touch cap', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '1';
    const storage = (await import('@react-native-async-storage/async-storage')).default;
    const { rememberFeedViewTouch, readFeedViewTouches } = await import('@/lib/feedPrefs');
    (storage.setItem as jest.Mock).mockRejectedValueOnce(new Error('Storage full'));
    await expect(rememberFeedViewTouch({ clipId: 'failed', atMs: 0 }, actor())).rejects.toThrow('Storage full');
    mockStore.set('tapuai.feedViewTouches.a', JSON.stringify(Array.from({ length: 200 }, (_, i) => ({ clipId: `clip-${i}`, atMs: i }))));
    await rememberFeedViewTouch({ clipId: 'new', atMs: 201 }, actor());
    const rows = await readFeedViewTouches(actor()); expect(rows).toHaveLength(200); expect(rows[0].clipId).toBe('new');
    expect(rows.some(row => row.clipId === 'failed' || row.clipId === 'clip-199')).toBe(false);
  });
  it('never attributes legacy save or hide history and preserves existing hide expiry', async () => {
    process.env.EXPO_PUBLIC_FEED_IMPLICIT_SIGNALS = '1';
    const { readFeedSaveTouches, readFeedHideDemotions, rememberFeedHideAthlete } = await import('@/lib/feedPrefs');
    const saved = JSON.stringify([{ clipId: 'legacy-save', atMs: 1 }]), hidden = JSON.stringify({ legacy: { count: 2, untilMs: Date.now() + 1000 } });
    mockStore.set('tapuai.feedSaveTouches', saved); mockStore.set('tapuai.feedHideAthletes', hidden);
    expect(await readFeedSaveTouches(actor())).toEqual([]); expect((await readFeedHideDemotions(actor())).size).toBe(0);
    await rememberFeedHideAthlete('new', actor()); expect((await readFeedHideDemotions(actor())).size).toBe(0);
    await rememberFeedHideAthlete('new', actor()); expect((await readFeedHideDemotions(actor())).has('new')).toBe(true);
    mockStore.set('tapuai.feedHideAthletes.a', JSON.stringify({ expired: { count: 2, untilMs: Date.now() - 1 } }));
    expect((await readFeedHideDemotions(actor())).size).toBe(0);
    expect(mockStore.get('tapuai.feedSaveTouches')).toBe(saved); expect(mockStore.get('tapuai.feedHideAthletes')).toBe(hidden);
  });
});
