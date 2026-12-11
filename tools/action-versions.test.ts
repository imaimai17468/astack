import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { actionRefs, mismatches } from './action-versions.ts';

test('uses: から action と参照を取り出し、ローカルの action は除く', () => {
  const refs = actionRefs(['steps:', '  - uses: actions/checkout@v7', "    uses: 'pnpm/action-setup@v6' # comment", '  - uses: ./local', '  - uses: docker://alpine:3'].join('\n'));
  assert.deepEqual([...refs], [['actions/checkout', 'v7'], ['pnpm/action-setup', 'v6']]);
});

test('雛形の action の参照がリポジトリの CI と違えば挙げる', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'wf-'));
  const repo = path.join(root, 'repo');
  const template = path.join(root, 'template');
  mkdirSync(repo);
  mkdirSync(template);
  writeFileSync(path.join(repo, 'ci.yml'), '  - uses: actions/checkout@v7\n  - uses: actions/cache@v6\n');
  writeFileSync(path.join(template, 'app.yml'), '  - uses: actions/checkout@v4\n  - uses: actions/cache@v6\n  - uses: other/only-in-template@v1\n');
  const wrong = mismatches(repo, template);
  assert.equal(wrong.length, 1);
  assert.match(wrong[0] ?? '', /actions\/checkout@v4（リポジトリの CI は v7）/);
  writeFileSync(path.join(template, 'app.yml'), '  - uses: actions/checkout@v7\n');
  assert.deepEqual(mismatches(repo, template), []);
});
