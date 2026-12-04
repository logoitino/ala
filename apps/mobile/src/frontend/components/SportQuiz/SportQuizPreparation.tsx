/** QUIZ-02 preparation reveals choices and notice before explicit Start, never a hidden question.
 * QUIZ-03: says the round has up to N questions, that leaving during an explanation ends the round, can preselect a
 * sport (Learn your athlete's sport) and doubles as the group round's preparation (no topic choice there).
 * QUIZ-UX-01 adds compact topic cards and grouped timing choices; all notices remain before explicit Start.
 * QUIZ-04: on servers with separate weekly rounds, it names the spot Start uses (your round or the group round), and the
 * group preparation says group play never uses up your own round.
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { TimedQuizSnapshot, TimedQuizTopic } from '@shared/timedSportQuiz';
import { telemetry } from '@/services/TelemetryManager';
import { FOCAL } from '@/theme/motion';
import { DISPLAY_TEXT, figtree, TYPE } from '@/theme/fonts';
import { QuizButton } from './QuizButton';
/** Accents carry no availability/rank meaning; reviewed server pool labels remain the source of choices. */
function topicMark(topic: TimedQuizTopic, label: string): string {
    if (topic === 'science') return '🔬';
    if (topic === 'geography') return '🌍';
    if (topic !== 'sport') return '✨';
    const sport = label.toLowerCase();
    if (sport.includes('basketball')) return '🏀';
    if (sport.includes('american football')) return '🏈';
    if (sport.includes('football') || sport.includes('soccer')) return '⚽';
    if (sport.includes('baseball') || sport.includes('softball')) return '⚾';
    if (sport.includes('volleyball')) return '🏐';
    if (sport.includes('tennis')) return '🎾';
    return '🏅';
}
/** One topic choice: readable selected words/check, full label, hidden decoration and no delayed action. */
function TopicChoice({label, title, mark, subtitle, selected, disabled, stacked, onPress}: {
    label: string; title: string; mark: string; subtitle: string; selected: boolean; disabled: boolean; stacked: boolean; onPress: () => void;
}) {
    return <Pressable {...(Platform.OS === 'web' ? {'aria-pressed': selected} : {})} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected, disabled}}
        disabled={disabled} onPress={onPress} style={({pressed}) => [styles.topic, stacked && styles.fullTopic, selected && styles.selectedTopic, (pressed || disabled) && styles.dim]}>
        <Text aria-hidden importantForAccessibility="no" allowFontScaling={false} style={styles.mark}>{mark}</Text>
        <View style={styles.topicCopy}><Text style={styles.topicTitle}>{selected ? `✓ ${title}` : title}</Text><Text style={styles.topicHint}>{subtitle}</Text></View>
    </Pressable>;
}
const key = (topic: TimedQuizTopic, sport: string | null) => JSON.stringify([topic, sport]);
/** @purpose Duration and notice are voluntary, accessible choices without requesting health information. */
export function SportQuizPreparation({ snapshot, busy, onStart, initialSport = null, quickStart = false, group = null, onCancel }: {
    snapshot: TimedQuizSnapshot;
    busy: boolean;
    onStart: (topic: TimedQuizTopic, sport: string | null, duration: 30 | 90) => void;
    /** Preselects this sport when the viewer has unseen questions in it (case-insensitive match). */
    initialSport?: string | null;
    /** Highlight Play lands here with All sports and 30 seconds already chosen. The notice stays unchecked. */
    quickStart?: boolean;
    /** Group round: the group's own theme decides the questions, so no topic choice is shown. */
    group?: { label: string; theme: string | null } | null;
    onCancel?: () => void;
}) {
    const {fontScale} = useWindowDimensions();
    const [duration, setDuration] = useState<30 | 90>(30);
    const [accepted, setAccepted] = useState(false);
    const pools = snapshot.pools.filter(p => p.allowed && p.unseen_count > 0);
    const preselected = initialSport ? pools.find(p => p.topic_category === 'sport' && p.sport.trim().toLowerCase() === initialSport.trim().toLowerCase()) : undefined;
    const topics = [...new Set(pools.map(p => p.topic_category))];
    const [selection, setSelection] = useState<string | null>(preselected ? key('sport', preselected.sport) : quickStart && topics.includes('sport') ? key('sport', null) : null);
    const selected = pools.find(p => key(p.topic_category, p.sport) === selection);
    const size = snapshot.round_size ?? 5;
    const allSports = topics.includes('sport') && selection === key('sport', null);
    const ready = group ? true : !!selection && (!!selected || allSports);
  // Funnel top: one view per preparation shown, one press per Start tap. Views precede presses precede
  // confirmed starts, so viewed-but-never-pressed is friction and pressed-but-never-confirmed is technical.
  // Depend on the kind string (stable), not the group object (rebuilt every render). The dev-only demo
  // never mounts this component, so scripted rounds stay out of the funnel.
  const funnelKind = group ? 'group' : 'personal';
  useEffect(() => { telemetry.trackTriviaStep('view_prep', { kind: funnelKind }); }, [funnelKind]);
  // QUIZ-04 servers keep a separate spot per kind, so name the one this Start uses.
  const separate = !!snapshot.week_spent_by_kind;
  const startSpot = !separate ? 'this UTC week’s opportunity' : group ? 'this UTC week’s group round' : 'your round for this UTC week';
  const lostSpot = !separate ? 'this week’s opportunity' : group ? 'this week’s group round' : 'your round this week';
    return <View style={styles.card}>
  <Text accessibilityRole="header" style={styles.title}>{group ? `${group.label} group round` : `Ready for a round of up to ${size} questions?`}</Text>
  {group ? <Text style={styles.body}>{`${separate ? 'This uses this week’s group round. Group play never uses up your own round.' : 'This uses your one round this week.'} Everyone in the group plays the same theme: ${group.theme ?? 'all sports'}. The group only sees that you played, never your answers.`}</Text> : null}
  {preselected ? <Text style={styles.body}>{`Learning ${preselected.sport} this week.`}</Text> : null}
  {!group ? <>
  <Text accessibilityRole="header" style={styles.section}>Pick your topic</Text>
  <Text style={styles.body}>Make your picks and take a new fact with you.</Text>
  <View style={styles.topics}>
  {topics.includes('sport') ? <TopicChoice label="All sports" title="All sports" mark="🏅" subtitle="A mix of sport facts" selected={allSports} disabled={busy} stacked={fontScale > 1.3} onPress={() => setSelection(key('sport', null))}/> : null}
  {pools.map(p => <TopicChoice key={key(p.topic_category, p.sport)} label={`Choose ${p.sport}`} title={p.sport}
    mark={topicMark(p.topic_category, p.sport)} subtitle={p.topic_category === 'sport' ? 'Sport facts' : 'Something to discover'}
    selected={selection === key(p.topic_category, p.sport)} disabled={busy} stacked={fontScale > 1.3} onPress={() => setSelection(key(p.topic_category, p.sport))}/>)}
  </View>
  {ready ? <Text style={styles.selection}>{`Your pick: ${allSports ? 'All sports' : selected?.sport}`}</Text> : null}
  {!pools.length ? <Text style={styles.body}>No unseen reviewed question is available for this week’s topic. No repeat or alternative topic will be forced.</Text> : null}
  </> : null}
  <Text accessibilityRole="header" style={styles.section}>Set your pace</Text>
  <View style={[styles.timing, fontScale > 1.3 && styles.stackedTiming]}>
  <QuizButton label="30 seconds" quiet fill selected={duration === 30} disabled={busy} onPress={() => setDuration(30)}/><QuizButton label="90 seconds · more time" quiet fill selected={duration === 90} disabled={busy} onPress={() => setDuration(90)}/>
  </View>
  <Text style={styles.body}>{`Selected duration: ${duration} seconds per question`}</Text>
  <View style={styles.notice}><Text accessibilityRole="header" style={styles.section}>Before you start</Text>
  <Text style={styles.body}>{`Optional testing activity. Start uses ${startSpot}: one round of up to ${size} questions, one at a time. A right answer adds 5 Aura to your card. Right or wrong, completing earns the same private Trivia Explorer badge. No money, voting or school points.`}</Text>
  <Text style={styles.body}>Leaving this page, hiding the app or reaching the deadline closes the round. Leaving during an explanation also ends the round. You can always leave. The server decides whether an answer arrived in time.</Text>
  <Text style={styles.body}>{`The clock starts when the server issues each question. Delivery uses part of your 30 or 90 seconds. A lost response may still use ${lostSpot}.`}</Text>
  <Text style={styles.body}>Choose more time whenever you want; no reason is required.</Text>
  </View>
  <Pressable accessibilityRole="checkbox" accessibilityLabel="I understand the trivia notice" accessibilityState={{ checked: accepted, disabled: busy }} disabled={busy} onPress={() => setAccepted(v => !v)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={styles.body}>{accepted ? '✓ ' : '□ '}I understand the trivia notice and choose to participate.</Text></Pressable>
  <QuizButton label={group ? 'Start group round' : 'Start trivia'} disabled={busy || !accepted || !ready} onPress={() => { if (busy || !accepted || !ready) return; telemetry.trackTriviaStep('press_start', { kind: funnelKind, topic: group ? null : (selected?.topic_category ?? 'sport') }); if (group)
        onStart('sport', null, duration);
    else if (allSports)
        onStart('sport', null, duration);
    else if (selected)
        onStart(selected.topic_category, selected.topic_category === 'sport' ? selected.sport : null, duration); }}/>
  {onCancel ? <QuizButton label="Not now" quiet disabled={busy} onPress={onCancel}/> : null}
 </View>;
}

const styles = StyleSheet.create({
    card: { gap: 10, padding: 12, borderRadius: 20, backgroundColor: FOCAL.mistGold, borderWidth: 1, borderColor: FOCAL.electricGold },
    title: { ...TYPE.title, ...DISPLAY_TEXT, color: FOCAL.ink },
    section: {...TYPE.button, ...figtree('800'), color: FOCAL.violetInk},
    topics: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
    topic: {flexGrow: 1, flexBasis: '48%', minWidth: 120, minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: '#89799D', backgroundColor: '#FFFFFF'},
    fullTopic: {flexBasis: '100%'},
    selectedTopic: {borderColor: '#3F245C', backgroundColor: '#F0E8FA', borderWidth: 2},
    mark: {fontSize: 20, lineHeight: 28},
    topicCopy: {flex: 1, minWidth: 0, gap: 2},
    topicTitle: {...TYPE.button, ...figtree('700'), color: FOCAL.ink},
    topicHint: {...TYPE.caption, ...figtree(), color: '#554862'},
    selection: {...TYPE.body, ...figtree('700'), color: FOCAL.violetInk},
    timing: {flexDirection: 'row', gap: 8},
    stackedTiming: {flexDirection: 'column'},
    notice: {gap: 8, padding: 10, borderRadius: 14, backgroundColor: '#FFFFFF'},
    dim: {opacity: 0.65},
    body: { ...TYPE.body, ...figtree(), color: FOCAL.ink },
});
