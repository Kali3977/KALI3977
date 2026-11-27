import test from 'node:test';
import assert from 'node:assert/strict';
import { isTransientDbError, withDbRetry } from './index';

test('isTransientDbError detects Cloud SQL scale-to-zero and network socket drops', () => {
  assert.equal(isTransientDbError(new Error('Connection terminated unexpectedly')), true);
  assert.equal(isTransientDbError(new Error('read ECONNRESET')), true);
  assert.equal(isTransientDbError({ code: '57P01', message: 'terminating connection' }), true);
  assert.equal(isTransientDbError({ code: '57P03', message: 'the database system is starting up' }), true);
  assert.equal(isTransientDbError({ code: '08006', message: 'connection failure' }), true);

  // Wrapped DrizzleQueryError shape
  const drizzleWrapped = {
    name: 'DrizzleQueryError',
    message: 'Failed query: select "value_json" from "platform_settings"',
    cause: new Error('Connection terminated unexpectedly'),
  };
  assert.equal(isTransientDbError(drizzleWrapped), true);
});

test('isTransientDbError rejects deterministic SQL schema or constraint errors', () => {
  assert.equal(isTransientDbError({ code: '23505', message: 'duplicate key value violates unique constraint' }), false);
  assert.equal(isTransientDbError({ code: '42601', message: 'syntax error at or near' }), false);
  assert.equal(isTransientDbError(new Error('invalid input syntax for type integer')), false);
  assert.equal(isTransientDbError(null), false);
});

test('withDbRetry recovers after transient failures and returns result', async () => {
  let attempts = 0;
  const result = await withDbRetry(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw {
          message: 'Failed query: SELECT pg_try_advisory_lock($1)',
          cause: new Error('Connection terminated unexpectedly'),
        };
      }
      return 'connected';
    },
    { maxAttempts: 4, baseDelayMs: 50, label: 'unit-test-recovery' },
  );

  assert.equal(result, 'connected');
  assert.equal(attempts, 3);
});

test('withDbRetry fails immediately on non-transient SQL errors without retrying', async () => {
  let attempts = 0;
  await assert.rejects(
    async () =>
      withDbRetry(
        async () => {
          attempts += 1;
          throw { code: '23505', message: 'duplicate key' };
        },
        { maxAttempts: 4, baseDelayMs: 50, label: 'unit-test-no-retry' },
      ),
    (err: unknown) => Boolean(err && (err as { code?: string }).code === '23505'),
  );
  assert.equal(attempts, 1);
});
