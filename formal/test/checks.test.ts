import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { discoverModelChecks, invariantsOf, parseExpectation } from '../src/checks.ts';

const MODELS = path.resolve(import.meta.dirname, '../models');
const checks = discoverModelChecks(MODELS);

test('期待の行を読む。読めない行は止める', () => {
  assert.deepEqual(parseExpectation('\\* atemplate-formal: expect=pass\n', 'a.cfg'), { result: 'pass' });
  assert.deepEqual(parseExpectation('\\* atemplate-formal: expect=violation invariant=X kind=broken\n', 'a.cfg'), { result: 'violation', invariant: 'X', kind: 'broken' });
  assert.throws(() => parseExpectation('SPECIFICATION Spec\n', 'a.cfg'), /expect=/);
  assert.throws(() => parseExpectation('\\* atemplate-formal: expect=violation kind=broken\n', 'a.cfg'), /読めない/);
});

test('どのモデルにも通る cfg がある', () => {
  const models = new Set(checks.map((check) => check.model));
  for (const model of models) {
    assert.ok(checks.some((check) => check.model === model && check.expect.result === 'pass'), `${path.basename(model)} に通る cfg が無い`);
  }
});

test('通る cfg が確かめる性質にはそれぞれ破れる壊した版がある', () => {
  for (const check of checks.filter((each) => each.expect.result === 'pass')) {
    for (const invariant of invariantsOf(readFileSync(check.config, 'utf8'))) {
      if (invariant === 'TypeOK') continue;
      const broken = checks.some((other) => other.model === check.model && other.expect.result === 'violation'
        && other.expect.kind === 'broken' && other.expect.invariant === invariant);
      assert.ok(broken, `${check.id} の ${invariant} に壊した版が無い`);
    }
  }
});

test('違反を期待する cfg はその不変条件だけを確かめる', () => {
  for (const check of checks) {
    if (check.expect.result !== 'violation') continue;
    assert.deepEqual(invariantsOf(readFileSync(check.config, 'utf8')), [check.expect.invariant], check.id);
  }
});
