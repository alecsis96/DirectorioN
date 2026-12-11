export function buildDirectoryViewHref(pathname: string, search: string, mode: 'list' | 'map'): string {
  const params = new URLSearchParams(search);
  if (mode === 'map') params.set('view', 'map');
  else params.delete('view');
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function normalizeLegacyDirectoryViewHref(pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  params.delete('view');
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
