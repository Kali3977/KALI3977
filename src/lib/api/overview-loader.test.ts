import test from 'node:test';
import assert from 'node:assert/strict';
import { formatApiFailureMessage, loadOverviewSingleFlight } from './overview-loader.ts';

test('NET-02: loadOverviewSingleFlight deduplicates concurrent identical /api/overview calls and resets after settle', async () => {
  let invocations = 0;
  let releaseFirst!: () => void;

  const firstFetcher = () => {
    invocations += 1;
    return new Promise<{ ok: boolean }>((resolve) => {
      releaseFirst = () => resolve({ ok: true });
    });
  };

  const p1 = loadOverviewSingleFlight('guest', firstFetcher);
  const p2 = loadOverviewSingleFlight('guest', firstFetcher);
  assert.equal(p1, p2);
  assert.equal(invocations, 1);

  releaseFirst();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, { ok: true });
  assert.deepEqual(r2, { ok: true });

  // After completion, retry issues a fresh call cleanly
  const p3 = loadOverviewSingleFlight('guest', async () => {
    invocations += 1;
    return { ok: true };
  });
  await p3;
  assert.equal(invocations, 2);
});

test('NET-02: loadOverviewSingleFlight clears failed in-flight lock so Retry succeeds', async () => {
  let attempt = 0;
  await assert.rejects(
    loadOverviewSingleFlight('retry-key', async () => {
      attempt += 1;
      throw new Error('Service temporarily unavailable');
    }),
    /Service temporarily unavailable/,
  );

  const recovered = await loadOverviewSingleFlight('retry-key', async () => {
    attempt += 1;
    return { recovered: true };
  });
  assert.deepEqual(recovered, { recovered: true });
  assert.equal(attempt, 2);
  assert.equal(
    formatApiFailureMessage(new Error('HTTP 503'), 'Fallback error'),
    'HTTP 503',
  );
});
