/**
 * Calendar date helpers shared by the About feature and the Prompt bar.
 *
 * Both need the same arithmetic: the About page derives the age from the
 * Personal record, and the Prompt bar recites it when the reader asks. One
 * implementation keeps the two from disagreeing. Pure functions over a Date,
 * so the tests pin the birthday boundary exactly.
 */

const splitDate = (date: string): [number, number, number] => {
  const [year, month, day] = date.split('-').map(Number);
  return [year, month, day];
};

/** Whole years from the birth date to `on`, by calendar date. */
export function ageOn(bornOn: string, on: Date): number {
  const [year, month, day] = splitDate(bornOn);
  const age = on.getFullYear() - year;
  const beforeBirthday =
    on.getMonth() + 1 < month ||
    (on.getMonth() + 1 === month && on.getDate() < day);
  return beforeBirthday ? age - 1 : age;
}

/** "December 20, 1995" for a YYYY-MM-DD string, with no timezone shift. */
export function formatBirthday(bornOn: string): string {
  const [year, month, day] = splitDate(bornOn);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
