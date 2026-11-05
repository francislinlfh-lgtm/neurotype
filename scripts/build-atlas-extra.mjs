#!/usr/bin/env node
/**
 * Builds src/anatomy/atlas-extra.generated.ts from ggseg atlases that ship as R data:
 *
 *   Destrieux (FreeSurfer aparc.a2009s) from ggsegFreeSurfer, MIT, commit 82d71b9
 *     https://github.com/ggsegverse/ggsegFreeSurfer  (R/sysdata.rda, object ".destrieux")
 *   TRACULA white-matter tracts from ggsegTracula, MIT, commit a31b230
 *     https://github.com/ggsegverse/ggsegTracula     (data/tracula.rda, object "tracula")
 *
 * First convert each .rda to JSON with scripts/extract_ggseg_rda.py, then:
 *
 *   node scripts/build-atlas-extra.mjs <destrieux.json> <tracula.json>
 *
 * Transforms applied, and nothing else:
 *   - select one panel per view (left-hemisphere lateral and right-hemisphere medial for
 *     Destrieux, so anterior faces left as in every other cortical figure),
 *   - flip y (the source is y-up) and scale each panel to 800 units wide,
 *   - simplify every ring with Ramer–Douglas–Peucker at 0.35 units (≈0.04% of the panel
 *     width, well under a pixel at any size the game draws), round to 0.1 units.
 *
 * TRACULA note: in the source, the two coronal corticospinal-tract polygons carry the label
 * "atr" although their region is "Corticospinal tract". Their shape (a vertical band from
 * cortex to brainstem) is the corticospinal tract, so parcels are keyed by region name, not
 * by label.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [destPath, tracPath] = process.argv.slice(2);
if (!destPath || !tracPath) {
  console.error('usage: node scripts/build-atlas-extra.mjs <destrieux.json> <tracula.json>');
  process.exit(1);
}
const dest = JSON.parse(fs.readFileSync(destPath, 'utf8')).rows;
const trac = JSON.parse(fs.readFileSync(tracPath, 'utf8')).rows;

const WIDTH = 800;
const EPS = 0.35;
const r1 = (n) => Math.round(n * 10) / 10;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Perpendicular distance from p to segment ab. */
function segDist([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  let max = 0;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], pts[0], pts[pts.length - 1]);
    if (d > max) {
      max = d;
      idx = i;
    }
  }
  if (max <= eps) return [pts[0], pts[pts.length - 1]];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
}

/** Simplify a closed ring; keep the original if simplification would collapse it. */
function simplifyRing(ring) {
  const closed = ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring : [...ring, ring[0]];
  // Split at the point farthest from the start so RDP works on two open halves.
  let far = 0;
  let fd = -1;
  for (let i = 0; i < closed.length; i++) {
    const d = Math.hypot(closed[i][0] - closed[0][0], closed[i][1] - closed[0][1]);
    if (d > fd) {
      fd = d;
      far = i;
    }
  }
  const a = rdp(closed.slice(0, far + 1), EPS);
  const b = rdp(closed.slice(far), EPS);
  const out = [...a.slice(0, -1), ...b.slice(0, -1)];
  return out.length >= 3 ? out : ring;
}

/**
 * Build one panel. items: [{ id, kind: 'parcel' | 'outline' | 'cavity', polygons }].
 * Parcels sharing an id are merged.
 */
function buildPanel(items) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const it of items)
    for (const poly of it.polygons)
      for (const ring of poly)
        for (const [x, y] of ring) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
  const s = WIDTH / (maxX - minX);
  const tx = ([x, y]) => [(x - minX) * s, (maxY - y) * s];
  const toPath = (polygons) =>
    polygons
      .map((poly) =>
        poly
          .map((ring) => {
            const pts = simplifyRing(ring.map(tx));
            return 'M' + pts.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L') + 'Z';
          })
          .join(''),
      )
      .join('');
  const outline = [];
  const cavities = [];
  const parcels = {};
  for (const it of items) {
    const d = toPath(it.polygons);
    if (it.kind === 'outline') outline.push(d);
    else if (it.kind === 'cavity') cavities.push(d);
    else parcels[it.id] = (parcels[it.id] ?? '') + d;
  }
  const h = (maxY - minY) * s;
  const pad = 10;
  return { viewBox: [-pad, -pad, r1(WIDTH + pad * 2), r1(h + pad * 2)], outline, cavities, parcels };
}

// ── Destrieux: left lateral, right medial ────────────────────────────────────────────
function destrieuxPanel(hemi, view) {
  const items = [];
  for (const r of dest) {
    // The medial wall has no row in the atlas's region table, so take its side from the label.
    const side = r.hemi ?? (r.label?.startsWith('lh_') ? 'left' : r.label?.startsWith('rh_') ? 'right' : null);
    if (side !== hemi) continue;
    const polys = r.polygons?.[view];
    if (!polys?.length) continue;
    items.push({ id: r.region ?? 'medialwall', kind: 'parcel', polygons: polys });
  }
  if (!items.length) throw new Error(`destrieux ${hemi} ${view}: empty`);
  return buildPanel(items);
}

// ── TRACULA: three slices ────────────────────────────────────────────────────────────
function tractPanel(side) {
  const items = [];
  for (const r of trac) {
    if (r.side !== side) continue;
    if (!r.region && !r.label) items.push({ kind: 'outline', polygons: r.polygons });
    else if (r.label === 'csf') items.push({ kind: 'cavity', polygons: r.polygons });
    else if (r.region) {
      const hemi = r.hemi === 'left' || r.hemi === 'right' ? `-${r.hemi}` : '';
      items.push({ id: slug(r.region) + hemi, kind: 'parcel', polygons: r.polygons });
    }
  }
  if (!items.length) throw new Error(`tracula ${side}: empty`);
  return buildPanel(items);
}

const views = {
  inflatedLateral: destrieuxPanel('left', 'lateral'),
  inflatedMedial: destrieuxPanel('right', 'medial'),
  // ggseg names these panels by their position in its figure, not by slice height.
  tractAxialA: tractPanel('upper axial'),
  tractAxialB: tractPanel('lower axial'),
  tractCoronal: tractPanel('coronal'),
};

let ts = `// GENERATED by scripts/build-atlas-extra.mjs — do not edit by hand.
// Geometry: Destrieux atlas from ggsegFreeSurfer (MIT, Copyright (c) 2025 ggsegFreeSurfer
// authors) and TRACULA tracts from ggsegTracula (MIT, Copyright (c) 2020 Athanasia Monika
// Mowinckel). See public/licenses/ and ATTRIBUTION.md.

import type { AtlasView } from './atlas-types';

`;
const summary = {};
for (const [id, v] of Object.entries(views)) {
  ts += `export const ${id}View: AtlasView = {\n  viewBox: [${v.viewBox.join(', ')}],\n  outline: ${JSON.stringify(v.outline)},\n`;
  if (v.cavities.length) ts += `  cavities: ${JSON.stringify(v.cavities)},\n`;
  ts += `  parcels: {\n`;
  for (const [pid, d] of Object.entries(v.parcels)) ts += `    ${JSON.stringify(pid)}: ${JSON.stringify(d)},\n`;
  ts += `  },\n};\n\n`;
  summary[id] = Object.keys(v.parcels);
}

const outFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'anatomy', 'atlas-extra.generated.ts');
fs.writeFileSync(outFile, ts);
console.log(`wrote ${outFile} (${(ts.length / 1024).toFixed(1)} KB)`);
for (const [id, ids] of Object.entries(summary)) console.log(`${id} (${ids.length}): ${ids.join(', ')}`);
