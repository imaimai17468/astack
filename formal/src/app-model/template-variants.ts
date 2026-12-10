/**
 * create-atemplate の雛形 (template/src) を壊した版。
 * 写しは作らない。走らせるときに置き換えだけを当てる。置き換え元が 1 回だけ出ることを確かめる。
 * 雛形の文が変わると置き換えが当たらず止まる。そのときは壊し方を今の雛形に合わせる。
 */
import type { FixtureVariant } from './fixture-variants.ts';

export const TEMPLATE_VARIANTS: readonly FixtureVariant[] = [
  {
    id: 'todo-editor-read-check',
    description: 'TodoEditor のサーバー部が読む権限だけを確かめる。読むだけのメンバーが書ける。',
    file: 'features/todos/todo-editor.reactive.tsx',
    replacements: [
      ['import { assertCanEditTodo } from "@/features/todos/todos.authz";', 'import { assertCanReadTodo } from "@/features/todos/todos.authz";'],
      ['await assertCanEditTodo(user, projectId, id);', 'await assertCanReadTodo(user, projectId, id);'],
    ],
    invariant: 'WritesFollowRule',
  },
  {
    id: 'guard-can-read-for-edit',
    description: 'requireProjectAccess が canEdit を canEditProject ではなく canReadProject で決める。読むだけのメンバーが書ける。',
    file: 'features/todos/todos.authz.ts',
    replacements: [['canEdit: canEditProject(access) };', 'canEdit: canReadProject(access) };']],
    invariant: 'WritesFollowRule',
  },
  {
    id: 'project-access-any-member-writes',
    description: 'domain の projectAccess がメンバーなら誰にも write を返す。読むだけのメンバーが書ける。',
    file: 'domain/authz.ts',
    replacements: [['return membership.canEdit ? "write" : "read";', 'return "write";']],
    invariant: 'WritesFollowRule',
  },
  {
    id: 'can-read-anyone',
    description: 'domain の canReadProject がいつも true を返す。書き込みは canEditProject が止めるので domain の判断と表の比べだけが見つける。',
    file: 'domain/authz.ts',
    replacements: [['return access !== "none";', 'return true;']],
    invariant: 'DomainMatchesTable',
  },
  {
    id: 'note-edit-check',
    description: 'ProjectNote のサーバー部が持ち主かではなく書けるかを確かめる。書けるメンバーが非公開のメモを書ける。',
    file: 'features/settings/project-note.reactive.tsx',
    replacements: [
      ['import { assertOwnsProject } from "@/features/settings/settings.authz";', 'import { assertCanEditProject } from "@/features/todos/todos.authz";'],
      ['await assertOwnsProject(user, projectId);', 'await assertCanEditProject(user, projectId);'],
    ],
    invariant: 'OwnerOnlyWrites',
  },
  {
    id: 'membership-other-project',
    description: 'assertCanManageMembership がメンバーシップの属するプロジェクトを確かめない。別のプロジェクトの持ち主がメンバーの権限を変えられる。',
    file: 'features/members/members.authz.ts',
    replacements: [['if (membership === null || membership.projectId !== projectId) {', 'if (membership === null) {']],
    invariant: 'WritesFollowRule',
  },
  {
    id: 'delete-todo-other-project',
    description: 'サーバー操作 deleteTodo が todo の属するプロジェクトを確かめない。読むだけのプロジェクトの todo を消せる。',
    file: 'data/todos.operations.ts',
    replacements: [['if (todo === null || !belongsTo(todo, projectId)) {', 'if (todo === null) {']],
    invariant: 'WritesFollowRule',
  },
  {
    id: 'todo-editor-no-check',
    description: 'TodoEditor のサーバー部が利用者しか確かめない。メンバーでない人も書ける。',
    file: 'features/todos/todo-editor.reactive.tsx',
    replacements: [['  await assertCanEditTodo(user, projectId, id);\n', '']],
    invariant: 'RemovedMemberCannotWrite',
  },
  {
    id: 'missing-membership-can-edit',
    description: 'loadProjectContext がメンバーシップの無い人を書けるメンバーとして返す。外されたメンバーも書ける。',
    file: 'data/access.ts',
    replacements: [['membership === undefined ? null : { canEdit: membership.canEdit },', 'membership === undefined ? { canEdit: true } : { canEdit: membership.canEdit },']],
    invariant: 'RemovedMemberCannotWrite',
  },
];
