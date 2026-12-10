/**
 * reactive-state の fixture (fixtures/next-project-todo) を壊した版。
 * 写しは作らない。走らせるときに置き換えだけを当てる。置き換え元が 1 回だけ出ることを確かめる。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { Property } from './generate.ts';

export interface FixtureVariant {
  readonly id: string;
  readonly description: string;
  readonly file: string;
  readonly replacements: readonly (readonly [string, string])[];
  /** 生成したモデルで破れるはずの性質。 */
  readonly invariant: Property;
}

export const FIXTURE_VARIANTS: readonly FixtureVariant[] = [
  {
    id: 'todo-editor-read-check',
    description: 'TodoEditor のサーバー部が読む権限だけを確かめる。編集権限の無いメンバーが書ける。',
    file: 'components/todo-editor.reactive.tsx',
    replacements: [
      ["import { assertCanEditTodo } from '@/permissions';", "import { assertCanReadTodo } from '@/permissions';"],
      ['await assertCanEditTodo(user, projectId, id);', 'await assertCanReadTodo(user, projectId, id);'],
    ],
    invariant: 'WritesFollowRule',
  },
  {
    id: 'todo-editor-no-check',
    description: 'TodoEditor のサーバー部が利用者しか確かめない。外されたメンバーも書ける。',
    file: 'components/todo-editor.reactive.tsx',
    replacements: [['  await assertCanEditTodo(user, projectId, id);\n', '']],
    invariant: 'RemovedMemberCannotWrite',
  },
];

/** 置き換えを当てた中身。置き換え元がちょうど 1 回出なければ止まる。 */
export function applyVariant(srcDir: string, variant: FixtureVariant): Record<string, string> {
  let text = readFileSync(path.join(srcDir, variant.file), 'utf8');
  for (const [from, to] of variant.replacements) {
    const count = text.split(from).length - 1;
    if (count !== 1) throw new Error(`${variant.id}: ${variant.file} に ${JSON.stringify(from)} が ${count} 回ある。1 回のはず。fixture が変わった。`);
    text = text.replace(from, to);
  }
  return { [variant.file]: text };
}
