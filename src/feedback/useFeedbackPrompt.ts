import { useCallback, useEffect, useRef, useState } from 'react';
import type { Config } from '../game/types';
import type { FeedbackMode, FeedbackSource } from './fields';
import { browserStorage, claimPrompt, recordDismissed, recordFinishedSession, recordSubmitted, sessionCount } from './prompt';

/** How long the results stay on screen before the form opens over them. */
export const PROMPT_DELAY_MS = 1200;

export interface FeedbackDialogState {
  source: FeedbackSource;
  mode: FeedbackMode;
}

/** The mode a session is reported under: reviews and dailies are told apart from free runs. */
export function feedbackMode(config: Config): FeedbackMode {
  if (config.review) return 'review';
  if (config.mode === 'rush' && config.daily) return 'daily';
  return config.mode;
}

/**
 * The feedback form's state and its automatic prompt. The app reports each finished session
 * and whether a results screen is showing; the rules themselves live in prompt.ts.
 */
export function useFeedbackPrompt(resultsShowing: boolean) {
  const [storage] = useState(browserStorage);
  const [pending, setPending] = useState<FeedbackMode | null>(null);
  const [dialog, setDialog] = useState<FeedbackDialogState | null>(null);

  /** Call once per finished session; repeats with the same `token` are ignored. */
  const sessionFinished = useCallback(
    (token: object, answered: boolean, mode: FeedbackMode) => {
      const { counted, prompt } = recordFinishedSession(storage, token, answered, Date.now());
      if (counted) setPending(prompt ? mode : null);
    },
    [storage],
  );

  // Open over the results after a short pause; drop the idea if the player moves on first.
  useEffect(() => {
    if (pending === null) return;
    if (!resultsShowing) {
      setPending(null);
      return;
    }
    if (dialog) return;
    const t = window.setTimeout(() => {
      setPending(null);
      if (claimPrompt(storage, Date.now())) setDialog({ source: 'automatic', mode: pending });
    }, PROMPT_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [pending, resultsShowing, dialog, storage]);

  const openManual = useCallback((mode: FeedbackMode) => {
    setPending(null);
    setDialog({ source: 'manual', mode });
  }, []);

  const dialogRef = useRef(dialog);
  dialogRef.current = dialog;

  const close = useCallback(
    (reason: 'dismissed' | 'done') => {
      // Only closing the automatic prompt without sending counts as a dismissal.
      if (dialogRef.current?.source === 'automatic' && reason === 'dismissed') recordDismissed(storage, Date.now());
      setDialog(null);
    },
    [storage],
  );

  const submitted = useCallback(() => recordSubmitted(storage, Date.now()), [storage]);
  const sessionNumber = useCallback(() => sessionCount(storage), [storage]);

  return { dialog, sessionFinished, openManual, close, submitted, sessionNumber };
}
