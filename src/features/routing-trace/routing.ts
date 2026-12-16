/**
 * The routing demo's illustrative traces.
 *
 * Pure data, rendered locally in the browser: no API call and no model runs.
 * Each entry shows how a task would be routed — a deterministic script, a
 * small local model, or escalation — with the loop guard that caps retries.
 */
export type RoutingRoute = {
  id: 'parse-json' | 'classify-intent' | 'summarize-diff';
  label: string;
  route: string;
  cost: string;
  latency: string;
  guard: string;
  lines: string[];
};

export const ROUTING_ROUTES: readonly RoutingRoute[] = [
  {
    id: 'parse-json',
    label: 'Parse JSON',
    route: 'Local script (deterministic parser)',
    cost: '$0.00',
    latency: '~1 ms',
    guard: 'Loop guard: pass · 0 retries',
    lines: [
      'Task: validate & fix nested JSON structure',
      'A schema check decides pass or fail before any model is called.',
      'Only malformed input escalates — with the parser error attached.',
    ],
  },
  {
    id: 'classify-intent',
    label: 'Classify intent',
    route: 'Local script (rules)',
    cost: '$0.00',
    latency: '~1 ms',
    guard: 'Loop guard: pass · 1 retry max',
    lines: [
      'Task: route a support message by intent',
      'Keyword and shape rules cover the known intents instantly.',
      'Ambiguous messages escalate to a small model — never straight to the frontier tier.',
    ],
  },
  {
    id: 'summarize-diff',
    label: 'Summarize diff',
    route: 'Small local model',
    cost: 'low · capped',
    latency: '~1 s',
    guard: 'Loop guard: pass · stop after 3 attempts',
    lines: [
      'Task: summarize a code diff',
      'Judgment, not parsing — a small model drafts, a script checks length and format.',
      'If generation stalls, the guard stops the loop and reports instead of retrying forever.',
    ],
  },
];

/** The route for `id`, or the first route when the id is unknown. */
export function routeFor(id: string): RoutingRoute {
  return ROUTING_ROUTES.find((route) => route.id === id) ?? ROUTING_ROUTES[0];
}
