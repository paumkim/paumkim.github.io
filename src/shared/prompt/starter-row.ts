/**
 * Mouse-wheel scrolling for the starter row.
 *
 * The starters are one line that scrolls sideways, so a plain vertical wheel
 * over them should move the row horizontally instead of doing nothing. The
 * decision is a pure function so the edge cases are testable:
 *
 * - a real horizontal gesture (trackpad swipe, shift+wheel) is left alone;
 * - a vertical wheel is turned into horizontal scroll while the row can move;
 * - at either edge the wheel is still consumed: the page under the row does
 *   not jump while the reader is aiming at the starters;
 * - line and page deltas are converted to pixels.
 */

export interface WheelLike {
  deltaX: number;
  deltaY: number;
  /** 0 pixels, 1 lines, 2 pages, as the DOM defines it. */
  deltaMode?: number;
  shiftKey?: boolean;
}

export interface ScrollState {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}

export interface WheelResult {
  /** Where scrollLeft should end up. */
  left: number;
  /** True when the wheel should be consumed instead of scrolling the page. */
  prevent: boolean;
}

/** One wheel event over the starter row: how far to scroll and whether to consume it. */
export function wheelScroll(event: WheelLike, state: ScrollState): WheelResult {
  const keep = { left: state.scrollLeft, prevent: false };

  // A real horizontal gesture is already the scroll the row wants.
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey) return keep;

  const max = Math.max(0, state.scrollWidth - state.clientWidth);
  if (max === 0) return keep;

  const scale =
    event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? state.clientWidth : 1;
  const left = Math.min(max, Math.max(0, state.scrollLeft + event.deltaY * scale));

  // At an edge there is nowhere to go, but the wheel was aimed here: consume
  // it so the page does not scroll underneath.
  if (left === state.scrollLeft) return { ...keep, prevent: true };
  return { left, prevent: true };
}
