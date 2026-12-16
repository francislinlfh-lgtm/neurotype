import type { ReactNode } from 'react';
import { DECK_ORDER, DECKS, type DeckId } from '../anatomy/structures';
import { isDaily } from '../game/daily';
import type { LearnDeck } from '../game/learn';
import { LENGTHS, type Config, type LengthId, type Mode } from '../game/types';

/** The header tabs. Daily isn't a mode of its own: it is a rush run dealt from today's seed. */
type Tab = Mode | 'daily';

/** Tabs that aren't a game mode: they have their own screens, over a paused game. */
export type Panel = 'learn' | 'damage';

const TABS: { id: Tab; label: string; title: string }[] = [
  { id: 'practice', label: 'practice', title: 'the name is shown; type it' },
  { id: 'recall', label: 'recall', title: 'name the highlighted structure from memory' },
  { id: 'rush', label: 'rush', title: '60 seconds: name as many as you can; streaks multiply points' },
  { id: 'daily', label: 'daily', title: 'today’s rush: the same regions for everyone, one attempt per deck' },
];

const tabOf = (c: Config): Tab => (isDaily(c) ? 'daily' : c.mode);
const withTab = (c: Config, t: Tab): Config => (t === 'daily' ? { ...c, mode: 'rush', daily: true } : { ...c, mode: t, daily: false });

const DECK_TITLES: Record<DeckId, string> = {
  lobes: 'lobes on both surfaces, cerebellum, brainstem, corpus callosum',
  gyri: 'gyri and cortical regions, lateral and medial surfaces',
  sulci: 'sulci and fissures, inflated lateral and medial surfaces',
  deep: 'deep grey matter and ventricles, coronal and midsagittal sections',
  tracts: 'white-matter tracts, axial and coronal sections',
};

// The untimed round first: it is the one to learn a deck with.
const LENGTH_ORDER: LengthId[] = ['count10', 'time60'];

function Opt({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`rounded px-1.5 py-1 transition-colors ${active ? 'text-accent' : 'text-sub hover:text-text'}`}
    >
      {children}
    </button>
  );
}

interface HeaderProps {
  config: Config;
  onConfig: (c: Config) => void;
  onSettings: () => void;
  quiet: boolean;
  /** The open panel, if any: it is the active tab, and choosing a mode leaves it. */
  panel: Panel | null;
  onPanel: (p: Panel) => void;
}

function SettingsButton({ onClick, className }: { onClick: () => void; className: string }) {
  return (
    <button type="button" onClick={onClick} aria-label="settings" title="settings" className={`rounded p-1.5 text-sub transition-colors hover:text-text ${className}`}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="10" cy="17" r="2" />
      </svg>
    </button>
  );
}

export function Header({ config, onConfig, onSettings, quiet, panel, onPanel }: HeaderProps) {
  const mode = (t: (typeof TABS)[number]) => (
    <Opt key={t.id} active={!panel && tabOf(config) === t.id} title={t.title} onClick={() => onConfig(withTab(config, t.id))}>
      {t.label}
    </Opt>
  );
  return (
    <header className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 transition-opacity duration-300 ${quiet ? 'opacity-25 hover:opacity-100 focus-within:opacity-100' : ''}`}>
      <div className="flex items-center gap-2.5 select-none" aria-label="neurotype">
        <span className="mt-1 inline-block h-[5px] w-4 rounded-full bg-accent max-[359px]:hidden" aria-hidden />
        <span className="text-[1.3rem] leading-none tracking-tight text-text sm:text-[1.55rem]">neurotype</span>
      </div>
      {/* Phones: settings sits beside the name, so the six tabs fit on one line below. */}
      <SettingsButton onClick={onSettings} className="sm:hidden" />
      <nav className="flex flex-wrap items-center gap-0 text-[0.84rem] max-sm:-ml-1 max-sm:w-full max-sm:[&_button]:px-1 min-[400px]:gap-0.5 min-[400px]:text-[0.9rem] sm:gap-3 sm:text-[0.95rem]" aria-label="mode">
        <Opt active={panel === 'learn'} title="study each region: name, where it is and what it does, with no clock" onClick={() => onPanel('learn')}>
          learn
        </Opt>
        {TABS.slice(0, 2).map(mode)}
        <Opt active={panel === 'damage'} title="a symptom is described; name or tap the region that is damaged" onClick={() => onPanel('damage')}>
          damage
        </Opt>
        {TABS.slice(2).map(mode)}
        <SettingsButton onClick={onSettings} className="ml-1 max-sm:hidden" />
      </nav>
    </header>
  );
}

interface ConfigBarProps {
  config: Config;
  onConfig: (c: Config) => void;
  quiet: boolean;
  /** Regions due for review today, across all decks. */
  due: number;
  onDue: () => void;
  /** Days in a row of clearing due reviews (shown from 2). */
  streak: number;
}

export function ConfigBar({ config, onConfig, quiet, due, onDue, streak }: ConfigBarProps) {
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-1 gap-y-1 text-sm transition-opacity duration-300 ${quiet ? 'opacity-0 hover:opacity-100 focus-within:opacity-100' : ''}`} aria-label="session options">
      {DECK_ORDER.map((d) => (
        <Opt key={d} active={config.deck === d} title={DECK_TITLES[d]} onClick={() => onConfig({ ...config, deck: d })}>
          {DECKS[d].label}
        </Opt>
      ))}
      {/* Rush (and so the daily) is always 60 seconds, so it has no length choice. */}
      {config.mode !== 'rush' && (
        <>
          <span className="mx-3 h-4 w-px bg-line max-sm:mx-0.5 max-sm:bg-transparent" aria-hidden />
          {LENGTH_ORDER.map((l) => (
            <Opt key={l} active={config.length === l} onClick={() => onConfig({ ...config, length: l })}>
              {l === 'count10' ? '10 questions' : LENGTHS[l].label}
            </Opt>
          ))}
        </>
      )}
      {due > 0 && (
        <>
          <span className="mx-3 h-4 w-px bg-line max-sm:mx-0.5 max-sm:bg-transparent" aria-hidden />
          <button
            type="button"
            onClick={onDue}
            title="regions whose next spaced review is today: a short untimed recall round across all decks"
            className={`rounded px-2 py-1 transition-colors ${config.due ? 'text-accent' : 'bg-accent/15 text-accent hover:bg-accent/25'}`}
          >
            due today · {due}
          </button>
        </>
      )}
      {streak >= 2 && (
        <span className={`text-dim ${due > 0 ? 'ml-2' : 'ml-3'}`} title="days in a row with due reviews cleared or the daily done; up to two missed days are bridged">
          {streak}-day streak
        </span>
      )}
    </div>
  );
}

/** The learn tab's deck choice: the five decks, or all of them in one list. */
export function LearnBar({ deck, onDeck }: { deck: LearnDeck; onDeck: (d: LearnDeck) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-1 text-sm" aria-label="deck to study">
      {DECK_ORDER.map((d) => (
        <Opt key={d} active={deck === d} title={DECK_TITLES[d]} onClick={() => onDeck(d)}>
          {DECKS[d].label}
        </Opt>
      ))}
      <span className="mx-3 h-4 w-px bg-line max-sm:mx-0.5 max-sm:bg-transparent" aria-hidden />
      <Opt active={deck === 'all'} title="every region from every deck, in one list" onClick={() => onDeck('all')}>
        all
      </Opt>
    </div>
  );
}

function Key({ children }: { children: ReactNode }) {
  return <kbd className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.7rem] text-sub">{children}</kbd>;
}

/**
 * Only the two keys with no button on screen are spelled out, and only where they work. The
 * others (skip, hint, restart) are in their buttons' tooltips.
 */
export function Footer({ onAbout, onFeedback, quiet, keys }: { onAbout: () => void; onFeedback: () => void; quiet: boolean; keys: boolean }) {
  return (
    <footer className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-dim transition-opacity duration-300 ${quiet ? 'opacity-0' : ''}`}>
      {keys && (
        <span className="hidden items-center gap-x-5 sm:[@media(pointer:fine)]:flex">
          <span><Key>enter</Key> submit</span>
          <span><Key>esc</Key> pause</span>
        </span>
      )}
      <button type="button" onClick={onAbout} className="text-dim transition-colors hover:text-sub">
        about
      </button>
      <button type="button" onClick={onFeedback} className="text-dim transition-colors hover:text-sub">
        feedback
      </button>
    </footer>
  );
}
