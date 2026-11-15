// Just enough typing for the two Node calls in vite.config.ts, which runs in Node at build
// time. The app never uses Node APIs, so @types/node is not a dependency.
declare module 'node:child_process' {
  export function execSync(command: string, options?: { stdio?: unknown }): { toString(): string };
}
declare module 'node:fs' {
  export function readFileSync(path: URL | string, encoding: 'utf8'): string;
}
