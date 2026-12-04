/** QUIZ-02 optional preparation, foreground timed round and own terminal history.
 * QUIZ-03 adds rounds of up to five with Next, true/false questions, the family challenge (groups), the badge shelf
 * and season recap, and a sport preselected from an athlete's profile.
 * QUIZ-04 adds the "This week" strip (separate personal / group / Life rounds), the personal level, the Life Playbook
 * opt-in card and home, and "Back to this week's rounds" after a round so another kind can start. Group pages never
 * show Life; a missing Life migration hides every Life piece.
 * QUIZ-04 fun presentation (2026-10-15): the screen mounts the effects provider (Reduce Motion, sound choice, page
 * focus), shows the "Sound on / Sound off" switch, and celebrates a level-up once when the level read after a round is
 * higher than the level before it. Effects never delay Start, an answer, Next or End, and leaving still ends a round.
 * QUIZ-05: one report state per account (`useQuestionReports`) is shared by the reveal and the round summary, so a
 * question reported at its reveal reads as reported in the summary too. A personal sport round for the Learn card's
 * sport, opened from that card, carries the athlete's player id to Start (`learnAthlete`); nothing on this screen names
 * the athlete.
 * Highlight Play (`autoPlay`) starts a 30-second all-sports round only when this account already saved the trivia notice.
 * A live round fills a phone-width stage so the question and answers stay on screen.
 * The fan bar stays pinned at the bottom so Home is always one tap, including during a round (leaving ends it).
 * QUIZ-UX-01 groups idle discovery into source-authorized sections; local navigation cancels unstarted intent.
 * Live/pending/uncertain/terminal recovery and privacy controls stay available outside those sections.
 * @sideEffects Explicit account/round SDK actions and usable Back/account Home; no automatic Start or secret persistence.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type TextInstance, type ScrollViewInstance } from 'react-native';
import { useIsFocused, useRouter, type Href } from 'expo-router';
import { ScreenShell } from '@/components/ScreenShell';
import { PlayNavBar } from '@/components/UI/PlayNavBar';
import { useAuth } from '@/context/AuthContext';
import { useSportQuiz, type SportQuizState } from '@/hooks/useSportQuiz';
import { useTimedSportQuizRound } from '@/hooks/useTimedSportQuizRound';
import { useTriviaGroups } from '@/hooks/useTriviaGroups';
import { useTriviaBadges } from '@/hooks/useTriviaBadges';
import { useLifePlaybook, lifeOn, lifeVisible } from '@/hooks/useLifePlaybook';
import { useTriviaLevel } from '@/hooks/useTriviaLevel';
import { LIFE_LEVELS, type LifeChapterId, type LifeLevel } from '@shared/lifePlaybook';
import { ROLE_HOME } from '@/lib/roles';
import { TIMED_QUIZ_NOTICE_VERSION, type TimedQuizTopic } from '@shared/timedSportQuiz';
import { FOCAL } from '@/theme/motion';
import { DISPLAY_TEXT, figtree, TYPE } from '@/theme/fonts';
import { telemetry } from '@/services/TelemetryManager';
import { useScreenMountTime } from '@/hooks/useScreenMountTime';
import { QuizButton } from './QuizButton';
import { SportQuizPreparation } from './SportQuizPreparation';
import { SportQuizPreferences } from './SportQuizPreferences';
import { SportQuizHistory } from './SportQuizHistory';
import { nextWeekUnlockLine } from '@/lib/quizWeek';
import { RevealBanner, SportQuizRound, SportQuizRoundSummary, focusSoon, revealOf } from './SportQuizRound';
import { useQuestionReports } from './QuestionReport';
import { LevelUpCelebration, QuizFxProvider, QuizSoundToggle, useQuizFx } from './QuizFx';
import { SportQuizGroups } from './SportQuizGroups';
import { SportQuizGroupPage } from './SportQuizGroupPage';
import { SportQuizBadgeShelf } from './SportQuizBadgeShelf';
import { SportQuizAllowances } from './SportQuizAllowances';
import { SportQuizLevel } from './SportQuizLevel';
import { LifePlaybookCard } from './LifePlaybookCard';
import { LifePlaybookHome } from './LifePlaybookHome';
import { triviaPreviewAvailable } from './TriviaPreview';
import { NOT_SWITCHED_ON } from '@/lib/rpc';
/** `life` is set (a chapter id, or null for any open chapter) only for a Life Playbook round. */
type PreparationIntent = { topic: TimedQuizTopic; sport: string | null; duration: 30 | 90; group: string | null; life?: LifeChapterId | null; key: string; generation: number };
type GroupPreparation = { groupId: string; label: string; theme: string | null };
type QuizSection = 'play' | 'groups' | 'life' | 'progress';
const SECTION_LABELS: Record<QuizSection, string> = {play: 'My round', groups: 'Play together', life: 'Life Playbook', progress: 'My progress'};
const SECTION_HINTS: Record<QuizSection, string> = {play: 'Topics & timing', groups: 'Family & friends', life: 'Everyday skills', progress: 'Badges & history'};
/** Selected sections are real controls; accents stay decorative and labels can wrap at large text sizes. */
function SectionChoice({section, selected, disabled, stacked, wide, onPress}: {section: QuizSection; selected: boolean; disabled: boolean; stacked: boolean; wide: boolean; onPress: () => void}) {
    return <Pressable {...(Platform.OS === 'web' ? {'aria-pressed': selected} : {})} accessibilityRole="button" accessibilityLabel={SECTION_LABELS[section]}
        accessibilityState={{selected, disabled}} disabled={disabled} onPress={onPress}
        style={({pressed}) => [styles.sectionTab, wide && styles.wideTab, stacked && styles.fullTab, selected && styles.selectedTab, (pressed || disabled) && styles.tabDim]}>
        <Text style={[styles.tabLabel, selected && styles.selectedTabLabel]}>{SECTION_LABELS[section]}</Text>
        <Text style={[styles.tabHint, selected && styles.selectedTabLabel]}>{SECTION_HINTS[section]}</Text>
    </Pressable>;
}
const isForeground = () => (AppState.currentState === 'active' || AppState.currentState == null) && !(Platform.OS === 'web' && typeof document !== 'undefined' && document.visibilityState !== 'visible');
/** @purpose Remount preparation/round with canonical identity, while navigation remains available during every state. */
export function SportQuizScreen({ initialSport = null, learnAthlete = null, autoPlay = false }: { initialSport?: string | null; learnAthlete?: string | null; autoPlay?: boolean } = {}) { const quiz = useSportQuiz(); const focused = useIsFocused(); return <ScreenShell edges={['top', 'left', 'right']} style={styles.docked}><QuizFxProvider focused={focused}><SportQuizContent key={quiz.identityKey ?? 'unavailable'} quiz={quiz} initialSport={initialSport} learnAthlete={learnAthlete} autoPlay={autoPlay}/></QuizFxProvider></ScreenShell>; }
/** The level a round started at; `undefined` while no round is being watched. */
type LevelBaseline = LifeLevel | null | undefined;
/** @purpose The single-question (QUIZ-02) result: the same kicker and cue as a round's reveal, once per result. */
function TimedReveal({ result }: { result: { was_correct: boolean | null; answered_option: number | null; item_status?: string | null } }) {
    const fx = useQuizFx();
    const reveal = revealOf({ answered_option: result.answered_option, was_correct: result.was_correct, item_status: (result.item_status ?? 'answered') as never });
    useEffect(() => { if (reveal) fx.play(reveal); },
        // Once per result.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        []);
    return reveal ? <RevealBanner reveal={reveal} sport={null} seed={1}/> : null;
}
function SportQuizContent({ quiz, initialSport, learnAthlete, autoPlay }: {
    quiz: SportQuizState;
    initialSport: string | null;
    learnAthlete: string | null;
    autoPlay: boolean;
}) {
    useScreenMountTime('sport-quiz');
    const auth = useAuth();
    const router = useRouter();
    const focused = useIsFocused();
    const changed = async () => { await quiz.refresh(); await quiz.loadHistory(); };
    const life = useLifePlaybook(quiz.identityKey, quiz.profileId);
    const level = useTriviaLevel(quiz.identityKey, quiz.profileId);
    const fx = useQuizFx();
    const round = useTimedSportQuizRound({ identityKey: quiz.identityKey, profileId: quiz.profileId, snapshot: quiz.snapshot, focused, onChanged: changed, life: life.snapshot });
    const groups = useTriviaGroups(quiz.identityKey, quiz.profileId);
    const badges = useTriviaBadges(quiz.identityKey, quiz.profileId);
    const reports = useQuestionReports(quiz.profileId);
    const [groupPrep, setGroupPrep] = useState<GroupPreparation | null>(null);
    const [chosenSection, setChosenSection] = useState<QuizSection>('play');
    const scrollRef = useRef<ScrollViewInstance>(null);
    const localBack = useRef<() => boolean>(() => false);
    const {fontScale, width} = useWindowDimensions();
    // Retained callbacks consult the current admission, not the render that created the control.
    const navigation = useRef({local: false, disabled: true, sections: [] as QuizSection[]});
    // Where a screen reader goes after a control it pressed disappears: the strip (or the page title) after "Back to
    // this week's rounds", the skipped line after Skip.
    const titleRef = useRef<TextInstance>(null);
    const weekRef = useRef<TextInstance>(null);
    const skippedRef = useRef<TextInstance>(null);
    const [refocus, setRefocus] = useState<{ to: 'week' | 'skipped'; n: number } | null>(null);
    useEffect(() => refocus ? focusSoon(refocus.to === 'skipped' ? skippedRef : weekRef.current ? weekRef : titleRef) : undefined, [refocus]);
    const s = quiz.snapshot;
    const busy = !!quiz.busy || !!round.busy;
    const sourceKey = JSON.stringify([quiz.identityKey, s?.week_start ?? null]);
    const preparation = useRef({ key: sourceKey, generation: 0, active: true, focused, foreground: isForeground() });
    // Invalidate synchronously: returning before a notice response must not revive the earlier choice.
    if (preparation.current.key !== sourceKey || (preparation.current.focused && !focused))
        ++preparation.current.generation;
    preparation.current.key = sourceKey;
    preparation.current.focused = focused;
    const [intent, setIntent] = useState<PreparationIntent | null>(null);
    const invalidatePreparation = useCallback(() => { ++preparation.current.generation; setIntent(null); }, []);
    const validIntent = useCallback((choice: PreparationIntent) => {
        const p = preparation.current;
        return p.active && p.focused && p.foreground && isForeground() && choice.key === p.key && choice.generation === p.generation;
    }, []);
    useEffect(() => {
        preparation.current.active = true;
        const subscription = AppState.addEventListener('change', state => {
            preparation.current.foreground = state === 'active';
            if (!preparation.current.foreground) invalidatePreparation();
        });
        const visibility = () => {
            preparation.current.foreground = isForeground();
            if (!preparation.current.foreground) invalidatePreparation();
        };
        if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', visibility);
        return () => {
            preparation.current.active = false;
            ++preparation.current.generation;
            subscription.remove();
            if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibility);
        };
    }, [invalidatePreparation]);
    useEffect(() => { if (quiz.identityKey && focused && quiz.snapshot)
        void quiz.loadHistory(); }, [quiz.identityKey, focused, quiz.snapshot?.history_version, quiz.loadHistory]);
    const begin = useCallback((choice: Pick<PreparationIntent, 'topic' | 'sport' | 'duration' | 'group' | 'life'>) => choice.life !== undefined
        ? round.startLife(choice.life, choice.duration) : choice.group
        ? round.startGroup(choice.group, choice.duration)
        // QUIZ-05: only the Learn card's own sport round carries the athlete hint.
        : round.start(choice.topic, choice.sport, choice.duration, learnAthlete && choice.topic === 'sport' && !!choice.sport && choice.sport.trim().toLowerCase() === initialSport?.trim().toLowerCase() ? learnAthlete : null),
    [round.start, round.startGroup, round.startLife, learnAthlete, initialSport]);
    useEffect(() => {
        if (!intent) return;
        if (!validIntent(intent)) { setIntent(null); return; }
        if (quiz.snapshot?.preferences.notice_version === TIMED_QUIZ_NOTICE_VERSION) {
            setIntent(null);
            void begin(intent);
        }
    }, [intent, focused, sourceKey, quiz.snapshot?.preferences.notice_version, begin, validIntent]);
    // A finished group round refreshes that group's page so the played mark and totals are current.
    const finishedGroup = round.ended ? round.groupId : null;
    useEffect(() => {
        if (!finishedGroup) return;
        setGroupPrep(null);
        void badges.refresh();
        void groups.refresh();
        if (groups.openId === finishedGroup) void groups.reloadPage(finishedGroup);
    }, [finishedGroup]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per finished group round
    // Erasure (and other history changes) can clear levels; re-read them while no round is open, never on first mount.
    const historyVersion = quiz.snapshot?.history_version;
    const seenHistory = useRef(historyVersion);
    const roundOpen = !!round.live || !!round.between || round.closing || round.pendingStart;
    useEffect(() => {
        if (historyVersion === undefined || roundOpen) return;
        if (seenHistory.current === undefined) { seenHistory.current = historyVersion; return; }
        if (seenHistory.current === historyVersion) return;
        seenHistory.current = historyVersion;
        void level.refresh();
        void life.refresh();
    }, [historyVersion, roundOpen]); // eslint-disable-line react-hooks/exhaustive-deps -- refresh once per history revision
    // Level up: remember the level when a round opens; after it ends, a higher level read celebrates exactly once.
    const levelKey = level.level?.level ?? null;
    const levelBefore = useRef<LevelBaseline>(undefined);
    const [levelUp, setLevelUp] = useState<string | null>(null);
    useEffect(() => {
        if (roundOpen && !round.ended && levelBefore.current === undefined) levelBefore.current = levelKey;
        if (!roundOpen && !round.ended) { levelBefore.current = undefined; setLevelUp(null); }
    }, [roundOpen, round.ended, levelKey]);
    useEffect(() => {
        const before = levelBefore.current;
        if (!round.ended || !before || !level.level) return;
        if (LIFE_LEVELS.indexOf(level.level.level) > LIFE_LEVELS.indexOf(before)) {
            levelBefore.current = undefined;
            setLevelUp(level.level.level_label);
            fx.play('levelUp');
        }
    }, [round.ended, levelKey]); // eslint-disable-line react-hooks/exhaustive-deps -- compare once per level read
    // iOS ignores live regions, so the Turn on / Turn off confirmation is announced once (same pattern as SportQuizRound).
    useEffect(() => { if (life.notice && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility?.(life.notice); }, [life.notice]);
    // Any finished round can move the level, the Life week and badges; read them once when it ends.
    useEffect(() => {
        if (!round.ended) return;
        void level.refresh();
        void life.refresh();
        void badges.refresh();
    }, [round.ended]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per finished round
    const home = () => { invalidatePreparation(); round.leave('left_page'); router.replace(ROLE_HOME[auth.role] as Href); };
    const renderedPreparation = {key: sourceKey, generation: preparation.current.generation};
    const start = async (topic: TimedQuizTopic, sport: string | null, duration: 30 | 90, group: string | null = null, lifeChapter?: LifeChapterId | null) => {
        if (!s) return;
        const choice = { topic, sport, duration, group, life: lifeChapter, ...renderedPreparation };
        if (!validIntent(choice)) return;
        if (s.preferences.notice_version !== TIMED_QUIZ_NOTICE_VERSION) {
            const receipt = await quiz.savePreferences({ invitation_mode: s.preferences.invitation_mode, topic_mode: s.preferences.topic_mode, notice_version: TIMED_QUIZ_NOTICE_VERSION });
            if (receipt && validIntent(choice)) setIntent(choice);
            return;
        }
        await begin(choice);
    };
    const inRound = !!round.live || !!round.between || round.closing;
    const roundSummary = round.ended && round.mode === 'round' && !round.unavailableQuestion;
    // Funnel: the terminal summary shown (completion, a server-ended week/pool, or a left round — the outcome
    // and counts tell them apart; abandonment itself was counted when the round was left). Keyed by receipt
    // so a re-render never double-counts. The dev-only demo never mounts this screen, so it stays silent.
    const completedReceipt = useRef<string | null>(null);
    useEffect(() => {
        const receipt = roundSummary && round.result ? round.result.request_id : null;
        if (receipt && completedReceipt.current !== receipt) {
            completedReceipt.current = receipt;
            telemetry.trackTriviaStep('complete', { kind: round.kind, answered: round.entries.length, planned: round.planned, outcome: round.result?.outcome ?? null });
        }
    }, [roundSummary, round.result, round.kind, round.entries.length, round.planned]);
    const timedResult = round.result?.result && round.mode !== 'round' ? round.result.result : null;
    const idle = !inRound && !round.pendingStart;
    const autoPlayOnce = useRef(false);
    const noticeSaved = s?.preferences.notice_version === TIMED_QUIZ_NOTICE_VERSION;
    useEffect(() => {
        if (!autoPlay || autoPlayOnce.current || !focused || !s || busy || !idle || round.ended || round.pendingStart) return;
        if (s.availability !== 'ready' || s.week_spent || !noticeSaved) return;
        autoPlayOnce.current = true;
        void start('sport', null, 30);
        // One Play from the Highlight tab. The saved notice is what allows this Start.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoPlay, focused, s, busy, idle, round.ended, round.pendingStart, noticeSaved]);
    const sports = s ? [...new Set(s.pools.filter(p => p.topic_category === 'sport').map(p => p.sport))] : [];
    const groupsVisible = !!s && idle && (!!s.groups_available || !!groups.mine?.groups.length || !!groups.mine?.removed.length);
    // QUIZ-04 servers keep separate weekly spots; a QUIZ-03 server has one round a week for everything.
    const separate = !!s?.week_spent_by_kind;
    const groupSpent = !!s && (separate ? s.week_spent_by_kind!.group : s.week_spent);
    const playable = !!s && s.availability === 'ready' && !groupSpent && !!s.groups_available && idle && !round.ended;
    const playNote = !s ? null : separate
        ? (groupSpent ? 'You’ve played this week’s group round. Your own round is separate.' : round.ended ? 'Tap Back to this week’s rounds first.' : !s.groups_available ? 'Group rounds are paused right now.' : null)
        : s.week_spent || round.ended ? 'You’ve used this week’s round. Come back next week to play with your group.' : !s.groups_available ? 'Group rounds are paused right now.' : null;
    // Group pages never show Life; Life also hides entirely when its migration is missing.
    const lifeAllowed = !life.switchedOff && lifeVisible(life.snapshot);
    const section: QuizSection = chosenSection === 'groups' && !groupsVisible || chosenSection === 'life' && !lifeAllowed || chosenSection === 'progress' && !s?.profile_id ? 'play' : chosenSection;
    const groupPageOpen = section === 'groups' && !!groups.openId && groupsVisible;
    const lifeShown = !groupPageOpen && !life.switchedOff && lifeVisible(life.snapshot);
    const lifeRow = separate && !groupPageOpen && lifeOn(life.snapshot) ? life.snapshot : null;
    const lifeCanStart = idle && !round.ended && !groupPrep && lifeOn(life.snapshot);
    const lifeNotice = !groupPageOpen ? <Text accessibilityLiveRegion="polite" style={life.notice ? styles.body : styles.srOnly}>{life.notice ?? ''}</Text> : null;
    const localNavigation = focused && isForeground() && idle && !round.ended && !round.pendingAnswer?.uncertain && s?.attempt?.status !== 'issued';
    const navigationDisabled = !!round.busy || (!!quiz.busy && quiz.busy !== 'preferences') || !!groups.busy || life.saving;
    const sections: QuizSection[] = ['play', ...(groupsVisible ? ['groups' as const] : []), ...(lifeAllowed ? ['life' as const] : []), ...(s?.profile_id ? ['progress' as const] : [])];
    navigation.current = {local: localNavigation, disabled: navigationDisabled, sections};
    const navigationCurrent = () => {const p = preparation.current; return p.active && p.focused && p.foreground && isForeground();};
    const changeSection = (next: QuizSection) => {
        const n = navigation.current;
        if (!navigationCurrent() || !n.local || n.disabled || !n.sections.includes(next)) return;
        invalidatePreparation(); setGroupPrep(null); setChosenSection(next);
        scrollRef.current?.scrollTo({y: 0, animated: false});
    };
    const backWithinQuiz = () => {
        const n = navigation.current;
        if (!navigationCurrent() || !n.local) return false;
        if (n.disabled) return !!groupPrep || groupPageOpen || section !== 'play';
        if (groupPrep) { invalidatePreparation(); setGroupPrep(null); return true; }
        if (groupPageOpen) { invalidatePreparation(); groups.close(); return true; }
        if (section !== 'play') { changeSection('play'); return true; }
        return false;
    };
    const back = () => { if (backWithinQuiz()) return; invalidatePreparation(); round.leave('left_page'); if (router.canGoBack())
        router.back();
    else
        router.replace(ROLE_HOME[auth.role] as Href); };
    const localBackBlocked = localNavigation && navigationDisabled && (!!groupPrep || groupPageOpen || section !== 'play');
    localBack.current = backWithinQuiz;
    useEffect(() => {
        if (Platform.OS !== 'android' || !focused) return;
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => localBack.current());
        return () => subscription.remove();
    }, [focused]);
    // Preferences/erasure stay reachable while a round exists, including uncertain and server-issued states.
    const showProgress = section === 'progress' || !idle || round.ended || !!round.pendingAnswer?.uncertain || s?.attempt?.status === 'issued';
    const leave = () => { invalidatePreparation(); round.leave('left_page'); };
    return <View style={[styles.phone, Platform.OS === 'web' && idle && !round.ended && styles.desktop, (inRound || round.pendingStart) && styles.stage]}><ScrollView ref={scrollRef} style={styles.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
 <View style={styles.stageBar}><QuizButton label="Back" quiet disabled={localBackBlocked} hint={localBackBlocked ? 'Available when the current save finishes.' : undefined} onPress={back}/><QuizButton label="Account Home" quiet onPress={home}/><QuizSoundToggle/></View>
 <View style={[styles.hero, (inRound || round.pendingStart) && styles.liveHero]}><Text style={styles.heroKicker}>Trivia</Text><Text ref={titleRef} accessibilityRole="header" style={[styles.heroTitle, (inRound || round.pendingStart) && styles.liveTitle]}>Sport Pop Quiz</Text>
 {!inRound && !round.pendingStart ? <Text style={styles.heroLede}>Pick your play. Discover something new.</Text> : null}
 <Text style={styles.heroCopy}>Optional timed trivia · Testing only</Text></View>
 {s && localNavigation && !groupPrep && !groupPageOpen ? <View style={styles.sectionTabs}>
 {sections.map(tab => <SectionChoice key={tab} section={tab} selected={section === tab} disabled={navigationDisabled} stacked={fontScale > 1.3} wide={Platform.OS === 'web' && width >= 700} onPress={() => changeSection(tab)}/>)}
 </View> : null}
 {(inRound || round.pendingStart) ? <SportQuizRound round={round} busy={busy} reports={reports} auraUserId={auth.user?.id ?? null}/> : null}
 {quiz.loading && !s ? <Text style={styles.body}>Checking quiz availability…</Text> : null}{!s && !quiz.loading && !quiz.error ? <Text style={styles.body}>Trivia is not available for this account. You can keep browsing.</Text> : null}
 {quiz.error ? <Text accessibilityRole="alert" style={styles.alert}>{quiz.error === NOT_SWITCHED_ON
   ? 'Trivia is not switched on for this server yet (quiz SQL not applied).'
   : quiz.error}</Text> : null}{round.error ? <Text accessibilityRole="alert" style={styles.body}>{round.error}</Text> : null}
 {life.error && !life.switchedOff ? <Text accessibilityRole="alert" style={styles.body}>{life.error}</Text> : null}
 {!s && quiz.error === NOT_SWITCHED_ON && triviaPreviewAvailable() ? (
   <QuizButton label="Try the trivia demo" onPress={() => router.push('/dev/trivia-preview' as Href)} />
 ) : null}
 {!s && quiz.error ? <QuizButton label="Refresh quiz" quiet disabled={busy} onPress={() => { void quiz.refresh(); void life.refresh(); void level.refresh(); }}/> : null}
 {s ? <><Text style={styles.body}>{`UTC week starts ${s.week_start}; next week ${s.week_end}.`}</Text>
 {separate && idle && section === 'play' && s.profile_id ? <SportQuizAllowances snapshot={s} life={lifeRow} headerRef={weekRef}/> : null}
 {idle && section === 'play' && s.profile_id ? <SportQuizLevel state={level}/> : null}
 {s.availability !== 'ready' ? <Text style={styles.body}>{s.availability === 'paused' ? 'Sport Pop Quiz is paused. Private history remains available.' : s.availability === 'not_enrolled' ? 'Trivia is not available for this account yet.' : 'Trivia is unavailable for this account right now.'}</Text> : null}
 {idle && section === 'play' && !round.ended && s.availability === 'ready' && !s.week_spent && !groupPrep ? <SportQuizPreparation snapshot={s} busy={busy || quiz.loading} initialSport={initialSport} quickStart={autoPlay && !noticeSaved} onStart={(...args) => { void start(...args); }}/> : null}
 {!inRound && !round.pendingStart ? <QuizButton label="Refresh quiz" quiet disabled={busy} onPress={() => { void quiz.refresh(); void life.refresh(); void level.refresh(); }}/> : null}
 {idle && section === 'groups' && !round.ended && s.availability === 'ready' && !groupSpent && groupPrep ? <SportQuizPreparation key={groupPrep.groupId} snapshot={s} busy={busy || quiz.loading} group={{ label: groupPrep.label, theme: groupPrep.theme }} onCancel={() => { if (navigation.current.local) { invalidatePreparation(); setGroupPrep(null); } }} onStart={(_topic, _sport, duration) => { void start('sport', null, duration, groupPrep.groupId); }}/> : null}
 {round.pendingStart ? <><Text style={styles.body}>We couldn’t confirm Start. You can retry the same choices while this page stays open and before time runs out.</Text><QuizButton label="Retry original Start" disabled={busy} onPress={() => { void round.retryStart(); }}/></> : null}
 {inRound || round.pendingStart || s.attempt?.status === 'issued' ? <QuizButton label="End round" quiet disabled={quiz.busy==='erase'} onPress={() => round.leave('user_end')}/> : null}
 {round.unavailableQuestion ? <Text accessibilityRole="alert" style={styles.body}>This question isn’t available, so the round ended safely. You can keep browsing.</Text> : null}
 {roundSummary ? <SportQuizRoundSummary round={round} reports={reports} nextWeekLine={nextWeekUnlockLine(s.week_start, s.preferences.topic_mode)}/> : null}
 {levelUp && round.ended ? <LevelUpCelebration label={levelUp}/> : null}
 {round.ended && !inRound ? <QuizButton label="Back to this week’s rounds" quiet onPress={() => { invalidatePreparation(); round.dismiss(); setRefocus(r => ({ to: 'week', n: (r?.n ?? 0) + 1 })); void quiz.refresh(); }}/> : null}
 {!inRound && !roundSummary && !round.unavailableQuestion && (round.ended || s.attempt?.status === 'expired' || s.attempt?.status === 'ended' || s.attempt?.status === 'issued') && !timedResult ? <Text style={styles.body}>Round ended or unavailable on this view. Leaving the page, hiding the app or tapping End round ends a round, and no question comes back after leaving. You can keep browsing and check private history.</Text> : null}
 {timedResult ? <View style={{ gap: 10 }}><Text accessibilityRole="header" style={styles.section}>Trivia complete</Text><TimedReveal result={timedResult}/><Text style={styles.body}>{timedResult.was_correct ? 'That’s right.' : 'Thanks for learning.'}</Text><Text style={styles.body}>{timedResult.explanation}</Text><Text style={styles.body}>Right or wrong, you get the same private badge. You’ll find it in your history below.</Text></View> : null}
 {!round.live && round.pendingAnswer?.uncertain ? <QuizButton label="Check my answer" disabled={busy} onPress={() => { void round.recoverAnswer(); }}/> : null}
 {s.attempt?.status === 'skipped' ? <Text ref={skippedRef} style={styles.body}>{separate ? 'You skipped your round this week. Your other rounds aren’t affected. Come back whenever you like.' : 'Skipped for this week. Come back whenever you like.'}</Text> : null}
 {/* On QUIZ-04 servers Skip spends only the personal round, so the label says so. */}
 {s.availability === 'ready' && !s.week_spent && idle && section === 'play' ? <QuizButton label={separate ? 'Skip my round this week' : 'Skip this week'} quiet disabled={busy || quiz.loading} onPress={() => { void quiz.skip().then(done => { if (done) setRefocus(r => ({ to: 'skipped', n: (r?.n ?? 0) + 1 })); }); }}/> : null}
 {groupsVisible && section === 'groups' && !groupPrep ? (groups.openId
        ? <SportQuizGroupPage groups={groups} sports={sports} playable={playable} playNote={playNote} onPlay={(groupId, label, theme) => setGroupPrep({ groupId, label, theme })} onBack={() => {invalidatePreparation(); groups.close();}}/>
        : <SportQuizGroups groups={groups}/>) : null}
 {/* Kept mounted (empty until Turn on / Turn off) so Android reads the change; iOS gets the announcement above. */}
 {lifeNotice}
 {lifeShown && section === 'life' && idle && !round.ended ? <LifePlaybookCard life={life}/> : null}
 {lifeShown && section === 'life' && idle ? <LifePlaybookHome life={life} canStart={lifeCanStart} busy={busy || life.saving} onStart={(chapter, duration) => { void start('sport', null, duration, null, chapter); }}/> : null}
 {idle && showProgress && s.profile_id ? <SportQuizBadgeShelf badges={badges}/> : null}
 {showProgress ? <><SportQuizPreferences snapshot={s} busy={!!quiz.busy} suppressed={quiz.invitationsSuppressed} uncertain={quiz.preferenceUncertain} onSave={p => { void quiz.savePreferences(p); }}/>
 <SportQuizHistory quiz={quiz} onBeforeErase={round.discardForHistoryErase} lifeKnown={lifeVisible(life.snapshot)}/></> : null}</> : null}
 </ScrollView>
 <PlayNavBar onBeforeLeave={leave}/>
 </View>;
}

const styles = StyleSheet.create({
    docked: { paddingBottom: 0 },
    phone: { flex: 1, width: '100%', maxWidth: 430, alignSelf: 'center' },
    scroll: { flex: 1 },
    desktop: {maxWidth: 760},
    page: { padding: 12, gap: 12, paddingBottom: 24 },
    hero: { gap: 4, padding: 12, borderRadius: 20, backgroundColor: FOCAL.electricGold, borderWidth: 2, borderColor: FOCAL.electricViolet },
    liveHero: {padding: 10},
    liveTitle: {...TYPE.title},
    heroLede: {...TYPE.body, ...figtree('700'), color: FOCAL.violetInk},
    sectionTabs: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
    sectionTab: {flexGrow: 1, flexBasis: '48%', minWidth: 120, minHeight: 52, padding: 10, gap: 2, borderRadius: 14, borderWidth: 1, borderColor: '#89799D', backgroundColor: '#FFFFFF'},
    wideTab: {flexBasis: '22%'},
    fullTab: {flexBasis: '100%'},
    selectedTab: {backgroundColor: '#3F245C', borderColor: '#3F245C'},
    tabLabel: {...TYPE.button, ...figtree('700'), color: '#3F245C'},
    tabHint: {...TYPE.caption, ...figtree(), color: '#554862'},
    selectedTabLabel: {color: '#FFFFFF'},
    tabDim: {opacity: 0.65},
    heroKicker: { ...TYPE.caption, ...figtree('800'), color: FOCAL.violetInk, letterSpacing: 0.6 },
    heroTitle: { ...TYPE.display, ...DISPLAY_TEXT, color: FOCAL.ink },
    heroCopy: { ...TYPE.body, ...figtree('600'), color: FOCAL.ink },
    stage: { flex: 1, backgroundColor: '#F3E8FF' },
    stageBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    body: { ...TYPE.body, ...figtree(), color: FOCAL.ink },
    section: { ...TYPE.section, ...figtree('700'), color: FOCAL.ink },
    alert: { ...TYPE.body, ...figtree(), color: FOCAL.ink },
    srOnly: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
