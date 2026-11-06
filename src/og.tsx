/**
 * Dev-only link-preview card (served at /og.html by `npm run dev`; not part of the production
 * build). Screenshot it at exactly 1200×630 to regenerate public/og.png. The figure is the
 * game's own atlas geometry, drawn by the same component.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { findStructure } from './anatomy/structures';
import { VIEWS } from './anatomy/views';
import { BrainView } from './viz/BrainView';

function Card() {
  const s = findStructure('precentral-gyrus')!;
  return (
    <div className="flex h-[630px] w-[1200px] items-center justify-between overflow-hidden bg-bg pr-[72px] pl-[96px]">
      <div className="flex flex-col">
        <div className="flex items-center gap-5">
          <span className="mt-3 inline-block h-[10px] w-9 rounded-full bg-accent" />
          <span className="text-[72px] leading-none tracking-tight text-text">neurotype</span>
        </div>
        <p className="m-0 mt-9 max-w-[29rem] text-[30px] leading-snug text-sub">name the highlighted brain structure</p>
        <p className="m-0 mt-12 text-[22px] text-dim">practice · recall · rush · daily</p>
      </div>
      <figure className="m-0 flex h-[470px] w-[530px] flex-col items-center justify-center">
        <BrainView view={s.view} highlight={s.parcels} label={`${VIEWS[s.view].caption}; ${s.name} highlighted`} className="h-[400px] w-full" />
        <figcaption className="mt-3 text-[18px] text-dim">← anterior · {VIEWS[s.view].caption}</figcaption>
      </figure>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Card />
  </StrictMode>,
);
