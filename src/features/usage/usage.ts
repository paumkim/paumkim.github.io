/**
 * Public per-project usage snapshots from content/usage.json.
 *
 * The JSON object is keyed by project slug. Each value contains an `opencode`
 * object: `tokens` is the total token count reported by OpenCode and `costUsd`
 * is its reported cost in USD. Either field may be omitted or null when the
 * value is unavailable; an unavailable value is not zero.
 */
export interface OpenCodeUsage {
  tokens?: number | null;
  costUsd?: number | null;
}

export type UsageSnapshots = Readonly<Record<string, OpenCodeUsage>>;

/** Return a snapshot only for a public project with a matching slug. */
export function usageForProject(
  snapshots: UsageSnapshots | undefined,
  slug: string,
  isPublic: boolean,
): OpenCodeUsage | undefined {
  if (!isPublic) return undefined;
  return snapshots?.[slug];
}

function formatTokens(tokens: number): string {
  return new Intl.NumberFormat('en-US').format(tokens);
}

function formatCost(costUsd: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(costUsd);
}

/** Format a snapshot without presenting an unavailable value as a measurement. */
export function usageText(usage: OpenCodeUsage): string {
  const tokens = usage.tokens == null ? 'unavailable' : formatTokens(usage.tokens);
  const cost = usage.costUsd == null ? 'unavailable' : formatCost(usage.costUsd);
  return `Tokens: ${tokens} · OpenCode cost: ${cost}`;
}
