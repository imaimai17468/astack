import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { checkPrePush, recordPassed, workingTree } from '../src/gate.ts';

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], { cwd, encoding: 'utf8' }).trim();
}

function app(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'atemplate-gate-'));
  git(dir, 'init', '-q');
  writeFileSync(path.join(dir, '.gitignore'), '/.atemplate/passed/\n');
  writeFileSync(path.join(dir, 'a.ts'), 'a\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'init');
  return dir;
}

const input = (dir: string): string => `refs/heads/main ${git(dir, 'rev-parse', 'HEAD')} refs/heads/main ${'0'.repeat(40)}\n`;

test('検証の記録が無いコミットの push は失敗にする', () => {
  const dir = app();
  const result = checkPrePush(dir, input(dir));
  assert.equal(result.ok, false);
  assert.match(result.message, /pnpm atemplate ready/);
});

test('記録した作業ツリーと同じ内容のコミットは push できる', () => {
  const dir = app();
  writeFileSync(path.join(dir, 'b.ts'), 'b\n');
  recordPassed(dir, workingTree(dir), ['pnpm check']);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'b');
  assert.equal(checkPrePush(dir, input(dir)).ok, true);
});

test('記録の後に作業ツリーを変えてコミットすると失敗にする', () => {
  const dir = app();
  recordPassed(dir, workingTree(dir), ['pnpm check']);
  writeFileSync(path.join(dir, 'a.ts'), 'changed\n');
  git(dir, 'commit', '-qam', 'change');
  assert.equal(checkPrePush(dir, input(dir)).ok, false);
});

test('ブランチの削除の push は対象外', () => {
  const dir = app();
  assert.equal(checkPrePush(dir, `(delete) ${'0'.repeat(40)} refs/heads/old ${'1'.repeat(40)}\n`).ok, true);
});
