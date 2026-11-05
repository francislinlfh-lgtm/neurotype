/**
 * Dev-only atlas verification sheet (served at /verify.html by `npm run dev`; not part of
 * the production build). Renders every structure in every deck with its label, view and
 * the atlas parcels that make it up, so the label ↔ highlight mapping can be checked by eye.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { DECK_ORDER, DECKS } from './anatomy/structures';
import { VIEWS } from './anatomy/views';
import { BrainView } from './viz/BrainView';

function Sheet() {
  return (
    <div className="p-6">
      <h1 className="mb-1 text-lg">atlas verification</h1>
      <p className="mb-6 text-sm text-sub">Each panel lights exactly the atlas parcels listed under it. Anterior is left on every panel except the coronal section.</p>
      {DECK_ORDER.map((deckId) => (
        <section key={deckId} className="mb-10">
          <h2 className="mb-3 text-accent">{DECKS[deckId].label}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-6">
            {DECKS[deckId].structures.map((s) => (
              <figure key={s.id} data-structure={s.id} className="m-0">
                <BrainView view={s.view} highlight={s.parcels} label={s.name} className="block w-full" />
                <figcaption className="mt-2 text-sm">
                  <div>{s.name}</div>
                  <div className="text-xs text-sub">{VIEWS[s.view].caption}</div>
                  <div className="text-xs text-dim">{s.parcels.join(' + ')}</div>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Sheet />
  </StrictMode>,
);
