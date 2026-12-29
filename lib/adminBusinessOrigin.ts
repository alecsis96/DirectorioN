export type AdminBusinessOrigin = 'imported' | 'application' | 'assisted' | 'unknown';

export function getAdminBusinessOrigin(data: {
  createdVia?: unknown;
  sourceApplicationId?: unknown;
  importSource?: unknown;
}): AdminBusinessOrigin {
  if (data.createdVia === 'denue_import' || data.createdVia === 'source_review' ||
      (data.importSource && typeof data.importSource === 'object' && 'denueId' in data.importSource)) {
    return 'imported';
  }
  if (data.createdVia === 'admin_assisted') return 'assisted';
  if (typeof data.sourceApplicationId === 'string' && data.sourceApplicationId.trim()) return 'application';
  return 'unknown';
}
