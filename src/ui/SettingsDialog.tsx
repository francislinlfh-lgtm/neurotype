import { useEffect, useRef, useState, type ReactNode } from 'react';
import { exportProgress, parseProgress, type Progress, type Settings } from '../storage/progress';
import { dayKey } from '../game/daily';
import { contrast, PRESETS, resolveTheme, THEME_ORDER, type ThemeBase } from './theme';

interface Props {
  open: boolean;
  settings: Settings;
  /** The whole record, for export. */
  progress: Progress;
  onChange: (s: Settings) => void;
  onReset: () => void;
  onImport: (p: Progress) => void;
  onFeedback: () => void;
  onClose: () => void;
}

export function SettingsDialog({ open, settings, progress, onChange, onReset, onImport, onFeedback, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  // An import read from a file, waiting for the player to confirm that it replaces this browser's progress.
  const [pending, setPending] = useState<Progress | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportProgress(progress)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `neurotype-progress-${dayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const readFile = async (file: File | undefined) => {
    setImportError(null);
    setPending(null);
    if (!file) return;
    const p = file.size < 2_000_000 ? parseProgress(await file.text()) : null;
    if (p) setPending(p);
    else setImportError('That file isn’t a neurotype progress export.');
  };

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (!open) {
      setConfirming(false);
      setPending(null);
      setImportError(null);
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose(); // click on the backdrop
      }}
      className="m-auto max-h-[85vh] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-line/50 bg-raised p-0 text-text backdrop:bg-black/60"
      aria-labelledby="settings-title"
    >
      <div className="p-6 sm:p-7">
        <div className="flex items-baseline justify-between">
          <h2 id="settings-title" className="m-0 text-base font-normal">
            settings
          </h2>
          <button type="button" onClick={onClose} className="text-sm text-sub hover:text-text">
            esc
          </button>
        </div>

        <ThemePicker settings={settings} onChange={onChange} />

        <Row
          title="adaptive order"
          body="Regions you miss in recall and rush come up more often. The daily challenge is the same for everyone, so it never adapts. Applies from the next session."
        >
          <Toggle on={settings.adaptive} onToggle={() => onChange({ ...settings, adaptive: !settings.adaptive })} />
        </Row>

        <Row
          title="keyboard"
          body="An on-screen keyboard colored by finger. In practice it lights the next key to press. It stays out of the way on touch screens and short windows."
        >
          <Toggle on={settings.keyboard} onToggle={() => onChange({ ...settings, keyboard: !settings.keyboard })} />
        </Row>

        <Row
          title="region notes"
          body="How to find each region and what it does. Practice shows them as you type. Recall and rush show them once the answer is out (and where a wrong name really is), so they never give the name away."
        >
          <Toggle on={settings.regionFunctions} onToggle={() => onChange({ ...settings, regionFunctions: !settings.regionFunctions })} />
        </Row>

        <Row
          title="exam date"
          body="Optional. Spaced reviews come back sooner as the date gets close, so every region is fresh on the day: no gap is longer than about a seventh of the days left."
        >
          <div className="flex flex-col items-end gap-1.5">
            <input
              type="date"
              value={settings.examDate ?? ''}
              min={dayKey()}
              onChange={(e) => onChange({ ...settings, examDate: e.target.value || null })}
              aria-label="exam date"
              className="rounded border border-line bg-bg px-2 py-1 text-sm text-text"
            />
            {settings.examDate && (
              <button type="button" onClick={() => onChange({ ...settings, examDate: null })} className="text-xs text-sub hover:text-text">
                clear
              </button>
            )}
          </div>
        </Row>

        <Row
          title="local progress"
          body="Per-region stats, review dates and personal bests live only in this browser. Export saves them as a file you can import on another device or browser. Visits are counted anonymously with Cloudflare Web Analytics, which sets no cookies. Starting and finishing a game also sends a count with no ID attached: the mode, deck, device type, the site that linked here, roughly how many games this browser has played, and your country as Cloudflare sees it."
        >
          <div className="flex flex-col items-end gap-2">
            <button type="button" onClick={download} className="min-w-[5.5rem] rounded bg-bg px-3 py-1 text-sm text-sub hover:text-text">
              export
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className="min-w-[5.5rem] rounded bg-bg px-3 py-1 text-sm text-sub hover:text-text">
              import
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => {
              void readFile(e.target.files?.[0]);
              e.target.value = '';
            }} />
            <button
              type="button"
              onClick={() => {
                if (confirming) {
                  onReset();
                  setConfirming(false);
                } else setConfirming(true);
              }}
              onBlur={() => setConfirming(false)}
              className={`min-w-[5.5rem] rounded px-3 py-1 text-sm ${confirming ? 'bg-error/15 text-error' : 'bg-bg text-sub hover:text-text'}`}
            >
              {confirming ? 'confirm reset' : 'reset'}
            </button>
          </div>
        </Row>
        {importError && <p className="m-0 mt-2 text-right text-xs text-error">{importError}</p>}
        {pending && (
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2 text-xs text-sub">
            <span>
              Replace this browser’s progress with the file ({Object.keys(pending.stats).length} regions played, {Object.keys(pending.schedule).length} scheduled)?
            </span>
            <button
              type="button"
              onClick={() => {
                onImport(pending);
                setPending(null);
              }}
              className="rounded bg-error/15 px-3 py-1 text-sm text-error"
            >
              replace
            </button>
            <button type="button" onClick={() => setPending(null)} className="rounded bg-bg px-3 py-1 text-sm text-sub hover:text-text">
              cancel
            </button>
          </div>
        )}

        <Row title="feedback" body="Tell us whether neurotype is helping you learn, and whether a test score changed. Only the first question is required, and nothing that identifies you is stored.">
          <button type="button" onClick={onFeedback} className="rounded bg-bg px-3 py-1 text-sm text-sub hover:text-text">
            send
          </button>
        </Row>

        <section className="mt-7 border-t border-line/40 pt-5 text-xs leading-relaxed text-sub" aria-labelledby="sources-title">
          <h3 id="sources-title" className="m-0 mb-2 text-sm font-normal text-text">
            sources
          </h3>
          <p className="m-0">
            Every figure is drawn from the{' '}
            <a className="text-text underline decoration-line underline-offset-2 hover:decoration-text" href="https://github.com/ggsegverse/python-ggseg" target="_blank" rel="noreferrer">
              ggseg
            </a>{' '}
            2D atlases: the Desikan-Killiany cortical parcellation (lateral and medial surfaces), the Destrieux parcellation of gyri
            and sulci (inflated surfaces), the FreeSurfer aseg segmentation (coronal and midsagittal sections) and the TRACULA
            white-matter tracts (axial and coronal sections). The shapes are simplified 2D projections rather than photographs, and
            region boundaries are the atlas’s own, unedited. A highlighted structure is always a union of whole atlas regions; lobes
            follow FreeSurfer’s Desikan-Killiany lobe mapping.
          </p>
          <p className="m-0 mt-2">
            Region notes (how to find a region and what it does) are simplified one-line summaries of standard neuroanatomy;
            most regions do more than a line can say.
            Neurotype is a study aid, not a clinical tool.
          </p>
          <ul className="mt-3 mb-0 list-none space-y-2 p-0 text-xs">
            <li>
              Mowinckel AM, Vidal-Piñeiro D (2020). Visualization of brain statistics with R packages ggseg and ggseg3d.{' '}
              <i>Adv Methods Pract Psychol Sci</i> 3(4):466–483.
            </li>
            <li>
              Desikan RS et al. (2006). An automated labeling system for subdividing the human cerebral cortex on MRI scans into gyral
              based regions of interest. <i>NeuroImage</i> 31(3):968–980.
            </li>
            <li>
              Fischl B et al. (2002). Whole brain segmentation: automated labeling of neuroanatomical structures in the human brain.{' '}
              <i>Neuron</i> 33(3):341–355.
            </li>
            <li>
              Destrieux C, Fischl B, Dale A, Halgren E (2010). Automatic parcellation of human cortical gyri and sulci using standard
              anatomical nomenclature. <i>NeuroImage</i> 53(1):1–15.
            </li>
            <li>
              Yendiki A et al. (2011). Automated probabilistic reconstruction of white-matter pathways in health and disease using an
              atlas of the underlying anatomy. <i>Front Neuroinform</i> 5:23.
            </li>
            <li>
              Atlas path data, MIT License: © 2021 ggseg – LCBC – University of Oslo (<License href="./licenses/ggseg-MIT.txt" />); © 2025
              ggsegFreeSurfer authors (<License href="./licenses/ggsegFreeSurfer-MIT.txt" />); © 2020 Athanasia Monika Mowinckel,
              ggsegTracula (<License href="./licenses/ggsegTracula-MIT.txt" />).
            </li>
            <li>
              The underlying atlases are distributed with FreeSurfer and are used, in modified form, under the FreeSurfer Software
              License (<License href="./licenses/FreeSurfer-Software-License.txt" />).
            </li>
            <li>
              DM Mono font (SIL Open Font License), React and Tailwind CSS (MIT): <License href="./licenses/third-party.txt">notices</License>.
            </li>
          </ul>
        </section>
      </div>
    </dialog>
  );
}

function License({ href, children = 'license' }: { href: string; children?: ReactNode }) {
  return (
    <a className="text-text underline decoration-line underline-offset-2 hover:decoration-text" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

/** Preset themes as swatches, plus a custom one: a preset's greys with the player's own highlight color. */
function ThemePicker({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const custom = settings.theme === 'custom';
  const resolved = resolveTheme(settings).palette;
  // The highlight is also used for text, so warn when it is hard to read on the background.
  const lowContrast = custom && contrast(resolved.accent, resolved.bg) < 3;
  return (
    <div className="mt-6">
      <div className="text-sm">theme</div>
      <p className="m-0 mt-1 text-xs leading-relaxed text-sub">Colors for the whole game, saved in this browser. Custom starts from a preset and lets you pick the highlight color.</p>
      <div className="mt-3 grid grid-cols-5 gap-2" role="radiogroup" aria-label="theme">
        {THEME_ORDER.map((id) => {
          const p = resolveTheme({ ...settings, theme: id }).palette;
          const active = settings.theme === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ ...settings, theme: id })}
              className={`flex flex-col items-center gap-1.5 rounded-md border px-1 py-2 text-[0.7rem] transition-colors ${active ? 'border-accent text-accent' : 'border-line/60 text-sub hover:text-text'}`}
            >
              <span className="flex h-7 w-full max-w-12 items-center justify-center rounded" style={{ background: p.bg, boxShadow: `inset 0 0 0 1px ${p.line}` }} aria-hidden>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.accent }} />
                <span className="ml-1 h-1 w-3 rounded-full" style={{ background: p.text, opacity: 0.8 }} />
              </span>
              {id === 'custom' ? 'custom' : PRESETS[id].label}
            </button>
          );
        })}
      </div>
      {custom && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-sub">
          <label className="flex items-center gap-2">
            highlight
            <input
              type="color"
              value={settings.customAccent}
              onChange={(e) => onChange({ ...settings, customAccent: e.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-line bg-bg p-0.5"
            />
          </label>
          <label className="flex items-center gap-2">
            based on
            <select
              value={settings.customBase}
              onChange={(e) => onChange({ ...settings, customBase: e.target.value as ThemeBase })}
              className="rounded border border-line bg-bg px-1.5 py-1 text-xs text-text"
            >
              {(Object.keys(PRESETS) as ThemeBase[]).map((b) => (
                <option key={b} value={b}>
                  {PRESETS[b].label}
                </option>
              ))}
            </select>
          </label>
          {lowContrast && <span className="text-error">hard to read on this background: try a {PRESETS[settings.customBase].scheme === 'dark' ? 'lighter' : 'darker'} color</span>}
        </div>
      )}
    </div>
  );
}

function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onToggle} className={`min-w-14 rounded px-3 py-1 text-sm ${on ? 'bg-accent/15 text-accent' : 'bg-bg text-sub'}`}>
      {on ? 'on' : 'off'}
    </button>
  );
}

function Row({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="mt-6 flex items-start justify-between gap-6">
      <div>
        <div className="text-sm">{title}</div>
        <p className="m-0 mt-1 text-xs leading-relaxed text-sub">{body}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
