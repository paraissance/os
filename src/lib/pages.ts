/**
 * Every row of a paged list, each id once. Ends at the last page when the
 * service says which that is, otherwise at the first page with nothing new.
 * Past `max` pages it throws `tooMany`, so a count is never quietly short.
 */
export async function allPages<T extends { id: string }>(
  load: (page: number) => Promise<{ rows: T[]; last?: number }>,
  tooMany: () => Error,
  max = 100,
): Promise<T[]> {
  const seen = new Map<string, T>();
  for (let page = 1; page <= max; page++) {
    const { rows, last } = await load(page);
    const before = seen.size;
    for (const row of rows) seen.set(row.id, row);
    if (seen.size === before || (last !== undefined && page >= last)) return [...seen.values()];
  }
  throw tooMany();
}
