import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ROUTING_ROUTES,
  routeFor,
} from '../src/features/routing-trace/routing.ts';

// The routing demo is illustrative: script routes cost nothing, judgment
// goes to a small or frontier model, and every trace names its loop guard.

test('parse-json routes to a local script at no cost', () => {
  const route = routeFor('parse-json');
  assert.match(route.route, /Local script/);
  assert.equal(route.cost, '$0.00');
});

test('summarize-diff names the three-attempt guard', () => {
  assert.match(routeFor('summarize-diff').guard, /3 attempts/);
});

test('an unknown id falls back to the first route', () => {
  assert.equal(routeFor('nope'), ROUTING_ROUTES[0]);
  assert.equal(routeFor('nope').id, 'parse-json');
});

test('frontier review is capped and all routing tiers are represented', () => {
  const frontier = routeFor('review-ambiguous');
  assert.match(frontier.route, /Frontier model/);
  assert.match(frontier.cost, /capped/);
  assert.match(frontier.guard, /Loop guard/);
  assert.match(frontier.guard, /2 reviews/);
  assert.ok(ROUTING_ROUTES.some((route) => /Local script/.test(route.route)));
  assert.ok(ROUTING_ROUTES.some((route) => /Small local model/.test(route.route)));
});

test('the task labels are unique', () => {
  assert.equal(ROUTING_ROUTES.length, 4);
  assert.equal(new Set(ROUTING_ROUTES.map((route) => route.label)).size, 4);
});

test('the demo labels itself simulated and calls nothing', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const component = read('../src/features/routing-trace/RoutingTrace.astro');
  const data = read('../src/features/routing-trace/routing.ts');
  assert.match(component, /Interactive demo/);
  assert.match(component, /no API call/);
  for (const source of [component, data]) {
    assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|https?:\/\//);
  }
});
