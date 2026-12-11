import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { gradingPort, median, overBudget, safeGrade, stats, stopLeftovers, usage, type Outcome } from '../src/run.ts';
import type { TASKS } from '../src/tasks.ts';

test('採点の途中で例外が出たら止めずに不合格にする', async () => {
  const task = {
    id: 'x',
    prompt: '',
    apply: () => {},
    grade: () => {
      throw new Error('http://127.0.0.1:3600/ が使える状態にならなかった');
    },
  } as unknown as (typeof TASKS)[number];
  const graded = await safeGrade(task, mkdtempSync(path.join(tmpdir(), 'app-')), 'HEAD');
  assert.equal(graded.pass, false);
  assert.match(graded.checks[0]?.detail ?? '', /使える状態にならなかった/);
});

test('作業場所で動いたままのプロセスを止める', async () => {
  const app = mkdtempSync(path.join(tmpdir(), 'app-'));
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: app, stdio: 'ignore' });
  await new Promise((resolve) => setTimeout(resolve, 500));
  const exited = new Promise((resolve) => child.on('exit', resolve));
  assert.ok(stopLeftovers(app).includes(child.pid as number));
  await exited;
  assert.deepEqual(stopLeftovers(app), []);
});

test('採点のポートは Next.js が予約済みとするポートを避ける', () => {
  const reserved = new Set([3659, 4045, 5060, 5061, 6000]);
  for (let index = 0; index < 1000; index += 1) {
    const port = gradingPort();
    assert.ok(port >= 4200 && port < 4500, String(port));
    assert.ok(!reserved.has(port) && !reserved.has(port + 1000), String(port));
  }
});

test('エージェントの出力から費用とターン数を読み、読めない出力では値を含めない', () => {
  assert.deepEqual(usage(JSON.stringify({ total_cost_usd: 0.42, num_turns: 17 })), { cost: 0.42, turns: 17 });
  assert.deepEqual(usage(''), {});
  assert.deepEqual(usage('{"total_cost_usd":"0.4"}'), {});
});

test('中央値は偶数個なら中央の 2 つの平均、空なら値なし', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), undefined);
});

const outcome = (arm: Outcome['arm'], pass: boolean, cost: number | undefined, turns?: number): Outcome =>
  ({ task: 't', arm, trial: 1, grade: { pass, checks: [] }, agent: { exit: 0, seconds: 10, ...(cost === undefined ? {} : { cost }), ...(turns === undefined ? {} : { turns }) }, app: '' }) as unknown as Outcome;

test('3 者ごとに費用の中央値と合格 1 回あたりの費用を出す', () => {
  const table = stats([outcome('pstack', true, 1, 30), outcome('pstack', false, 3, 50), outcome('atemplate', true, 0.2, 8), outcome('atemplate', true, 0.4, 12)], ['pstack', 'atemplate']);
  assert.match(table, /\| pstack \| 1\/2 \| \$2\.00 \| \$4\.00 \| 10 \| 40 \|/);
  assert.match(table, /\| atemplate \| 2\/2 \| \$0\.30 \| \$0\.30 \| 10 \| 10 \|/);
});

test('費用の分からない回や合格の無い 3 者には、合格 1 回あたりの費用を出さない', () => {
  const table = stats([outcome('plain', true, undefined), outcome('pstack', false, 1)], ['plain', 'pstack']);
  assert.match(table, /\| plain \| 1\/1 \| - \| - \|/);
  assert.match(table, /\| pstack \| 0\/1 \| \$1\.00 \| - \|/);
});

test('費用の合計が上限に達したら新しい回を始めない', () => {
  const runs = [outcome('plain', true, 2), outcome('plain', true, 3)];
  assert.equal(overBudget(runs, undefined), false);
  assert.equal(overBudget(runs, 5.01), false);
  assert.equal(overBudget(runs, 5), true);
});
