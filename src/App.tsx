import { useCallback, useEffect, useRef, useState } from 'react';
import type { DeckId } from './anatomy/structures';
import { dailyTitle, dayKey, isDaily, shareText, shareUrl } from './game/daily';
import { activeMs, type State } from './game/machine';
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
import { ConfigBar, Footer, Header, LearnBar } from './ui/Chrome';
import { Learn } from './ui/Learn';
import type { LearnDeck } from './game/learn';
import { applyTheme } from './ui/theme';
import { Results } from './ui/Results';
import { RushResults, type DailyInfo } from './ui/rush/RushResults';
import { SettingsDialog } from './ui/SettingsDialog';
import { Stage } from './ui/Stage';
import { feedbackMode, useFeedbackPrompt } from './feedback/useFeedbackPrompt';
import { FeedbackDialog } from './ui/FeedbackDialog';
import { trackFinish, trackStart } from './analytics/track';

interface Finished {
  config: Config;
  summary: Summary;
  outcome: SessionOutcome;
  previous: string[];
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
  const [focused, setFocused] = useState(false);
  // The learn tab: browse a deck's regions with no clock. The game underneath is paused.
  const [learning, setLearning] = useState(false);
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
      const summary = summarize(s.config, s.records, s.endedAt ?? 0, { maxCombo: s.maxCombo });
      const previous = s.config.review ? [] : p.recent.filter((r) => bestKey(r.config) === bestKey(s.config)).map((r) => r.label);
      const at = Date.now();
      const outcome = recordSession(p, s.config, summary, s.records, at);
      let next = outcome.progress;
      if (isDaily(s.config) && s.day && summary.mode === 'rush') {
        const { previousBest, isNewBest, previousComboBest, isNewComboBest } = outcome;
        next = withDaily(next, { day: s.day, deck: s.config.deck, at, complete: true, summary, comparison: { previousBest, isNewBest, previousComboBest, isNewComboBest } });
      }
      commit(next);
      setFinished({ config: s.config, summary, outcome, previous, day: s.day });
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

  const changeConfig = useCallback(
    (next: Config) => {
      setLearning(false);
      commit({ ...progressRef.current, config: next });
      doRestart(next);
    },
    [commit, doRestart],
  );

  const openLearn = useCallback(() => {
    dispatch({ type: 'pause', now: performance.now() });
    if (!learning) setLearnDeck(progressRef.current.config.deck);
    setLearning(true);
  }, [dispatch, learning]);

  // "ready?" on the learn tab: play the deck just studied.
  const quizFromLearn = useCallback(
    (mode: 'practice' | 'recall') => {
      if (learnDeck === 'all') return;
      changeConfig({ ...progressRef.current.config, mode, deck: learnDeck, daily: false });
    },
    [learnDeck, changeConfig],
  );

  const openSettings = useCallback(() => {
    dispatch({ type: 'pause', now: performance.now() });
    setSettingsOpen(true);
  }, [dispatch]);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    focusInput();
  }, [focusInput]);

  // Feedback can be opened any time: from the footer or settings. A game in progress pauses.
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
    const summary = summarize(s.config, s.records, activeMs(s, performance.now()), { maxCombo: s.maxCombo });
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
      if (settingsOpen || finished || feedbackOpen || learning) return;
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
  }, [settingsOpen, finished, feedbackOpen, learning, state.status, dispatch]);

  // While typing, chrome fades out of the way (hover or focus brings it back); paused shows it.
  const quiet = !finished && !learning && state.status === 'running';

  // Today's daily on this deck was already played (or started) here: show that run, not a new one.
  const played: DailyEntry | null = !finished && daily && state.status === 'ready' ? (progress.daily[dailyKey(state.day!, state.config.deck)] ?? null) : null;

  let body;
  if (learning) {
    body = <Learn deck={learnDeck} stats={progress.stats} active={!settingsOpen && !feedbackOpen} onQuiz={quizFromLearn} />;
  } else if (finished) {
    const s = finished.summary;
    body =
      s.mode === 'rush' ? (
        <RushResults
          deck={finished.config.deck}
          summary={s}
          outcome={finished.outcome}
          previous={finished.previous}
          onRestart={() => doRestart()}
          onReview={(ids) => startReview(finished.config, ids)}
          daily={finished.day ? dailyInfo(finished.day, finished.config.deck, s, true) : undefined}
        />
      ) : (
        <Results
          config={finished.config}
          summary={s}
          outcome={finished.outcome}
          previous={finished.previous}
          onRestart={() => doRestart()}
          onReview={(ids) => startReview(finished.config, ids)}
        />
      );
  } else if (played) {
    const key = bestKey(state.config);
    body = (
      <RushResults
        key={dailyKey(played.day, played.deck)}
        deck={played.deck}
        summary={played.summary}
        outcome={played.comparison}
        previous={progress.recent.filter((r) => bestKey(r.config) === key && r.at !== played.at).map((r) => r.label)}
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
        keyboard={progress.settings.keyboard}
        regionFunctions={progress.settings.regionFunctions}
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[72rem] flex-col px-4 py-5 sm:px-8 sm:py-7 short:py-3">
      <Header config={config} onConfig={changeConfig} onSettings={openSettings} quiet={quiet} learning={learning} onLearn={openLearn} />
      <div className="mt-6 short:mt-2">
        {learning ? <LearnBar deck={learnDeck} onDeck={setLearnDeck} /> : <ConfigBar config={config} onConfig={changeConfig} quiet={quiet} />}
      </div>

      <main className="flex flex-1 flex-col items-center justify-center py-8 short:py-2">{body}</main>

      <Footer onSources={openSettings} onFeedback={openFeedback} quiet={quiet} mode={finished ? finished.config.mode : state.config.mode} learning={learning} />
      <SettingsDialog open={settingsOpen} settings={progress.settings} onChange={changeSettings} onReset={resetProgress} onFeedback={openFeedback} onClose={closeSettings} />
      <FeedbackDialog
        open={feedback.dialog !== null}
        source={feedback.dialog?.source ?? 'manual'}
        mode={feedback.dialog?.mode ?? 'practice'}
        sessionNumber={feedback.sessionNumber}
        onSubmitted={feedback.submitted}
        onClose={closeFeedback}
      />
    </div>
  );
}
