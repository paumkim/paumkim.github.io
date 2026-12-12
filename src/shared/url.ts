/** Prefix an internal path with the configured base path (GitHub Pages project sites). */
export function href(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (!path || path === '/') return `${base}/`;
  return `${base}/${path.replace(/^\//, '')}`;
}
