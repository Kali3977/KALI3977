import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import {
  serializeReportToCsv,
  serializeReportToPdfBuffer,
  serializeReportToXlsxBuffer,
  type StructuredReportPayload,
} from './cyber-war-exports';
import {
  aggregateParticipantScores,
  rankSoloParticipants,
  sanitizeSoloLeaderboard,
} from '../lib/domain/cyber-war-scoring';
import { validateImportedChallengeManifest } from '../lib/domain/cyber-war-challenges';

test('CYBER WAR exports produce genuine CSV, Excel (.xlsx), and PDF binary payloads', async () => {
  const sampleReport: StructuredReportPayload = {
    reportType: 'full_competition',
    title: 'CYBER WAR Official Standings Report',
    competitionName: 'CYBER WAR',
    eventCode: 'EVT-CW-2026',
    generatedAt: '2026-11-22T18:00:00.000Z',
    columns: ['rank', 'playerId', 'username', 'score', 'solvedCount'],
    rows: [
      { rank: 1, playerId: 'CW-2026-0001', username: 'operator_one', score: 1250, solvedCount: 4 },
      { rank: 2, playerId: 'CW-2026-0002', username: 'operator_two', score: 950, solvedCount: 3 },
    ],
    summaryMetrics: {
      registeredParticipants: 100,
      challengesCount: 6,
      openIncidents: 0,
    },
  };

  const csv = serializeReportToCsv(sampleReport);
  assert.ok(csv.includes('CYBER WAR Official Standings Report'));
  assert.ok(csv.includes('"operator_one"'));

  const xlsxBuf = await serializeReportToXlsxBuffer(sampleReport);
  assert.ok(xlsxBuf.length > 500);
  // Real XLSX workbook loads back cleanly in ExcelJS
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxBuf as any);
  const sheet = wb.getWorksheet('Data');
  assert.ok(sheet);
  assert.equal(sheet.getRow(2).getCell(3).value, 'operator_one');

  const pdfBuf = await serializeReportToPdfBuffer(sampleReport);
  assert.ok(pdfBuf.subarray(0, 5).toString('utf8') === '%PDF-');
  assert.ok(pdfBuf.length > 800);
});

test('CYBER WAR ~100-participant solo leaderboard & Top-10 privacy enforcement stress check', () => {
  const start = new Date('2026-11-22T09:00:00Z');
  const participants = Array.from({ length: 105 }, (_, i) => ({
    userId: i + 1,
    playerId: `CW-2026-${String(i + 1).padStart(4, '0')}`,
    username: `cyber_solo_${String(i + 1).padStart(3, '0')}`,
    registrationStatus: 'registered',
    registeredAt: start,
  }));

  const events = participants.map((p, idx) => ({
    id: idx + 1,
    userId: p.userId,
    challengeId: (idx % 3) + 1,
    objectiveId: null,
    eventType: 'solve',
    pointsDelta: 1500 - idx * 10,
    createdAt: new Date(start.getTime() + (idx + 1) * 1000),
  }));

  const challengesById = new Map([
    [1, { id: 1, cyberWarDifficulty: 'Initiate', isAdvanced: false, isTieBreaker: false }],
    [2, { id: 2, cyberWarDifficulty: 'Operator', isAdvanced: false, isTieBreaker: false }],
    [3, { id: 3, cyberWarDifficulty: 'Elite', isAdvanced: true, isTieBreaker: true }],
  ]);

  const agg = aggregateParticipantScores({
    participants,
    events,
    challengesById,
    tieBreakChallengeId: 3,
  });
  const ranked = rankSoloParticipants(agg);
  assert.equal(ranked.length, 105);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].score, 1500);
  assert.equal(ranked[104].rank, 105);

  // Viewer at rank 42 sees Top 10 scores + self rank 42 score, while rank 11..41 & 43..105 stay hidden
  const sanitized = sanitizeSoloLeaderboard({
    ranked,
    viewerUserId: 42,
    viewerIsSuperAdmin: false,
  });
  assert.equal(sanitized[9].score !== null, true); // rank 10
  assert.equal(sanitized[10].score, null); // rank 11 hidden
  assert.equal(sanitized[41].rank, 42);
  assert.equal(sanitized[41].isSelf, true);
  assert.equal(sanitized[41].score !== null, true);
  assert.equal(sanitized[42].score, null); // rank 43 hidden
  // Ensure no email/PII keys leak into public leaderboard objects
  assert.equal('email' in sanitized[0], false);
  assert.equal('displayName' in sanitized[0], false);
});

test('CYBER WAR ZIP challenge package extracts challenge.json + artifact and validates cleanly', async () => {
  const zip = new JSZip();
  zip.file(
    'challenge.json',
    JSON.stringify({
      title: 'TLS ALPN Protocol Downgrade Check',
      description: 'Inspect the captured TLS ClientHello ALPN list and verify server protocol negotiation.',
      category: 'Network & Packet Analysis',
      cyberWarDifficulty: 'Specialist',
      pool: 'Standard',
      basePoints: 350,
      flag: 'KALI3977{ALPN_DOWNGRADE_VERIFIED}',
      hints: ['Inspect ClientHello extension bytes'],
      referenceWalkthrough: 'Locate h2/http1.1 ALPN mismatch in handshake dump.',
    }),
  );
  zip.file('tls-handshake.txt', 'ClientHello ALPN=["http/1.1"] ServerHello=rejected');

  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const loaded = await JSZip.loadAsync(buf);
  const manifest = JSON.parse(await loaded.file('challenge.json')!.async('string'));
  const artifact = await loaded.file('tls-handshake.txt')!.async('string');

  const res = validateImportedChallengeManifest(manifest, {
    name: 'tls-handshake.txt',
    content: artifact,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.attachmentName, 'tls-handshake.txt');
    assert.equal(res.value.basePoints, 350);
  }
});

test('CYBER WAR Express routers register persistent session recovery and Super Admin schedule endpoints', async () => {
  const { createCyberWarAdminRouter, createCyberWarRouter } = await import('./cyber-war-routes');
  const participantRouter = createCyberWarRouter();
  const adminRouter = createCyberWarAdminRouter();

  const participantPaths = participantRouter.stack
    .filter((layer: any) => layer.route)
    .map((layer: any) => `${Object.keys(layer.route.methods).join(',').toUpperCase()} ${layer.route.path}`);

  const adminPaths = adminRouter.stack
    .filter((layer: any) => layer.route)
    .map((layer: any) => `${Object.keys(layer.route.methods).join(',').toUpperCase()} ${layer.route.path}`);

  assert.ok(participantPaths.includes('GET /events/:id/session-state'));
  assert.ok(participantPaths.includes('PUT /events/:id/challenges/:chId/progress'));
  assert.ok(participantPaths.includes('POST /events/:id/register'));
  assert.ok(participantPaths.includes('POST /events/:id/accept-rules'));
  assert.ok(participantPaths.includes('POST /events/:id/challenges/:chId/submit'));

  assert.ok(adminPaths.includes('GET /events/:id/schedule-history'));
  assert.ok(adminPaths.includes('POST /events/:id/schedule'));
  assert.ok(adminPaths.includes('POST /events/:id/registration-control'));
  assert.ok(adminPaths.includes('GET /events/:id/registrations/export'));
  assert.ok(adminPaths.includes('PATCH /events/:id'));
  assert.ok(adminPaths.includes('POST /staff/assign'));
});

test('Main API router registers POST /auth/logout for session revocation', async () => {
  const { createApiRouter } = await import('./routes');
  const apiRouter = createApiRouter();
  const apiPaths = apiRouter.stack
    .filter((layer: any) => layer.route)
    .map((layer: any) => `${Object.keys(layer.route.methods).join(',').toUpperCase()} ${layer.route.path}`);
  assert.ok(apiPaths.includes('POST /auth/logout'));
});


