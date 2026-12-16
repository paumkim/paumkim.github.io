/** The fields ordering needs: a dated, titled note. */
export interface Dated {
  data: { date: string; title: string };
}

/**
 * Notes newest first, oldest last, ties broken by title so the order is
 * stable no matter how the filesystem enumerates the files. The input
 * array is left untouched.
 */
export function sortNotes<T extends Dated>(notes: T[]): T[] {
  return [...notes].sort(
    (a, b) =>
      b.data.date.localeCompare(a.data.date) || a.data.title.localeCompare(b.data.title),
  );
}
