import test from 'node:test';
import assert from 'node:assert/strict';
import { createMotionClock, ease, tween } from '../src/motion.ts';

test('createMotionClock isolates independent instances and notifies subscribers', () => {
  const a = createMotionClock();
  const b = createMotionClock();
  let notifications = 0;
  const unsub = a.subscribe(() => { notifications += 1; });

  a.pause();
  a.setSpeed(0.5);
  assert.equal(a.paused, true);
  assert.equal(a.speed, 0.5);
  assert.equal(b.paused, false);
  assert.equal(b.speed, 1);
  assert.equal(notifications, 2);

  a.replay();
  assert.equal(a.paused, false);
  assert.equal(a.replayId, 1);
  assert.equal(b.replayId, 0);
  unsub();
});

test('tween stops scheduling rAF while paused and clamps large frame deltas', async () => {
  const queue = new Map();
  let nextId = 1;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++;
    queue.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => { queue.delete(id); };

  const flush = (now) => {
    const batch = [...queue.entries()];
    queue.clear();
    for (const [, cb] of batch) cb(now);
  };

  try {
    const clock = createMotionClock();
    const token = { cancelled: false };
    const samples = [];
    const done = tween(200, token, t => samples.push(t), clock);

    flush(0);
    assert.equal(samples.at(-1), 0);

    // Tab switch jump of 5000ms must be clamped to 100ms (t = 0.5, not 1.0).
    flush(5000);
    assert.equal(samples.at(-1), 0.5);

    // Pausing stops scheduling further rAF callbacks until resumed.
    clock.pause();
    flush(5050);
    assert.equal(queue.size, 0);
    assert.equal(samples.at(-1), 0.5);

    clock.resume();
    assert.equal(queue.size, 1);
    flush(6000); // first frame after resume resets `last`, no jump
    assert.equal(samples.at(-1), 0.5);
    flush(6100); // +100ms completes the remaining 100ms
    await done;
    assert.equal(samples.at(-1), 1);
  } finally {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
  }
});

test('easing functions start at 0 and finish at 1', () => {
  for (const fn of [ease.out, ease.inOut, ease.back, ease.linear]) {
    assert.ok(Math.abs(fn(0)) < 1e-9);
    assert.ok(Math.abs(fn(1) - 1) < 1e-9);
  }
});
