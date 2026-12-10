"use server";

import { forbidden, requireUser } from "@arkorlab/reactive-state/server";

import { loadProjectContext } from "@/data/access";
import { db } from "@/data/db";
import { belongsTo, canEditProject, projectAccess } from "@/domain/authz";

/** 権限の確認と書き込みは同じ transaction の中で行う。 */
async function assertCanEdit(projectId: string): Promise<void> {
  const user = await requireUser();
  const context = await loadProjectContext(projectId, user.id);
  if (
    context === null ||
    !canEditProject(projectAccess(user, context.project, context.membership))
  ) {
    forbidden();
  }
}

function titleOf(form: FormData): string {
  const raw = form.get("title");
  const title = typeof raw === "string" ? raw.trim() : "";
  if (title.length === 0 || title.length > 200) {
    throw new RangeError("title は 1 から 200 文字にする");
  }
  return title;
}

export async function createTodo(
  projectId: string,
  form: FormData
): Promise<void> {
  await db.transaction(async () => {
    await assertCanEdit(projectId);
    await db.todos.insert({ projectId, title: titleOf(form), done: false });
  });
}

export async function deleteTodo(projectId: string, id: string): Promise<void> {
  await db.transaction(async () => {
    await assertCanEdit(projectId);
    const todo = await db.todos.get(id);
    if (todo === null || !belongsTo(todo, projectId)) {
      forbidden();
    }
    await db.todos.delete(id);
  });
}
