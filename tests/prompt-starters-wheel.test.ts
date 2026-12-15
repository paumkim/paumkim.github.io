import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wheelScroll } from '../src/shared/prompt/starter-row.ts';

// The starter row scrolls sideways, so a mouse wheel over it should move it.
// These tests pin the boundaries: horizontal gestures are left alone, the
// wheel is consumed while it is aimed at the row (even at an edge), and
// nothing moves when nothing overflows.

const overflowing = { scrollLeft: 40, scrollWidth: 400, clientWidth: 200 };

test('a vertical wheel scrolls the row sideways', () => {
  const result = wheelScroll({ deltaX: 0, deltaY: 30 }, overflowing);
  assert.deepEqual(result, { left: 70, prevent: true });
});

test('a wheel at either edge is consumed instead of scrolling the page', () => {
  assert.deepEqual(wheelScroll({ deltaX: 0, deltaY: 30 }, { ...overflowing, scrollLeft: 200 }), {
    left: 200,
    prevent: true,
  });
  assert.deepEqual(wheelScroll({ deltaX: 0, deltaY: -30 }, { ...overflowing, scrollLeft: 0 }), {
    left: 0,
    prevent: true,
  });
});

test('scrolling clamps to the row instead of overshooting', () => {
  const result = wheelScroll({ deltaX: 0, deltaY: 500 }, overflowing);
  assert.deepEqual(result, { left: 200, prevent: true });
});

test('a horizontal gesture or shift+wheel is left alone', () => {
  const swipe = { scrollLeft: 40, scrollWidth: 400, clientWidth: 200 };
  assert.deepEqual(wheelScroll({ deltaX: 30, deltaY: 10 }, swipe), {
    left: 40,
    prevent: false,
  });
  assert.deepEqual(wheelScroll({ deltaX: 0, deltaY: 30, shiftKey: true }, swipe), {
    left: 40,
    prevent: false,
  });
});

test('line and page deltas are converted to pixels', () => {
  assert.equal(wheelScroll({ deltaX: 0, deltaY: 3, deltaMode: 1 }, overflowing).left, 88);
  assert.equal(wheelScroll({ deltaX: 0, deltaY: 1, deltaMode: 2 }, overflowing).left, 200);
});

test('a row that fits does nothing', () => {
  const fits = { scrollLeft: 0, scrollWidth: 200, clientWidth: 200 };
  assert.deepEqual(wheelScroll({ deltaX: 0, deltaY: 30 }, fits), { left: 0, prevent: false });
});
