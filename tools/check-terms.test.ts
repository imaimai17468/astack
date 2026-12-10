import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findTerms } from './check-terms.ts';

test('和語の言い換えを見つける', () => {
  const findings = findTerms('# 見出し\n\n固定した版で雛形を作る。\nNode が要ります。\n');
  assert.deepEqual(
    findings.map((each) => [each.line, each.text]),
    [
      [3, '版'],
      [3, '雛形'],
      [4, '要り'],
    ],
  );
});

test('コードブロックとインラインコードは対象外', () => {
  assert.deepEqual(findTerms('`版` を参照する。\n\n```sh\necho 雛形\n```\n'), []);
});

test('一般的な用語だけなら何も見つけない', () => {
  assert.deepEqual(findTerms('対応バージョンのテンプレートを生成します。Node.js が必要です。\n'), []);
});
