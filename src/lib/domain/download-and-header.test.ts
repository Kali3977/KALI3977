import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeSafeCsvCell,
  sanitizeHttpHeaderValue,
  TtlResponseCache,
} from './security-hardening';
import {
  serializeReportToCsv,
  serializeReportToPdfBuffer,
  serializeReportToXlsxBuffer,
  type StructuredReportPayload,
} from '../../server/cyber-war-exports';

test('sanitizeHttpHeaderValue converts Unicode copyright/em-dash to valid RFC 7230 ASCII', () => {
  const input = '© 2026 KALI3977™ — Original Challenge Material (Educational Use Only)\r\nX-Injected: bad';
  const out = sanitizeHttpHeaderValue(input);
  assert.equal(out.includes('©'), false);
  assert.equal(out.includes('—'), false);
  assert.equal(out.includes('\r'), false);
  assert.equal(out.includes('\n'), false);
  assert.match(out, /^[\x20-\x7E]+$/);
  assert.ok(out.startsWith('(c) 2026 KALI3977(TM) - Original Challenge Material'));
});

test('TtlResponseCache respects TTL, LRU eviction, and prefix invalidation', () => {
  const cache = new TtlResponseCache<string>(2, 1000);
  cache.set('cw:1:csv', 'a', 1000, 1000);
  cache.set('cw:2:csv', 'b', 1000, 1000);
  assert.equal(cache.get('cw:1:csv', 1500), 'a');
  // Inserting 3rd entry evicts least-recently-used ('cw:2:csv')
  cache.set('ctf:10', 'c', 1000, 1600);
  assert.equal(cache.get('cw:2:csv', 1650), undefined);
  assert.equal(cache.get('cw:1:csv', 1650), 'a');
  // Expired entry returns undefined
  assert.equal(cache.get('cw:1:csv', 2500), undefined);
  // Prefix invalidation clears matching keys only
  cache.set('cw:3:csv', 'x', 5000, 3000);
  cache.set('cw:3:pdf', 'y', 5000, 3000);
  assert.equal(cache.invalidatePrefix('cw:3:'), 2);
  assert.equal(cache.size, 0);
});

test('escapeSafeCsvCell neutralizes spreadsheet formula injection', () => {
  const safe = escapeSafeCsvCell('=HYPERLINK("http://evil.test")');
  assert.ok(safe.includes("'=HYPERLINK"));
});

test('CYBER WAR export serializers produce valid CSV, XLSX (ZIP PK), and PDF (%PDF-) buffers', async () => {
  const payload: StructuredReportPayload = {
    reportType: 'individual_player',
    title: 'CYBER WAR — Registered Solo Participants Roster',
    competitionName: 'CYBER WAR',
    eventCode: 'CW-2026',
    generatedAt: '2026-11-22T00:00:00.000Z',
    columns: ['playerId', 'username', 'currentScore'],
    rows: [
      { playerId: 'CW-P001', username: 'operator_one', currentScore: 450 },
      { playerId: 'CW-P002', username: '=cmd|test', currentScore: 200 },
    ],
    summaryMetrics: { totalRegistrations: 2 },
  };

  const csv = serializeReportToCsv(payload);
  assert.ok(csv.includes('operator_one'));
  assert.ok(csv.includes("'=cmd|test"));

  const xlsxBuf = await serializeReportToXlsxBuffer(payload);
  assert.ok(Buffer.isBuffer(xlsxBuf));
  assert.ok(xlsxBuf.length > 1000, 'XLSX buffer should be non-empty ZIP archive');
  // ZIP magic bytes: PK\x03\x04
  assert.equal(xlsxBuf[0], 0x50);
  assert.equal(xlsxBuf[1], 0x4b);
  assert.equal(xlsxBuf[2], 0x03);
  assert.equal(xlsxBuf[3], 0x04);

  const pdfBuf = await serializeReportToPdfBuffer(payload);
  assert.ok(Buffer.isBuffer(pdfBuf));
  assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
});
