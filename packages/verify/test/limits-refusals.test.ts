import assert from 'node:assert/strict';
import { test } from 'node:test';

import { textCases, textFields } from '../src/limits.ts';
import { headingFor, parseCompilerOutput } from '../src/refusals.ts';
import { freshOperation } from '../src/replay.ts';

const DB = `
export const db = database(
  {
    projects: table({
      ownerId: text({ maxLength: 64 }),
      internalNote: text({ maxLength: 2_000 }),
      published: boolean(),
    }),
    todos: table({ title: text({ maxLength: 200 }), memo: text({}), estimate: integer({ min: 0, max: 10 }) }, { unique: [['title']] }),
  },
);`;

test('db.ts から text の上限を読む', () => {
  assert.deepEqual(textFields(DB), [
    { table: 'projects', field: 'ownerId', maxLength: 64 },
    { table: 'projects', field: 'internalNote', maxLength: 2000 },
    { table: 'todos', field: 'title', maxLength: 200 },
    { table: 'todos', field: 'memo', maxLength: 2000 },
  ]);
});

test('試す値は UTF-16 の単位で上限ちょうどと 1 つ超え', () => {
  for (const each of textCases(200, 'axprefix')) assert.equal(each.value.length, each.units, each.name);
  const cases = textCases(10, 'ax');
  assert.deepEqual(cases.map((each) => [each.units, each.expect]), [[10, 'accept'], [11, 'refuse'], [10, 'accept'], [11, 'refuse']]);
});

test('コンパイラの出力から拒否と古い生成物を読む', () => {
  const output = [
    'components/a.reactive.tsx:3:20: `../db` is a relative path, which names another module',
    '  from where the outputs are written.',
    'stale: .reactive/components/b.client.tsx',
  ].join('\n');
  const parsed = parseCompilerOutput(output);
  assert.equal(parsed.refusals.length, 1);
  assert.equal(parsed.refusals[0]?.line, 3);
  assert.match(parsed.refusals[0]?.reason ?? '', /from where the outputs are written/);
  assert.equal(parsed.refusals[0]?.heading, '"`../db` is a relative path"');
  assert.deepEqual(parsed.stale, ['.reactive/components/b.client.tsx']);
});

test('知らない拒否は見出しを返さない', () => {
  assert.equal(headingFor('something new'), null);
});

test('送り直しは operationId を新しくする', () => {
  const body = '[{"binding":"x","operationId":"f1adf4427582ed1610c5f1d96796d86c","value":"v"}]';
  const fresh = freshOperation(body);
  assert.notEqual(fresh, body);
  assert.match(fresh, /"operationId":"[0-9a-f]{32}"/);
});
