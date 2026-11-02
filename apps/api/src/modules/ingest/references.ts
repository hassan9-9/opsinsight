/**
 * Look up a CSV external id in the map built once for this import.
 * Returns null when the master row was never imported.
 */
export function resolveExternalId(
  idsByExternalId: ReadonlyMap<string, string>,
  externalId: string,
): string | null {
  return idsByExternalId.get(externalId) ?? null;
}

/**
 * Accept an external id that is new in this file and not already stored.
 * Returns a rejection reason, or null when the caller may insert the row.
 */
export function claimExternalId(
  seenInFile: Set<string>,
  existing: ReadonlyMap<string, string>,
  externalId: string,
): string | null {
  if (existing.has(externalId) || seenInFile.has(externalId)) {
    return `duplicate externalId "${externalId}"`;
  }
  seenInFile.add(externalId);
  return null;
}
