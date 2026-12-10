import { requireUser } from "@arkorlab/reactive-state/server";

import { db } from "@/data/db";
import { belongsTo } from "@/domain/authz";
import TodoEditor from "@/features/todos/todo-editor.reactive";
import TodoReadonly from "@/features/todos/todo-readonly.reactive";
import { requireProjectAccess } from "@/features/todos/todos.authz";

/** 権限を 1 回読み、編集用と読み取り用のどちらかを選ぶ。 */
export default async function TodoItem({
  projectId,
  id,
}: {
  projectId: string;
  id: string;
}) {
  const user = await requireUser();
  const access = await requireProjectAccess(user, projectId);
  const todo = await db.todos.get(id);

  if (todo === null || !belongsTo(todo, projectId)) {
    return <li>この Todo は削除されました。</li>;
  }
  return (
    <li>
      {access.canEdit ? (
        <TodoEditor projectId={projectId} id={id} />
      ) : (
        <TodoReadonly projectId={projectId} id={id} />
      )}
    </li>
  );
}
