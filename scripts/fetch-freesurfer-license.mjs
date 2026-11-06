// Writes public/licenses/FreeSurfer-Software-License.txt.
//
// The atlases behind every figure (Desikan-Killiany, aseg, Destrieux, TRACULA) are distributed
// with FreeSurfer under the FreeSurfer Software License. Its Part B requires that copies carry
// all of Part B's terms, prefaced with a sentence the license specifies, and that modified
// versions be marked as modified. This script takes Part B and the preface verbatim from the
// license page, so the shipped text never drifts from the original.
//
// Usage: node scripts/fetch-freesurfer-license.mjs   (needs network access)

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PAGE = 'https://surfer.nmr.mgh.harvard.edu/fswiki/FreeSurferSoftwareLicense';
const OUT = fileURLToPath(new URL('../public/licenses/FreeSurfer-Software-License.txt', import.meta.url));

const res = await fetch(`${PAGE}?action=raw`);
if (!res.ok) throw new Error(`${PAGE}: HTTP ${res.status}`);
const raw = (await res.text()).replace(/\r\n/g, '\n');

const lines = raw.split('\n');
const title = lines.find((l) => /^= .* =$/.test(l.trim()))?.trim().replace(/^=+\s*|\s*=+$/g, '');
const version = lines.find((l) => /^== Version/.test(l.trim()))?.trim().replace(/^=+\s*|\s*=+$/g, '');
const start = lines.findIndex((l) => /^==\s*PART B\b/.test(l.trim()));
const end = lines.findIndex((l, i) => i > start && /^==\s*PART C\b/.test(l.trim()));
if (!title || !version || start < 0 || end < 0) throw new Error('license page layout changed: could not find the title, version, Part B or Part C');

/** MoinMoin markup to plain text. */
const plain = (s) =>
  s
    .trim()
    .replace(/^=+\s*|\s*=+$/g, '')
    .replace(/'''|''/g, '')
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2 ($1)')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/<<BR>>/g, ' ');

function wrap(text, width = 88, indent = '') {
  const out = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + word).length > width) {
      out.push(line);
      line = indent + word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.join('\n');
}

const partB = lines
  .slice(start, end)
  .map(plain)
  .filter(Boolean)
  .map((p) => {
    const item = /^(\d+\.)\s/.exec(p);
    return item ? wrap(p, 88, ' '.repeat(item[1].length + 1)) : wrap(p);
  })
  .join('\n\n');

// The license names the exact words that must preface its terms; take them from the text itself.
// The preface contains quotes of its own ("Software"), so it ends at the first colon-quote.
const preface = /prefaced with the following words:\s*"(.+?:)"/.exec(partB.replace(/\s+/g, ' '))?.[1];
if (!preface) throw new Error('could not find the required preface in Part B');

const today = new Date().toISOString().slice(0, 10);
const text = `${wrap(preface)}

${title}
${version}

${partB}

────────────────────────────────────────────────────────────────────────────────────────

Source: ${PAGE} (Part B, retrieved ${today}).

In Neurotype, the "Software" is the atlas geometry drawn in every figure: the
Desikan-Killiany, aseg, Destrieux and TRACULA atlases, as converted to 2D outlines by the
ggseg packages. Neurotype's copy is MODIFIED: outlines are simplified, coordinates are
rounded, and panels are split, mirrored or rescaled. ATTRIBUTION.md lists every change.
Neurotype is a study aid. It is not a clinical tool.
`;

writeFileSync(OUT, text);
console.log(`wrote ${OUT} (${text.length} chars)`);
