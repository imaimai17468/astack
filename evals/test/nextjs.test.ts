import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { adaptRule, passes, table, transcriptText, verdict, type Outcome } from '../src/nextjs.ts';

const APP = readFileSync(path.join(import.meta.dirname, '..', '..', 'template', 'atemplate', 'rules', 'app.md'), 'utf8');

test('ルールの paths と本文の src/app を app に書き換える', () => {
  const adapted = adaptRule(APP);
  assert.match(adapted, /paths:\n {2}- "app\/\*\*"/);
  assert.ok(!adapted.includes('src/app'));
});

test('paths の frontmatter が無いルールでは止める', () => {
  assert.throws(() => adaptRule('# src/app\n本文\n'), /paths/);
  assert.throws(() => adaptRule('---\nname: x\npaths:\n  - "lib/**"\n---\n本文\n'), /src\/app/);
});

const outcome = (condition: 'none' | 'rules', pass: boolean, task = 't'): Outcome => ({ task, condition, trial: 1, pass, failed: [], total: 1, exit: 0, seconds: 1 });

test('合格数の差が 2 以上で判定する', () => {
  const none = [outcome('none', true), outcome('none', false), outcome('none', false)];
  assert.equal(verdict([...none, outcome('rules', true), outcome('rules', true), outcome('rules', true)]), 'effective');
  assert.equal(verdict([...none, outcome('rules', true), outcome('rules', true), outcome('rules', false)]), 'no-difference');
  assert.equal(verdict([outcome('none', true), outcome('none', true), outcome('rules', false), outcome('rules', false)]), 'review');
  assert.throws(() => verdict([]), /結果が無い/);
});

test('課題ごとと合計の合格数を表にする', () => {
  const outcomes = [outcome('none', true, 'a'), outcome('rules', false, 'a'), outcome('rules', true, 'b')];
  assert.equal(passes(outcomes, 'rules'), 1);
  assert.equal(table(outcomes), '| 課題 | none | rules |\n| -- | -- | -- |\n| a | 1/1 | 0/1 |\n| b | 0/0 | 1/1 |\n| 計 | 1/1 | 1/2 |');
});

test('stream-json からツールの呼び出しを含む transcript と費用を取り出す', () => {
  const stream = [
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: '調べる' }, { type: 'tool_use', name: 'Bash', input: { command: 'ls' } }] } }),
    'not json',
    JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'app' }] } }),
    JSON.stringify({ type: 'result', result: '完了', total_cost_usd: 0.5 }),
  ].join('\n');
  const { text, cost } = transcriptText(stream);
  assert.equal(cost, 0.5);
  assert.match(text, /\[tool_use Bash\] \{"command":"ls"\}/);
  assert.match(text, /\[tool_result\] app/);
  assert.match(text, /\[result\] 完了/);
});
