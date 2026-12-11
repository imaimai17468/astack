import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { gradingPort, safeGrade, stopLeftovers } from '../src/run.ts';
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
