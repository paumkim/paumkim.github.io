/**
 * Link classification for the site's link styles.
 *
 * An external link points at another site: any absolute http(s) URL. The
 * site's own origin does not matter for the decision, because a link to this
 * site is written with href() as a relative path, never as a full URL.
 * mailto: links are not external: they open the reader's mail app, not a site.
 */
export function isExternalLink(url: string | undefined): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}
