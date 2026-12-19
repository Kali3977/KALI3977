import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { createCtfGuideRouter } from './ctf-guide-routes';
import { createCtfEcosystemRouter } from './ctf-ecosystem-routes';

async function withTestServer(app: express.Express, run: (baseUrl: string) => Promise<void>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    await run(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
}

test('independent CTF Guide & Ecosystem routers mount cleanly and enforce auth guards', async () => {
  const app = express();
  app.use(express.json());
  const noopAudit = async () => {};
  const noopAch = async () => {};
  app.use('/api', createCtfGuideRouter({ recordAuditLog: noopAudit }));
  app.use('/api', createCtfEcosystemRouter({ recordAuditLog: noopAudit, grantAchievementIfMissing: noopAch }));

  await withTestServer(app, async (base) => {
    const askRes = await fetch(`${base}/api/ctf-guide/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: 1, question: 'hello' }),
    });
    assert.equal(askRes.status, 401);

    const hintRes = await fetch(`${base}/api/ctf-guide/challenges/1/hint/1`);
    assert.equal(hintRes.status, 401);

    const adminCfgRes = await fetch(`${base}/api/admin/ctf-guide/config`);
    assert.equal(adminCfgRes.status, 401);

    const adminBenchRes = await fetch(`${base}/api/admin/ctf-ecosystem/overview`);
    assert.equal(adminBenchRes.status, 401);

    const instRes = await fetch(`${base}/api/ctf/1/instance`, { method: 'POST' });
    assert.equal(instRes.status, 401);

    const stageRes = await fetch(`${base}/api/ctf/1/stages/stage-1-actor/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submission: 'svc_test' }),
    });
    assert.equal(stageRes.status, 401);

    const masteryRes = await fetch(`${base}/api/ctf/1/mastery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: { q1: 'test' } }),
    });
    assert.equal(masteryRes.status, 401);
  });
});
