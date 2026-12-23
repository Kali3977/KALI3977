import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BEGINNER_PROGRESSION_STEPS,
  CYBER_GLOSSARY,
  findGlossaryEntry,
} from './cyber-glossary';

describe('cyber-glossary', () => {
  it('defines plain-English entries for core beginner terms', () => {
    const ids = CYBER_GLOSSARY.map((e) => e.id);
    assert.ok(ids.includes('ctf'));
    assert.ok(ids.includes('flag'));
    assert.ok(ids.includes('terminal'));
    assert.ok(ids.includes('linux'));
    assert.ok(ids.includes('dynamic-instance'));
  });

  it('looks up terms case-insensitively by id or label', () => {
    const byId = findGlossaryEntry('dynamic-instance');
    const byLabel = findGlossaryEntry('CTF');
    assert.equal(byId?.term, 'Dynamic Instance');
    assert.equal(byLabel?.id, 'ctf');
    assert.equal(findGlossaryEntry('nonexistent-term'), undefined);
  });

  it('provides exactly 6 sequential beginner progression steps', () => {
    assert.equal(BEGINNER_PROGRESSION_STEPS.length, 6);
    assert.deepEqual(
      BEGINNER_PROGRESSION_STEPS.map((s) => s.number),
      ['01', '02', '03', '04', '05', '06'],
    );
  });
});
