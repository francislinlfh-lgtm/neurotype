export const pct = (x: number) => `${Math.round(x * 100)}%`;

export function secs(ms: number | null): string {
  if (ms === null) return '–';
  return `${(ms / 1000).toFixed(1)}s`;
}
