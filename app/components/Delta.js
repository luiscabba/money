'use client';
// quiet: too early in the period for the percentage to mean much, so it is shown without alarm colour.
export function Delta({ p, suffix = '', quiet = false }) {
  if (p === null) return <span style={{ color: quiet ? 'var(--muted)' : 'var(--over)' }}>new{suffix}</span>;
  const up = p > 0;
  return <span style={{ color: quiet ? 'var(--muted)' : up ? 'var(--over)' : 'var(--under)' }}>{up ? '▲' : p < 0 ? '▼' : '='} {Math.abs(p)}%{suffix}</span>;
}
