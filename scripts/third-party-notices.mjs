// Writes public/licenses/third-party.txt: the license of every package whose code or files end
// up in the build. The minifier strips license headers from the JavaScript bundle, so this file
// is how those notices ship. Runs before every build so versions stay current.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${root}public/licenses/third-party.txt`;

/** What ships: React's runtime in the JS bundle, Tailwind's generated CSS, the DM Mono font files. */
const SHIPPED = ['react', 'react-dom', 'scheduler', 'tailwindcss', '@fontsource/dm-mono'];

// Fail loudly if a runtime dependency is added without being listed here.
const pkg = JSON.parse(readFileSync(`${root}package.json`, 'utf8'));
const missing = Object.keys(pkg.dependencies ?? {}).filter((d) => !SHIPPED.includes(d));
if (missing.length) throw new Error(`third-party notices: add ${missing.join(', ')} to SHIPPED in ${import.meta.url}`);

const sections = SHIPPED.map((name) => {
  const dir = `${root}node_modules/${name}`;
  const meta = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  const file = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license'].map((f) => `${dir}/${f}`).find(existsSync);
  if (!file) throw new Error(`third-party notices: no license file in ${dir}`);
  const rule = '─'.repeat(88);
  return `${rule}\n${meta.name} ${meta.version} (${meta.license})\n${rule}\n\n${readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim()}\n`;
});

const text = `Neurotype includes the following open-source software. Their licenses follow.\nThe atlas licenses are in the other files in this folder.\n\n${sections.join('\n')}`;
writeFileSync(OUT, text);
console.log(`wrote ${OUT}`);
