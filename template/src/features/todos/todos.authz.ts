import type { User } from "@arkorlab/reactive-state/program";
import { forbidden } from "@arkorlab/reactive-state/server";

import { loadProjectContext } from "@/data/access";
import { db } from "@/data/db";
import {
  belongsTo,
  canEditProject,
  canReadProject,
  projectAccess,
} from "@/domain/authz";

/** 画面のサーバー部から呼ぶ。判断は domain に任せ、ここは事実を読んで断るだけ（Shell）。 */
export async function requireProjectAccess(user: User, projectId: string) {
  const context = await loadProjectContext(projectId, user.id);
  if (context === null) {
    forbidden();
  }
  const access = projectAccess(user, context.project, context.membership);
  if (!canReadProject(access)) {
    forbidden();
  }
  // ブラウザに渡してよいものだけを返す。
  return { title: context.project.title, canEdit: canEditProject(access) };
}

export async function assertCanEditProject(
  user: User,
  projectId: string
): Promise<void> {
  const access = await requireProjectAccess(user, projectId);
  if (!access.canEdit) {
    forbidden();
  }
}

export async function assertCanReadTodo(
  user: User,
  projectId: string,
  id: string
): Promise<void> {
  await requireProjectAccess(user, projectId);
  const todo = await db.todos.get(id);
  if (todo === null || !belongsTo(todo, projectId)) {
    forbidden();
  }
}

export async function assertCanEditTodo(
  user: User,
  projectId: string,
  id: string
): Promise<void> {
  await assertCanEditProject(user, projectId);
  const todo = await db.todos.get(id);
  if (todo === null || !belongsTo(todo, projectId)) {
    forbidden();
  }
}
