import { useCallback, useEffect, useRef, useState } from 'react';
import type { State } from './game/machine';
import { summarize, type Summary } from './game/scoring';
import type { Config } from './game/types';
import { useGame } from './game/useGame';
import { bestKey, clearProgress, emptyProgress, loadProgress, recordSession, saveProgress, type Progress, type SessionOutcome, type Settings } from './storage/progress';
import { ConfigBar, Footer, Header } from './ui/Chrome';
import { Results } from './ui/Results';
import { RushResults } from './ui/rush/RushResults';
import { SettingsDialog } from './ui/SettingsDialog';
import { Stage } from './ui/Stage';

interface Finished {
  config: Config;
  summary: Summary;
  outcome: SessionOutcome;
  previous: string[];
}

export function App() {
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const config = progress.config;

  const [finished, setFinished] = useState<Finished | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = useCallback((p: Progress) => {
    progressRef.current = p;
    setProgress(p);
    saveProgress(p);
  }, []);

  const onFinish = useCallback(
    (s: State) => {
      const p = progressRef.current;
      const summary = summarize(s.config, s.records, s.endedAt ?? 0, { maxCombo: s.maxCombo });
      const previous = p.recent.filter((r) => bestKey(r.config) === bestKey(s.config)).map((r) => r.label);
      const outcome = recordSession(p, s.config, summary, s.records, Date.now());
      commit(outcome.progress);
      setFinished({ config: s.config, summary, outcome, previous });
    },
    [commit],
  );

  const { state, dispatch, restart, clock } = useGame(config, progress, onFinish);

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

  const changeConfig = useCallback(
    (next: Config) => {
      commit({ ...progressRef.current, config: next });
      doRestart(next);
    },
    [commit, doRestart],
  );

  const openSettings = useCallback(() => {
    dispatch({ type: 'pause', now: performance.now() });
    setSettingsOpen(true);
  }, [dispatch]);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    focusInput();
  }, [focusInput]);

  const changeSettings = useCallback((s: Settings) => commit({ ...progressRef.current, settings: s }), [commit]);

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

  // Global keys: Esc pauses/resumes; any printable key brings focus back to the input.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen || finished) return;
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
  }, [settingsOpen, finished, state.status, dispatch]);

  // While typing, chrome fades out of the way (hover or focus brings it back); paused shows it.
  const quiet = !finished && state.status === 'running';

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[72rem] flex-col px-4 py-5 sm:px-8 sm:py-7">
      <Header config={config} onConfig={changeConfig} onSettings={openSettings} quiet={quiet} />
      <div className="mt-6">
        <ConfigBar config={config} onConfig={changeConfig} quiet={quiet} />
      </div>

      <main className="flex flex-1 flex-col items-center justify-center py-8">
        {finished ? (
          finished.summary.mode === 'rush' ? (
            <RushResults deck={finished.config.deck} summary={finished.summary} outcome={finished.outcome} previous={finished.previous} onRestart={() => doRestart()} />
          ) : (
            <Results config={finished.config} summary={finished.summary} outcome={finished.outcome} previous={finished.previous} onRestart={() => doRestart()} />
          )
        ) : (
          <Stage
            state={state}
            dispatch={dispatch}
            clock={clock}
            inputRef={inputRef}
            focused={focused}
            onFocusChange={setFocused}
            onRestart={() => doRestart()}
            best={progress.bests[bestKey(config)]?.label ?? null}
          />
        )}
      </main>

      <Footer onSources={openSettings} quiet={quiet} />
      <SettingsDialog open={settingsOpen} settings={progress.settings} onChange={changeSettings} onReset={resetProgress} onClose={closeSettings} />
    </div>
  );
}
