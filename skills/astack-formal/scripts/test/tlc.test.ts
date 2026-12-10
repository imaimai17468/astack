import assert from 'node:assert/strict';
import { test } from 'node:test';

import { judge } from '../src/checks.ts';
import { EXIT, parseTlc } from '../src/tlc.ts';
import { javaMajor } from '../src/tools.ts';

const PASS = [
  'Progress(10) at 2026-12-10: 2,529,606 states generated, 721,879 distinct states found, 302,637 states left on queue.',
  'Model checking completed. No error has been found.',
  '69,057,729 states generated, 11,125,913 distinct states found, 0 states left on queue.',
].join('\n');

const VIOLATION = [
  'Error: Invariant NoDoubleApply is violated.',
  'Error: The behavior up to this point is:',
  'State 1: <Initial predicate>',
  '/\\ applied = 0',
  'State 2: <WriteRow line 1>',
  '/\\ applied = 2',
  '553 distinct states found',
].join('\n');

test('通った出力を読む。状態の数は最後の行から読んで桁区切りを外す', () => {
  const result = parseTlc(PASS, EXIT.success);
  assert.equal(result.outcome, 'pass');
  assert.equal(result.distinctStates, 11125913);
});

test('破れた不変条件の名前と反例を読む', () => {
  const result = parseTlc(VIOLATION, EXIT.safety);
  assert.equal(result.outcome, 'violation');
  assert.equal(result.invariant, 'NoDoubleApply');
  assert.match(result.trace, /^State 1:/);
});

test('構文の誤りは通過とも違反とも読まない', () => {
  const result = parseTlc('Error: Parsing or semantic analysis failed.', 150);
  assert.equal(result.outcome, 'error');
  // 終了コードが 0 でも完了の行が無ければ通過にしない。
  assert.equal(parseTlc('', EXIT.success).outcome, 'error');
});

test('期待と結果を比べる', () => {
  const broken = { result: 'violation', invariant: 'NoDoubleApply', kind: 'broken' } as const;
  assert.equal(judge(broken, { outcome: 'violation', invariant: 'NoDoubleApply' }), null);
  assert.match(judge(broken, { outcome: 'violation', invariant: 'NoLostUpdate' }) ?? '', /NoLostUpdate が破れた/);
  assert.match(judge(broken, { outcome: 'pass', invariant: null }) ?? '', /通った/);
  assert.match(judge({ result: 'pass' }, { outcome: 'error', invariant: null }) ?? '', /誤り/);
  assert.equal(judge({ result: 'pass' }, { outcome: 'pass', invariant: null }), null);
});

test('java -version の主版を読む', () => {
  assert.equal(javaMajor('openjdk version "21.0.13" 2025-10-21 LTS'), 21);
  assert.equal(javaMajor('java version "1.8.0_402"'), 8);
  assert.equal(javaMajor('The operation couldn’t be completed. Unable to locate a Java Runtime.'), null);
});
