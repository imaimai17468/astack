import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { CUSTOM, grade } from '../src/upgrade.ts';

function app(dir: string, workflow: string, ref: string): string {
  mkdirSync(path.join(dir, 'atemplate'), { recursive: true });
  mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
  mkdirSync(path.join(dir, 'src', 'shared'), { recursive: true });
  writeFileSync(path.join(dir, 'atemplate', 'managed.json'), JSON.stringify({ files: ['.github/workflows/atemplate.yml'] }));
  writeFileSync(path.join(dir, 'atemplate', 'manifest.json'), JSON.stringify({ atemplateRef: ref }));
  writeFileSync(path.join(dir, '.github', 'workflows', 'atemplate.yml'), workflow);
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { a: '1' } }));
  writeFileSync(path.join(dir, CUSTOM.srcFile), CUSTOM.srcText);
  return dir;
}

test('upgrade の採点: 正解と同じなら合格し、空行と行末の空白の違いは問わない', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'up-'));
  const answer = app(path.join(root, 'answer'), 'a: 1\n\nb: 2\n', 'new');
  assert.equal(grade(answer, answer, 'new').pass, true);
  const spaced = app(path.join(root, 'spaced'), 'a: 1  \nb: 2\n\n', 'new');
  assert.equal(grade(spaced, answer, 'new').pass, true);
});

test('upgrade の採点: 内容の違い、衝突の印、古い ref、消えた利用者のファイルで落ちる', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'up-'));
  const answer = app(path.join(root, 'answer'), 'a: 1\nb: 2\n', 'new');
  const failing = (name: string, dir: string) => {
    const graded = grade(dir, answer, 'new');
    assert.equal(graded.pass, false);
    assert.ok(graded.checks.some((check) => !check.ok && check.name.includes(name)), name);
  };
  failing('管理ファイル', app(path.join(root, 'lost'), 'a: 1\n', 'new'));
  failing('衝突の印', app(path.join(root, 'marker'), '<<<<<<< アプリ\na: 1\nb: 2\n', 'new'));
  failing('atemplateRef', app(path.join(root, 'old'), 'a: 1\nb: 2\n', 'old'));
  const removed = path.join(root, 'removed');
  cpSync(answer, removed, { recursive: true });
  writeFileSync(path.join(removed, CUSTOM.srcFile), '');
  failing('利用者のファイル', removed);
  const pkg = path.join(root, 'pkg');
  cpSync(answer, pkg, { recursive: true });
  writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ scripts: {} }));
  failing('package.json', pkg);
});
