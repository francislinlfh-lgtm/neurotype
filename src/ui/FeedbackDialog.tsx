import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { COMMENT_MAX, IMPROVEMENTS, PURPOSES, type FeedbackMode, type FeedbackSource, type Improvement, type Purpose } from '../feedback/fields';
import { deviceType, IdempotencyKeys, sendFeedback, type SendOutcome } from '../feedback/submit';
import { APP_VERSION } from '../feedback/version';

interface Props {
  open: boolean;
  source: FeedbackSource;
  mode: FeedbackMode;
  /** Completed sessions so far, read when the form is sent. */
  sessionNumber: () => number;
  /** The backend confirmed the row. Fires even if the dialog was closed while sending. */
  onSubmitted: () => void;
  onClose: (reason: 'dismissed' | 'done') => void;
}

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'error'; error: Exclude<SendOutcome, { ok: true }>['error'] } | { kind: 'done' };

const ERROR_TEXT: Record<Exclude<SendOutcome, { ok: true }>['error'], string> = {
  network: 'Couldn’t reach the server. Check your connection and try again; your answers are kept.',
  timeout: 'The server took too long. Try again; your answers are kept, and a retry won’t send them twice.',
  unavailable: 'Feedback couldn’t be saved just now. Try again in a moment; your answers are kept.',
  rate_limited: 'Too many submissions from this connection. Wait a minute, then try again.',
  invalid: 'Something in the form wasn’t accepted. Check it and try again.',
};

/** Closes the thank-you on its own after this long. */
const THANKS_MS = 2600;

export function FeedbackDialog({ open, source, mode, sessionNumber, onSubmitted, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [purpose, setPurpose] = useState<Purpose | null>(null);
  const [improvements, setImprovements] = useState<Improvement[]>([]);
  const [comment, setComment] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const openedAt = useRef(0);
  const keys = useRef(new IdempotencyKeys());
  const sending = useRef(false);
  const live = useRef(false);
  /** Bumped on every open, so a reply to an earlier form can't land on a new one. */
  const generation = useRef(0);
  const ids = { title: useId(), rating: useId(), purpose: useId(), improve: useId(), comment: useId(), count: useId(), status: useId() };

  // Fresh form each time it opens; the native dialog handles focus trapping and Esc.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setRating(0);
      setHover(0);
      setPurpose(null);
      setImprovements([]);
      setComment('');
      setWebsite('');
      setStatus({ kind: 'idle' });
      keys.current = new IdempotencyKeys();
      sending.current = false;
      generation.current += 1;
      openedAt.current = performance.now();
      d.showModal();
      // Land on the form itself, not a control, so a stray Enter from the game does nothing.
      bodyRef.current?.focus();
    }
    if (!open && d.open) d.close();
    live.current = open;
  }, [open]);

  useEffect(() => {
    if (status.kind !== 'done' || !open) return;
    const t = window.setTimeout(() => onClose('done'), THANKS_MS);
    return () => window.clearTimeout(t);
  }, [status.kind, open, onClose]);

  const dirty = rating > 0 || comment.trim() !== '' || purpose !== null || improvements.length > 0;
  const close = () => onClose(status.kind === 'done' ? 'done' : 'dismissed');

  const send = async () => {
    if (sending.current || rating < 1) return; // rapid clicks and Enter repeats stop here
    sending.current = true;
    const gen = generation.current;
    setStatus({ kind: 'sending' });
    const answers = { rating, purpose, improvements: [...improvements].sort(), comment: comment.trim() };
    const outcome = await sendFeedback(
      {
        id: keys.current.keyFor(answers),
        ...answers,
        mode,
        session: sessionNumber(),
        device: deviceType(),
        source,
        version: APP_VERSION,
        elapsedMs: 0, // filled in by sendFeedback
        website,
      },
      openedAt.current,
    );
    if (outcome.ok) onSubmitted();
    if (gen !== generation.current) return; // the form was reopened meanwhile
    sending.current = false;
    if (!live.current) return; // closed while sending: nothing left to show
    setStatus(outcome.ok ? { kind: 'done' } : { kind: 'error', error: outcome.error });
  };

  const busy = status.kind === 'sending';
  const count = [...comment].length;

  return (
    <dialog
      ref={ref}
      onClose={() => {
        if (live.current) close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => {
        // A click on the backdrop closes the form only while nothing has been entered.
        if (e.target === ref.current && !dirty) close();
      }}
      className="m-auto max-h-[90vh] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-line/50 bg-raised p-0 text-text backdrop:bg-black/60"
      aria-labelledby={ids.title}
    >
      <div ref={bodyRef} tabIndex={-1} className="p-6 outline-none sm:p-7">
        <div className="flex items-baseline justify-between">
          <h2 id={ids.title} className="m-0 text-base font-normal">
            feedback
          </h2>
          <button type="button" onClick={close} className="text-sm text-sub hover:text-text">
            esc
          </button>
        </div>

        {status.kind === 'done' ? (
          <div className="py-10 text-center" role="status">
            <p className="m-0 text-accent">Thanks, that’s saved.</p>
            <p className="m-0 mt-2 text-sm text-sub">It goes straight to the person who builds Neurotype.</p>
          </div>
        ) : (
          <form
            className="mt-5"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            noValidate
          >
            <fieldset className="m-0 border-0 p-0" disabled={busy}>
              <Legend id={ids.rating}>
                How was your experience? <span className="text-dim">required</span>
              </Legend>
              <Stars value={rating} hover={hover} onHover={setHover} onChange={setRating} labelledBy={ids.rating} />
            </fieldset>

            <fieldset className="m-0 mt-6 border-0 p-0" disabled={busy}>
              <Legend id={ids.purpose}>What brought you to Neurotype?</Legend>
              <div role="radiogroup" aria-labelledby={ids.purpose} className="flex flex-wrap gap-2">
                {PURPOSES.map((p) => (
                  <Chip key={p.key} role="radio" checked={purpose === p.key} onClick={() => setPurpose(purpose === p.key ? null : p.key)}>
                    {p.label}
                  </Chip>
                ))}
              </div>
            </fieldset>

            <fieldset className="m-0 mt-6 border-0 p-0" disabled={busy}>
              <Legend id={ids.improve}>
                What could we improve? <span className="text-dim">pick any</span>
              </Legend>
              <div role="group" aria-labelledby={ids.improve} className="flex flex-wrap gap-2">
                {IMPROVEMENTS.map((m) => {
                  const on = improvements.includes(m.key);
                  return (
                    <Chip key={m.key} role="checkbox" checked={on} onClick={() => setImprovements(on ? improvements.filter((k) => k !== m.key) : [...improvements, m.key])}>
                      {m.label}
                    </Chip>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-6">
              <label htmlFor={ids.comment} className="mb-2 block text-sm">
                Anything else you’d like us to know?
              </label>
              <textarea
                id={ids.comment}
                value={comment}
                maxLength={COMMENT_MAX}
                onChange={(e) => setComment(e.target.value.slice(0, COMMENT_MAX))}
                disabled={busy}
                rows={4}
                aria-describedby={ids.count}
                className="block w-full resize-y rounded border border-line/60 bg-bg px-3 py-2 text-sm leading-relaxed text-text outline-none placeholder:text-dim focus:border-sub disabled:opacity-60"
                placeholder="Optional"
              />
              <div id={ids.count} className={`mt-1 text-right text-xs tabular-nums ${count >= COMMENT_MAX ? 'text-error' : 'text-dim'}`}>
                {count} / {COMMENT_MAX}
              </div>
            </div>

            {/* Honeypot: hidden from people and screen readers; bots that fill it are dropped. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label>
                Website
                <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </label>
            </div>

            <p id={ids.status} className="m-0 mt-4 min-h-5 text-sm leading-snug" role={status.kind === 'error' ? 'alert' : 'status'}>
              {status.kind === 'error' && <span className="text-error">{ERROR_TEXT[status.error]}</span>}
              {status.kind === 'sending' && <span className="text-sub">Sending…</span>}
            </p>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <p className="m-0 text-xs leading-snug text-dim">Anonymous: no name, email or IP is stored.</p>
              <div className="flex shrink-0 items-center justify-end gap-2">
                <button type="button" onClick={close} className="rounded px-3 py-2 text-sm text-sub transition-colors hover:text-text">
                  {source === 'automatic' ? 'not now' : 'cancel'}
                </button>
                <button
                  type="submit"
                  disabled={rating < 1 || busy}
                  aria-describedby={ids.status}
                  className="rounded bg-accent/15 px-4 py-2 text-sm text-accent transition-colors hover:bg-accent/25 disabled:cursor-not-allowed disabled:bg-bg disabled:text-dim"
                >
                  {busy ? 'sending' : status.kind === 'error' ? 'try again' : 'send'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}

function Legend({ id, children }: { id: string; children: ReactNode }) {
  return (
    <legend id={id} className="mb-2.5 p-0 text-sm">
      {children}
    </legend>
  );
}

function Chip({ role, checked, onClick, children }: { role: 'radio' | 'checkbox'; checked: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={checked}
      onClick={onClick}
      className={`rounded border px-3 py-1.5 text-sm transition-colors ${checked ? 'border-accent/60 bg-accent/10 text-accent' : 'border-line/60 text-sub hover:border-line hover:text-text'}`}
    >
      {children}
    </button>
  );
}

const STAR = 'M12 2.8l2.75 5.57 6.15.9-4.45 4.33 1.05 6.12L12 16.83l-5.5 2.89 1.05-6.12L3.1 9.27l6.15-.9z';

/** Five stars as a radio group: click, or arrow keys once focused. */
function Stars({ value, hover, onHover, onChange, labelledBy }: { value: number; hover: number; onHover: (n: number) => void; onChange: (n: number) => void; labelledBy: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const shown = hover || value;
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, n: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.min(5, Math.max(1, (value || n) + step));
    onChange(next);
    refs.current[next - 1]?.focus();
  };
  return (
    <div className="flex items-center gap-3">
      <div role="radiogroup" aria-labelledby={labelledBy} className="flex gap-1" onMouseLeave={() => onHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            ref={(el) => {
              refs.current[n - 1] = el;
            }}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} of 5`}
            tabIndex={value === n || (value === 0 && n === 1) ? 0 : -1}
            onClick={() => onChange(n)}
            onMouseEnter={() => onHover(n)}
            onKeyDown={(e) => onKey(e, n)}
            className="rounded p-1 text-line transition-colors disabled:opacity-60"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden className="block">
              <path
                d={STAR}
                strokeWidth="1.4"
                strokeLinejoin="round"
                className={n <= shown ? (hover && n > value ? 'fill-accent/40 stroke-accent/70' : 'fill-accent stroke-accent') : 'fill-transparent stroke-sub'}
              />
            </svg>
          </button>
        ))}
      </div>
      <span className="text-sm text-sub tabular-nums" aria-hidden>
        {value ? `${value} / 5` : ''}
      </span>
    </div>
  );
}
