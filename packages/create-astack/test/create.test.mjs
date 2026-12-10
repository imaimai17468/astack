import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { copyTemplate } from '../index.mjs';
import { contentHash, readCatalogs, rewriteCatalog } from '../../../template/astack/bin/sync.mjs';

const REPO = path.resolve(import.meta.dirname, '..', '..', '..');

test('雛形を書き出し、ref と管理ファイルのハッシュを記録する', () => {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'create-astack-')), 'My App');
  const manifest = copyTemplate(REPO, dir, 'abc123');
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'astack', 'stack.json'), 'utf8')).astack.ref, 'abc123');
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).name, 'my-app');
  assert.ok(readFileSync(path.join(dir, '.gitignore'), 'utf8').includes('/astack/vendor/'));
  assert.deepEqual(Object.keys(manifest.files).sort(), JSON.parse(readFileSync(path.join(REPO, 'template', 'astack', 'managed.json'), 'utf8')).files.sort());
});

test('空でない場所には書き出さない', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'create-astack-'));
  writeFileSync(path.join(dir, 'x'), '');
  assert.throws(() => copyTemplate(REPO, dir, 'abc'), /空でない/);
});

test('pnpm-workspace.yaml の catalog を読んで版に書き換える', () => {
  const catalogs = readCatalogs(`packages:\n  - packages/*\n\ncatalog:\n  react: 19.3.1\n  '@types/node': 24.19.2 # 注\ncatalogs:\n  typescript-api:\n    typescript: 7.1.0-beta\n`);
  assert.deepEqual(catalogs, { default: { react: '19.3.1', '@types/node': '24.19.2' }, 'typescript-api': { typescript: '7.1.0-beta' } });
  const manifest = rewriteCatalog(
    { dependencies: { typescript: 'catalog:typescript-api' }, peerDependencies: { react: 'catalog:' }, devDependencies: { x: '1' }, scripts: {} },
    catalogs,
  );
  assert.deepEqual(manifest, { dependencies: { typescript: '7.1.0-beta' }, peerDependencies: { react: '19.3.1' } });
  assert.throws(() => rewriteCatalog({ dependencies: { y: 'catalog:' } }, catalogs), /catalog default に y が無い/);
});

test('中身のハッシュはファイルの並びと中身で決まる', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'astack-hash-'));
  mkdirSync(path.join(dir, 'src'));
  writeFileSync(path.join(dir, 'src', 'a.ts'), 'a');
  const first = contentHash(dir);
  writeFileSync(path.join(dir, '.astack-source.json'), '{}');
  assert.equal(contentHash(dir), first);
  writeFileSync(path.join(dir, 'src', 'a.ts'), 'b');
  assert.notEqual(contentHash(dir), first);
});

test('雛形の形式検証の期待は formal/ のものと同じ', () => {
  assert.equal(
    readFileSync(path.join(REPO, 'template', '.astack', 'formal.expect.json'), 'utf8'),
    readFileSync(path.join(REPO, 'formal', 'app', 'astack-template.expect.json'), 'utf8'),
  );
});
