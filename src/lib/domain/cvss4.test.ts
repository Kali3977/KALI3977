import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCvss4,
  evaluateCvss4Vector,
  formatCvss4Vector,
  parseCvss4Vector,
  severityFromCvss4Score,
  suggestedPointsForSeverity,
} from './cvss4';

test('CVSS 4.0 returns 0.0 None when all impact metrics are None', () => {
  const res = calculateCvss4({
    AV: 'N',
    AC: 'L',
    AT: 'N',
    PR: 'N',
    UI: 'N',
    VC: 'N',
    VI: 'N',
    VA: 'N',
    SC: 'N',
    SI: 'N',
    SA: 'N',
  });
  assert.equal(res.score, 0);
  assert.equal(res.scoreTenths, 0);
  assert.equal(res.severity, 'None');
});

test('CVSS 4.0 scores worst-case Critical vector as 10.0 Critical', () => {
  const vec = 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H';
  const res = evaluateCvss4Vector(vec);
  assert.ok(res);
  assert.equal(res.score, 10.0);
  assert.equal(res.severity, 'Critical');
  assert.equal(res.vector, vec);
});

test('CVSS 4.0 differentiates Low, Medium, High, and Critical findings', () => {
  const low = evaluateCvss4Vector('CVSS:4.0/AV:P/AC:H/AT:P/PR:H/UI:A/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N');
  const med = evaluateCvss4Vector('CVSS:4.0/AV:N/AC:H/AT:P/PR:L/UI:P/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N');
  const high = evaluateCvss4Vector('CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N');
  assert.ok(low && med && high);
  assert.equal(low.severity, 'Low');
  assert.equal(med.severity, 'Medium');
  assert.equal(high.severity, 'High');
  assert.ok(low.score < med.score && med.score < high.score);
});

test('parseCvss4Vector rejects malformed or incomplete vectors', () => {
  assert.equal(parseCvss4Vector('CVSS:3.1/AV:N/AC:L'), null);
  assert.equal(parseCvss4Vector('CVSS:4.0/AV:Z/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N'), null);
  assert.equal(parseCvss4Vector('not-a-vector'), null);
});

test('formatCvss4Vector round-trips with parseCvss4Vector', () => {
  const input = 'CVSS:4.0/AV:A/AC:H/AT:P/PR:L/UI:P/VC:H/VI:L/VA:N/SC:L/SI:N/SA:N';
  const parsed = parseCvss4Vector(input);
  assert.ok(parsed);
  assert.equal(formatCvss4Vector(parsed), input);
});

test('severity thresholds and suggested points map cleanly', () => {
  assert.equal(severityFromCvss4Score(0), 'None');
  assert.equal(severityFromCvss4Score(3.9), 'Low');
  assert.equal(severityFromCvss4Score(6.9), 'Medium');
  assert.equal(severityFromCvss4Score(8.9), 'High');
  assert.equal(severityFromCvss4Score(9.0), 'Critical');
  assert.equal(suggestedPointsForSeverity('Critical'), 500);
  assert.equal(suggestedPointsForSeverity('Low'), 100);
});
