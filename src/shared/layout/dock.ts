/**
 * How tall the Content dock stands, in CSS pixels.
 *
 * The dock is the fixed paper band that hides page content under the Prompt
 * bar. The band hugs the bar: it reaches from the viewport bottom to just
 * above the bar's top edge, so while the bar is idle the page keeps nearly
 * all of its readable area, and while a conversation is open the band grows
 * with the transcript instead of letting text peek through beside it.
 */

/**
 * The soft edge above the bar, in CSS pixels: the band runs fully opaque up
 * to this height and fades to nothing over it. The fade has to finish above
 * the bar's own top edge, or half-faded text would show beside an open
 * transcript; it also has to be short enough to keep the page readable down
 * to the bar. 1rem matches `--content-dock-feather`.
 */
export const DOCK_FEATHER = 16;

/**
 * The dock height, in CSS pixels: from the viewport bottom up to `feather`
 * pixels above the bar's top edge, where the soft fade ends. Measurements that make no sense (no layout, an
 * unmeasured bar, a bar taller than the screen) fall back to the full
 * viewport height, which is the safe case: content is never left visible
 * behind a bar.
 */
export function dockHeight(
  barTop: number,
  viewportHeight: number,
  feather = DOCK_FEATHER,
): number {
  const viewport =
    Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 0;
  const top = Number.isFinite(barTop) ? barTop : 0;
  if (viewport === 0) return 0;
  const height = viewport - top + feather;
  return Math.round(Math.min(Math.max(height, 0), viewport));
}
