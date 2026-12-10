import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { applyVariant, FIXTURE_VARIANTS } from '../src/app-model/fixture-variants.ts';
import { type AppExpectation, generateAppModel } from '../src/app-model/generate.ts';
import { tlaString, UnsupportedError } from '../src/app-model/translate.ts';

const DB = `import { boolean, database, table, text } from '@arkorlab/reactive-state/server';
export const db = database(
  {
    teams: table({ ownerId: text() }),
    members: table({ teamId: text(), userId: text(), canEdit: boolean() }),
    notes: table({ teamId: text(), body: text() }),
  },
  { seed: {
    teams: { a: { ownerId: 'ann' } },
    members: { 'a-ben': { teamId: 'a', userId: 'ben', canEdit: true } },
    notes: { n1: { teamId: 'a', body: 'メモ' } },
  } },
);
`;

const PERMISSIONS = `import { forbidden } from '@arkorlab/reactive-state/server';
import { db } from '@/db';
export async function teamAccess(user, teamId) {
  const team = await db.teams.get(teamId);
  if (team === null) forbidden();
  const rows = await db.members.findMany({ where: { teamId, userId: user.id } });
  const member = rows[0];
  const owner = team.ownerId === user.id;
  if (!owner && member === undefined) forbidden();
  return { canEdit: owner || member?.canEdit === true };
}
export async function assertCanEditNote(user, teamId, id) {
  const access = await teamAccess(user, teamId);
  if (!access.canEdit) forbidden();
  const note = await db.notes.get(id);
  if (note === null || note.teamId !== teamId) forbidden();
}
`;

function editor(check: string): string {
  return `import { useReactiveState } from 'framework/react';
import { requireUser } from '@/auth';
import { db } from '@/db';
import { assertCanEditNote, teamAccess } from '@/permissions';
export default async function NoteEditor({ teamId, id }: { teamId: string; id: string }) {
  const user = await requireUser();
  ${check}
  const ref = db.notes.ref(id);
  const [body, setBody] = useReactiveState(ref.body);
  return <input value={body} onChange={(e) => setBody(e.currentTarget.value)} />;
}
`;
}

const EXPECT: AppExpectation = {
  permissions: 'permissions.ts',
  scope: {
    owner: { table: 'teams', user: 'ownerId' },
    member: { table: 'members', user: 'userId', scope: 'teamId' },
    of: { notes: 'teamId' },
  },
  writes: { notes: { helper: 'assertCanEditNote', args: ['teamId', 'id'] } },
};

function app(check: string): string {
  const src = mkdtempSync(path.join(tmpdir(), 'astack-formal-app-'));
  mkdirSync(path.join(src, 'components'));
  writeFileSync(path.join(src, 'db.ts'), DB);
  writeFileSync(path.join(src, 'permissions.ts'), PERMISSIONS);
  writeFileSync(path.join(src, 'components', 'note-editor.reactive.tsx'), editor(check));
  return src;
}

test('setter を使うコンポーネントとそのサーバー部を見つけてヘルパーを訳す', () => {
  const model = generateAppModel({ srcDir: app('await assertCanEditNote(user, teamId, id);'), expectation: EXPECT });
  assert.deepEqual(model.covered.map((write) => [write.component, write.table, write.field, write.guards]), [['NoteEditor', 'notes', 'body', ['assertCanEditNote']]]);
  assert.deepEqual(model.users, ['ann', 'ben', 'outsider']);
  assert.match(model.tla, /H_teamAccess\(a_user, a_teamId\) ==/);
  assert.match(model.tla, /G_NoteEditor\(u, p_teamId, p_id\) ==/);
  assert.match(model.tla, /Flip_members_canEdit ==/);
  assert.match(model.tla, /Delete_members ==/);
  // seed の日本語は TLA+ が読める形に置き換える。
  assert.ok(!/[^\x00-\x7f]/.test(model.tla.split('\n').filter((line) => !line.trimStart().startsWith('\\*')).join('\n')));
  assert.match(model.cfg, /INVARIANT WritesFollowRule\nINVARIANT RemovedMemberCannotWrite/);
});

test('訳せない文に出会ったら場所を添えて止まる', () => {
  const src = app('if (user.id === "x") { console.log(user); }');
  assert.throws(() => generateAppModel({ srcDir: src, expectation: EXPECT }), (error: unknown) =>
    error instanceof UnsupportedError && /note-editor\.reactive\.tsx:7:\d+/.test(error.message));
});

test('後で使わない読み取りは権限に関わらないので読み飛ばす', () => {
  const model = generateAppModel({ srcDir: app('const total = await db.notes.count({});\n  await assertCanEditNote(user, teamId, id);'), expectation: EXPECT });
  assert.equal(model.covered.length, 1);
});

test('期待の表に無い表への書き込みは止める', () => {
  const expectation = { ...EXPECT, writes: {} };
  assert.throws(() => generateAppModel({ srcDir: app('await assertCanEditNote(user, teamId, id);'), expectation }), /writes に notes が無い/);
});

test('TLA+ の文字列は ASCII だけにする', () => {
  assert.equal(tlaString('開発'), '"~958b~767a"');
  assert.equal(tlaString('a"b'), '"a\\"b"');
});

test('fixture の壊し方は置き換え元がちょうど 1 回出るときだけ当たる', () => {
  const src = mkdtempSync(path.join(tmpdir(), 'astack-formal-variant-'));
  mkdirSync(path.join(src, 'components'));
  const variant = FIXTURE_VARIANTS.find((each) => each.id === 'todo-editor-no-check');
  assert.ok(variant !== undefined);
  writeFileSync(path.join(src, variant.file), 'x\n  await assertCanEditTodo(user, projectId, id);\ny\n');
  assert.equal(applyVariant(src, variant)[variant.file], 'x\ny\n');
  writeFileSync(path.join(src, variant.file), 'x\n');
  assert.throws(() => applyVariant(src, variant), /0 回/);
});
