import { useEffect, useRef, useState } from 'react';
import { isNeutralKey, keyIdFor, ROW_UNITS, ROWS } from './keyLayout';

type Press = 'plain' | 'good' | 'bad';

/**
 * A picture of the keyboard, with keys tinted by the finger that strikes them. It lights up
 * as keys go down, and `hint` marks the key to press next. It is decorative: the real input
 * is the text field, so screen readers skip it. `compact` is for recall and rush, where
 * there is no next key to point at.
 */
export function Keyboard({ hint, compact = false }: { hint: string | null; compact?: boolean }) {
  const [pressed, setPressed] = useState<Readonly<Record<string, Press>>>({});
  // A keydown fires before the input updates, so this is still the key that was being asked for.
  const hintRef = useRef(hint);
  hintRef.current = hint;

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const id = keyIdFor(e);
      if (!id) return;
      const asked = hintRef.current;
      const press: Press = asked === null || isNeutralKey(id) ? 'plain' : id === asked ? 'good' : 'bad';
      setPressed((p) => ({ ...p, [id]: press }));
    };
    const onUp = (e: KeyboardEvent) => {
      const id = keyIdFor(e);
      if (!id) return;
      setPressed((p) => {
        if (!(id in p)) return p;
        const { [id]: _released, ...rest } = p;
        return rest;
      });
    };
    // A key released while the window is in the background never sends a keyup.
    const onBlur = () => setPressed({});
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  return (
    <div className="kb-wrap mx-auto mt-4 w-full max-w-[40rem] short:mt-1" data-compact={compact || undefined} aria-hidden>
      <div className="kb">
        {ROWS.map((row, r) => (
          <div key={r} className="kb-row" style={{ gridTemplateColumns: `repeat(${ROW_UNITS * 4}, 1fr)` }}>
            {row.map((k) => (
              <span
                key={k.id}
                className="kb-key"
                data-finger={k.finger}
                data-state={pressed[k.id] ?? (hint === k.id ? 'next' : undefined)}
                data-home={k.home || undefined}
                style={{ gridColumn: `span ${k.width * 4}` }}
              >
                {k.label}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
