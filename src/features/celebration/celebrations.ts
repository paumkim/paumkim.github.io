/**
 * One celebration event, as content/celebrations.json lists it.
 *
 * A celebration is a day of the year, not a date: it repeats every year (a
 * birthday, an anniversary). The ribbon decides the day from the reader's
 * own clock, so this type only says what to show and when. No year and no
 * age: the event is the day.
 */
export interface Celebration {
  /** Stable id for the entry. */
  id: string;
  /** Month of the year, 1-12. */
  month: number;
  /** Day of the month, 1-31; a day the month does not have never matches. */
  day: number;
  /** The line's subject, like "Birthday". */
  title: string;
  /** One short sentence after the title; optional. */
  note?: string;
}

/** The part of a celebration the day check needs. */
export type CalendarDay = Pick<Celebration, 'month' | 'day'>;

/** True when `now` is the celebration's calendar day, in the reader's zone. */
export function isToday(now: Date, event: CalendarDay): boolean {
  return now.getMonth() + 1 === event.month && now.getDate() === event.day;
}
