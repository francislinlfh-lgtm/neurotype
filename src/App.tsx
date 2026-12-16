import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DeckId } from './anatomy/structures';
import { dailyTitle, dayKey, isDaily, shareText, shareUrl } from './game/daily';
import { clockMs, type State } from './game/machine';
import { summarize, type RushSummary, type Summary } from './game/scoring';
import type { Config } from './game/types';
import { useGame } from './game/useGame';
import {
  bestKey,
  clearProgress,
  dailyKey,
  emptyProgress,
  loadProgress,
  recordSession,
  saveProgress,
  withDaily,
  type DailyEntry,
  type Progress,
  type SessionOutcome,
  type Settings,
} from './storage/progress';
import { ConfigBar, Footer, Header, LearnBar, type Panel } from './ui/Chrome';
import { Damage } from './ui/Damage';
import { foldLesions, type DamageResult } from './game/damage';
import { Learn } from './ui/Learn';
import type { LearnDeck } from './game/learn';
import { applyTheme } from './ui/theme';
import { dueReviewIds, localDay } from './game/schedule';
import { currentStreak } from './game/streak';
import { rushAdvice } from './game/readiness';
import { deckOf } from './anatomy/structures';
import { Results } from './ui/Results';
import { RushResults, type DailyInfo } from './ui/rush/RushResults';
import { SettingsDialog } from './ui/SettingsDialog';
import { Stage } from './ui/Stage';
import { feedbackMode, useFeedbackPrompt } from './feedback/useFeedbackPrompt';
import { FeedbackDialog } from './ui/FeedbackDialog';
import { progressSnapshot } from './feedback/snapshot';
import { trackFinish, trackStart } from './analytics/track';

interface Finished {
  config: Config;
  summary: Summary;
  outcome: SessionOutcome;
  /** Daily challenge: the day it was dealt for. */
  day: string | null;
}

function dailyInfo(day: string, deck: DeckId, summary: RushSummary, complete: boolean): DailyInfo {
  return {
    title: dailyTitle(day, deck, complete),
    share: shareText({ day, deck, summary, complete, url: shareUrl(window.location) }),
  };
}

export function App() {
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const config = progress.config;

  const [finished, setFinished] = useState<Finished | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Settings was opened from "about": its about section starts open. */
  const [aboutOpen, setAboutOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  // Learn (browse a deck, no clock) and damage (symptom → region) have their own screens; the
  // game underneath is paused. A link ending in ?damage opens damage mode straight away.
  const [panel, setPanel] = useState<Panel | null>(() => (new URLSearchParams(window.location.search).has('damage') ? 'damage' : null));
  const learning = panel === 'learn';
  const [learnDeck, setLearnDeck] = useState<LearnDeck>(config.deck);
  const inputRef = useRef<HTMLInputElement>(null);
  const feedback = useFeedbackPrompt(finished !== null);
  const { sessionFinished } = feedback;

  const commit = useCallback((p: Progress) => {
    progressRef.current = p;
    setProgress(p);
    saveProgress(p);
  }, []);

  const onFinish = useCallback(
    (s: State) => {
      const p = progressRef.current;
      // Session time on the game clock (Rush doesn't count time spent reading corrections).
      const summary = summarize(s.config, s.records, clockMs(s, performance.now()), { maxCombo: s.maxCombo });
      const at = Date.now();
      const outcome = recordSession(p, s.config, summary, s.records, at);
      let next = outcome.progress;
      if (isDaily(s.config) && s.day && summary.mode === 'rush') {
        const { previousBest, isNewBest, previousComboBest, isNewComboBest } = outcome;
        next = withDaily(next, { day: s.day, deck: s.config.deck, at, complete: true, summary, comparison: { previousBest, isNewBest, previousComboBest, isNewComboBest } });
      }
      commit(next);
      setFinished({ config: s.config, summary, outcome, day: s.day });
      // Counted once per finished state; the feedback form may open over these results.
      const answered = s.records.filter((r) => r.outcome !== 'unfinished').length;
      sessionFinished(s, answered > 0, feedbackMode(s.config));
      // After the feedback counter, which tells it how many sessions came before this one.
      trackFinish(s, s.config, answered);
    },
    [commit, sessionFinished],
  );

  const { state, dispatch, restart, clock } = useGame(config, progress, onFinish);
  const stateRef = useRef(state);
  stateRef.current = state;

  const focusInput = useCallback(() => {
    // Wait for the input to be (re)rendered before focusing.
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const doRestart = useCallback(
    (next: Config = progressRef.current.config) => {
      setFinished(null);
      restart(next);
      focusInput();
    },
    [restart, focusInput],
  );

  // Replay just the regions missed in the session on screen. Rush misses are reviewed in Recall,
  // without a clock; Practice reviews its fumbled terms in Practice. The player's own settings
  // are untouched, so restart goes back to them.
  const startReview = useCallback(
    (from: Config, ids: string[]) => {
      if (!ids.length) return;
      doRestart({ mode: from.mode === 'practice' ? 'practice' : 'recall', deck: from.deck, length: 'count10', daily: false, review: ids });
    },
    [doRestart],
  );

  // Spaced review: the regions due today across every deck, as one short untimed recall round.
  const today = localDay(Date.now());
  const dueIds = useMemo(() => dueReviewIds(progress.schedule, today, progress.confusions), [progress.schedule, progress.confusions, today]);
  const startDue = useCallback(() => {
    if (!dueIds.length) return;
    const deck = deckOf(dueIds[0]!) ?? progressRef.current.config.deck;
    setPanel(null);
    doRestart({ mode: 'recall', deck, length: 'count10', daily: false, review: dueIds, due: true });
  }, [dueIds, doRestart]);

  const changeConfig = useCallback(
    (next: Config) => {
      setPanel(null);
      commit({ ...progressRef.current, config: next });
      doRestart(next);
    },
    [commit, doRestart],
  );

  const openPanel = useCallback(
    (p: Panel) => {
      dispatch({ type: 'pause', now: performance.now() });
      if (p === 'learn' && panel !== 'learn') setLearnDeck(progressRef.current.config.deck);
      setPanel(p);
    },
    [dispatch, panel],
  );

  const damageStart = useCallback(() => trackStart(performance.now(), 'damage'), []);
  const damageResult = useCallback((r: DamageResult) => commit({ ...progressRef.current, lesions: foldLesions(progressRef.current.lesions, [r], Date.now()) }), [commit]);
  const damageFinish = useCallback(
    (token: object, answered: number) => {
      // Counts as a finished session; the feedback form only opens over a game's own results.
      sessionFinished(token, answered > 0, 'recall');
      trackFinish(token, 'damage', answered);
    },
    [sessionFinished],
  );

  // "ready?" on the learn tab: play the deck just studied.
  const quizFromLearn = useCallback(
    (mode: 'practice' | 'recall') => {
      if (learnDeck === 'all') return;
      changeConfig({ ...progressRef.current.config, mode, deck: learnDeck, daily: false });
    },
    [learnDeck, changeConfig],
  );

  const openDialog = useCallback(
    (about: boolean) => {
      dispatch({ type: 'pause', now: performance.now() });
      setAboutOpen(about);
      setSettingsOpen(true);
    },
    [dispatch],
  );
  const openSettings = useCallback(() => openDialog(false), [openDialog]);
  const openAbout = useCallback(() => openDialog(true), [openDialog]);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    focusInput();
  }, [focusInput]);

  // Feedback can be opened any time from the footer. A game in progress pauses.
  const { openManual, close: closeFeedbackDialog } = feedback;
  const finishedRef = useRef(finished);
  finishedRef.current = finished;
  const openFeedback = useCallback(() => {
    dispatch({ type: 'pause', now: performance.now() });
    setSettingsOpen(false);
    openManual(feedbackMode(finishedRef.current?.config ?? stateRef.current.config));
  }, [dispatch, openManual]);

  const closeFeedback = useCallback(
    (reason: 'dismissed' | 'done') => {
      closeFeedbackDialog(reason);
      if (!finishedRef.current) focusInput();
    },
    [closeFeedbackDialog, focusInput],
  );

  const changeSettings = useCallback((s: Settings) => commit({ ...progressRef.current, settings: s }), [commit]);

  const { theme, customBase, customAccent } = progress.settings;
  useEffect(() => applyTheme({ theme, customBase, customAccent }), [theme, customBase, customAccent]);

  // Import replaces this browser's progress with an exported file (already checked by parseProgress).
  const importProgress = useCallback(
    (p: Progress) => {
      commit(p);
      setFinished(null);
      restart(p.config);
    },
    [commit, restart],
  );

  const resetProgress = useCallback(() => {
    clearProgress();
    const fresh = { ...emptyProgress(), config: progressRef.current.config, settings: progressRef.current.settings };
    commit(fresh);
    setFinished(null);
    restart(fresh.config);
  }, [commit, restart]);

  useEffect(() => {
    focusInput();
  }, [focusInput]);

  // A daily attempt counts from the first keystroke. It is saved as it goes, so reloading or
  // switching decks mid-run ends the attempt instead of buying a second look at the regions.
  const daily = isDaily(state.config) && state.day !== null;
  useEffect(() => {
    const s = stateRef.current;
    if (!daily || !s.day || (s.status !== 'running' && s.status !== 'paused')) return;
    const summary = summarize(s.config, s.records, clockMs(s, performance.now()), { maxCombo: s.maxCombo });
    if (summary.mode !== 'rush') return;
    commit(withDaily(progressRef.current, { day: s.day, deck: s.config.deck, at: Date.now(), complete: false, summary, comparison: null }));
  }, [daily, state.status, state.records, commit]);

  // Anonymous play count: one event when a run starts (its first keystroke). startedAt
  // identifies the run, so pausing and resuming doesn't count it again.
  useEffect(() => {
    const s = stateRef.current;
    if (state.status === 'running' && state.startedAt !== null) trackStart(state.startedAt, s.config);
  }, [state.status, state.startedAt]);

  // A new daily is dealt at local midnight, even if the page was left open.
  useEffect(() => {
    if (!daily || state.status === 'running' || state.status === 'paused') return;
    const id = window.setInterval(() => {
      if (dayKey() !== stateRef.current.day) doRestart();
    }, 10_000);
    return () => window.clearInterval(id);
  }, [daily, state.status, doRestart]);

  // Global keys: Esc pauses/resumes; any printable key brings focus back to the input.
  // Never while a dialog is open: typing in the feedback form must stay in the form.
  const feedbackOpen = feedback.dialog !== null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen || finished || feedbackOpen || panel) return;
      if (e.key === 'Escape') {
        if (state.status === 'running') dispatch({ type: 'pause', now: performance.now() });
        else if (state.status === 'paused') {
          dispatch({ type: 'resume', now: performance.now() });
          inputRef.current?.focus();
        }
        e.preventDefault();
        return;
      }
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
      const input = inputRef.current;
      const active = document.activeElement;
      if (!input || active === input || state.status === 'paused') return;
      // Space activates a focused button; leave that alone.
      if (e.key === ' ' && active instanceof HTMLElement && active.closest('button, a, [role="button"]')) return;
      input.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, finished, feedbackOpen, panel, state.status, dispatch]);

  // While typing, chrome fades out of the way (hover or focus brings it back); paused shows it.
  const quiet = !finished && !panel && state.status === 'running';

  // Today's daily on this deck was already played (or started) here: show that run, not a new one.
  const played: DailyEntry | null = !finished && daily && state.status === 'ready' ? (progress.daily[dailyKey(state.day!, state.config.deck)] ?? null) : null;

  let body;
  if (learning) {
    body = <Learn deck={learnDeck} schedule={progress.schedule} confusions={progress.confusions} active={!settingsOpen && !feedbackOpen} onQuiz={quizFromLearn} />;
  } else if (panel === 'damage') {
    body = <Damage stats={progress.lesions} active={!settingsOpen && !feedbackOpen} onStart={damageStart} onResult={damageResult} onFinish={damageFinish} />;
  } else if (finished) {
    const s = finished.summary;
    body =
      s.mode === 'rush' ? (
        <RushResults
          summary={s}
          outcome={finished.outcome}
          onRestart={() => doRestart()}
          onReview={(ids) => startReview(finished.config, ids)}
          daily={finished.day ? dailyInfo(finished.day, finished.config.deck, s, true) : undefined}
        />
      ) : (
        <Results
          config={finished.config}
          summary={s}
          outcome={finished.outcome}
          onRestart={() => doRestart()}
          onReview={(ids) => startReview(finished.config, ids)}
        />
      );
  } else if (played) {
    body = (
      <RushResults
        key={dailyKey(played.day, played.deck)}
        summary={played.summary}
        outcome={played.comparison}
        onRestart={() => doRestart()}
        onReview={(ids) => startReview(state.config, ids)}
        daily={dailyInfo(played.day, played.deck, played.summary, played.complete)}
      />
    );
  } else {
    body = (
      <Stage
        state={state}
        dispatch={dispatch}
        clock={clock}
        inputRef={inputRef}
        focused={focused}
        onFocusChange={setFocused}
        onRestart={() => doRestart()}
        best={progress.bests[bestKey(config)]?.label ?? null}
        newcomer={progress.recent.length === 0}
        rushAdvice={config.mode === 'rush' ? rushAdvice(progress.stats, config.deck) : null}
        keyboard={progress.settings.keyboard}
        regionFunctions={progress.settings.regionFunctions}
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[72rem] flex-col px-4 py-5 sm:px-8 sm:py-7 short:py-3">
      <Header config={config} onConfig={changeConfig} onSettings={openSettings} quiet={quiet} panel={panel} onPanel={openPanel} />
      {/* Damage mode has no deck or length to choose. */}
      <div className="mt-6 short:mt-2">
        {learning ? <LearnBar deck={learnDeck} onDeck={setLearnDeck} /> : panel === 'damage' ? null : <ConfigBar config={finished?.config.due || state.config.due ? { ...config, due: true } : config} onConfig={changeConfig} quiet={quiet} due={dueIds.length} onDue={startDue} streak={currentStreak(progress.streak, today)} />}
      </div>

      <main className="flex flex-1 flex-col items-center justify-center py-8 short:py-2">{body}</main>

      <Footer onAbout={openAbout} onFeedback={openFeedback} quiet={quiet} keys={!panel && !finished && !played} />
      <SettingsDialog open={settingsOpen} about={aboutOpen} settings={progress.settings} progress={progress} onChange={changeSettings} onReset={resetProgress} onImport={importProgress} onClose={closeSettings} />
      <FeedbackDialog
        open={feedback.dialog !== null}
        source={feedback.dialog?.source ?? 'manual'}
        mode={feedback.dialog?.mode ?? 'practice'}
        sessionNumber={feedback.sessionNumber}
        snapshot={() => progressSnapshot(progressRef.current, Date.now())}
        onSubmitted={feedback.submitted}
        onClose={closeFeedback}
      />
    </div>
  );
}
