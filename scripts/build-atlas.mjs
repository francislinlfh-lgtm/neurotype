#!/usr/bin/env node
/**
 * Builds src/anatomy/atlas.generated.ts from the ggseg 2D atlas path data.
 *
 * Source: python-ggseg (MIT), https://github.com/ggsegverse/python-ggseg
 *   ggseg/data/dk/*    Desikan-Killiany cortical parcellation, lateral + medial views
 *   ggseg/data/aseg/*  FreeSurfer aseg subcortical segmentation, coronal + sagittal slices
 *
 * Usage: node scripts/build-atlas.mjs <path-to-python-ggseg-checkout>
 *
 * The geometry is copied, not edited. The only transforms applied are:
 *   - splitting each file into its sub-paths and assigning every sub-path to the
 *     view (panel) whose outline contains it,
 *   - rounding coordinates to 0.1 units,
 *   - mirroring the sagittal panel horizontally so that anterior faces left,
 *     matching the lateral and medial panels.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PINNED_COMMIT = 'c68bfc628d08e941cb96a1121ec3fd44057031ff';

const root = process.argv[2];
if (!root) {
  console.error('usage: node scripts/build-atlas.mjs <path-to-python-ggseg-checkout>');
  process.exit(1);
}
const dkDir = path.join(root, 'ggseg', 'data', 'dk');
const asegDir = path.join(root, 'ggseg', 'data', 'aseg');

/** Split an absolute M/C/Z path into sub-paths of numeric points. */
function parse(d) {
  const subpaths = [];
  const tokens = d.trim().split(/([MCZ])/).filter((t) => t.trim() !== '');
  let current = null;
  let cmd = null;
  for (const tok of tokens) {
    if (tok === 'M' || tok === 'C' || tok === 'Z') {
      cmd = tok;
      if (cmd === 'M') {
        current = { segs: [] };
        subpaths.push(current);
      }
      if (cmd === 'Z' && current) current.closed = true;
      continue;
    }
    const pts = tok
      .trim()
      .split(/\s+/)
      .map((p) => p.split(',').map(Number));
    for (const [x, y] of pts) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`bad point in path: ${tok.slice(0, 40)}`);
    }
    current.segs.push({ cmd, pts });
  }
  return subpaths;
}

function bbox(subpaths) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const sp of subpaths)
    for (const s of sp.segs)
      for (const [x, y] of s.pts) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
  return { minX, minY, maxX, maxY };
}

function center(sp) {
  const b = bbox([sp]);
  return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
}

function inside(pt, b) {
  return pt[0] >= b.minX && pt[0] <= b.maxX && pt[1] >= b.minY && pt[1] <= b.maxY;
}

const r = (n) => Math.round(n * 10) / 10;

function serialize(subpaths, mirrorAxis = null) {
  return subpaths
    .map((sp) => {
      const parts = sp.segs.map((s) => {
        const pts = s.pts.map(([x, y]) => `${r(mirrorAxis === null ? x : mirrorAxis - x)},${r(y)}`);
        return `${s.cmd}${pts.join(' ')}`;
      });
      return parts.join('') + (sp.closed ? 'Z' : '');
    })
    .join('');
}

function readDir(dir) {
  const out = {};
  for (const f of fs.readdirSync(dir).sort()) out[f] = parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  return out;
}

const dk = readDir(dkDir);
const aseg = readDir(asegDir);

/** Build one cortical panel from the DK files of one hemisphere. */
function corticalView(hemi, outlineName) {
  const outline = dk[`${outlineName}_${hemi}`];
  const b = bbox(outline);
  const pad = 2;
  const box = { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad };
  const parcels = {};
  for (const [file, subpaths] of Object.entries(dk)) {
    if (!file.endsWith(`_${hemi}`)) continue;
    const name = file.slice(0, -hemi.length - 1);
    if (name === 'lateral' || name === 'medial') continue;
    const mine = subpaths.filter((sp) => inside(center(sp), box));
    if (mine.length) parcels[name === 'NA' ? 'medialwall' : name] = serialize(mine);
  }
  return { bounds: b, outline: [serialize(outline)], parcels };
}

/** Build one subcortical panel from the aseg files. */
function asegView(outlineName, pick, mirror) {
  const outline = aseg[outlineName];
  const all = [outline];
  const chosen = {};
  for (const [file, subpaths] of Object.entries(aseg)) {
    if (file === 'Sagittal' || file === 'Coronal') continue;
    const mine = subpaths.filter((sp) => pick(center(sp)));
    if (!mine.length) continue;
    chosen[file] = mine;
    all.push(mine);
  }
  const b = bbox(all.flat());
  const axis = mirror ? b.minX + b.maxX : null;
  const parcels = {};
  for (const [file, subpaths] of Object.entries(chosen)) {
    const id = file
      .replace(/^Left-(.*)$/, '$1-left')
      .replace(/^Right-(.*)$/, '$1-right')
      .toLowerCase();
    parcels[id] = serialize(subpaths, axis);
  }
  return { bounds: b, outline: outline.map((sp) => serialize([sp], axis)), parcels };
}

const SAGITTAL_MIN_X = 1400; // aseg sagittal panel sits right of x≈1400, coronal panel left of it

const views = {
  lateral: corticalView('left', 'lateral'),
  medial: corticalView('right', 'medial'),
  sagittal: asegView('Sagittal', ([x]) => x > SAGITTAL_MIN_X, true),
  coronal: asegView('Coronal', ([x]) => x < SAGITTAL_MIN_X, false),
};

// Coronal outline file holds only coronal sub-paths; sagittal likewise. Sanity check.
for (const [id, v] of Object.entries(views)) {
  if (!Object.keys(v.parcels).length) throw new Error(`view ${id} has no parcels`);
}

function viewBox(b, pad) {
  return [r(b.minX - pad), r(b.minY - pad), r(b.maxX - b.minX + pad * 2), r(b.maxY - b.minY + pad * 2)];
}

let ts = `// GENERATED by scripts/build-atlas.mjs — do not edit by hand.
// Geometry: ggseg 2D atlases (python-ggseg @ ${PINNED_COMMIT.slice(0, 7)}, MIT License,
// Copyright (c) 2021 ggseg - LCBC - University of Oslo). See public/licenses/ggseg-MIT.txt
// and ATTRIBUTION.md for sources and citation.

export interface AtlasView {
  /** SVG viewBox as [x, y, width, height]. */
  viewBox: readonly [number, number, number, number];
  /** Silhouette / contour paths drawn beneath the parcels. */
  outline: readonly string[];
  /** Parcel id → SVG path data. */
  parcels: Readonly<Record<string, string>>;
}

`;
const summary = {};
for (const [id, v] of Object.entries(views)) {
  const vb = viewBox(v.bounds, 12);
  ts += `export const ${id}View: AtlasView = {\n  viewBox: [${vb.join(', ')}],\n  outline: ${JSON.stringify(v.outline)},\n  parcels: {\n`;
  for (const [pid, d] of Object.entries(v.parcels)) ts += `    ${JSON.stringify(pid)}: ${JSON.stringify(d)},\n`;
  ts += `  },\n};\n\n`;
  summary[id] = Object.keys(v.parcels);
}

const outFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'anatomy', 'atlas.generated.ts');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, ts);
console.log(`wrote ${outFile} (${(ts.length / 1024).toFixed(1)} KB)`);
for (const [id, ids] of Object.entries(summary)) console.log(`${id}: ${ids.join(', ')}`);
