import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { ADDED_RULES, agentsFor, appNotWorse, decide, median, notWorse, summarize, type Judged, type Scores } from '../src/prose.ts';

const AGENTS = readFileSync(path.join(import.meta.dirname, '..', '..', 'AGENTS.md'), 'utf8');

test('条件 A は記述ルールに 2 行を足し、C は節を除き、B は変えない', () => {
  assert.equal(agentsFor('B', AGENTS), AGENTS);
  const a = agentsFor('A', AGENTS);
  for (const line of ADDED_RULES) assert.ok(a.includes(line));
  assert.ok(a.includes('## 構成'));
  const c = agentsFor('C', AGENTS);
  assert.ok(!c.includes('## 記述ルール'));
  assert.ok(!c.includes('一文は短くします'));
  assert.ok(c.includes('## 構成'));
});

test('記述ルールの節が無い AGENTS.md では止める', () => {
  assert.throws(() => agentsFor('A', '# x\n\n## 構成\n- a\n'), /記述ルール/);
});

test('中央値', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

const all = (value: number): Scores => ({ terms: value, clarity: value, accuracy: value, rules: value });
const runs = (condition: 'A' | 'B' | 'C', values: readonly number[]): Judged[] =>
  values.map((value, index) => ({ task: 't', condition, trial: index + 1, scores: all(value), reason: '' }));

test('1 点以上高く、どの観点も下がらない場合だけ残す', () => {
  assert.deepEqual(
    { ...decide([...runs('A', [4, 4, 4]), ...runs('B', [3, 3, 3]), ...runs('C', [3, 3, 3])]), summaries: undefined },
    { addedRules: true, existingRules: false, summaries: undefined },
  );
  const worse: Judged[] = [
    ...runs('A', [5, 5, 5]).map((each) => ({ ...each, scores: { ...all(5), accuracy: 2 } })),
    ...runs('B', [3, 3, 3]),
    ...runs('C', [1, 1, 1]),
  ];
  const result = decide(worse);
  assert.equal(result.addedRules, false);
  assert.equal(result.existingRules, true);
});

test('採点に失敗した回は数えず、採点が無ければ残さない', () => {
  const failed: Judged[] = [{ task: 't', condition: 'A', trial: 1, scores: null, reason: '' }, ...runs('B', [1])];
  assert.equal(decide(failed).addedRules, false);
});

test('比較では head が 0.5 点以上下がるか、どれかの観点が 1 点以上下がれば不合格', () => {
  const base = summarize(runs('B', [3, 3, 3]), 'B');
  assert.equal(notWorse(summarize(runs('A', [3, 3, 3]), 'A'), base), true);
  assert.equal(notWorse(summarize(runs('A', [2, 2, 2]), 'A'), base), false);
  const oneDrop: Judged[] = runs('A', [4, 4, 4]).map((each) => ({ ...each, scores: { ...all(4), accuracy: 2 } }));
  assert.equal(notWorse(summarize(oneDrop, 'A'), base), false);
  assert.equal(notWorse(summarize([], 'A'), base), false);
});

test('アプリの課題は head の合格数が 2 以上下がれば不合格', () => {
  assert.equal(appNotWorse(2, 2), true);
  assert.equal(appNotWorse(1, 2), true);
  assert.equal(appNotWorse(0, 2), false);
});
