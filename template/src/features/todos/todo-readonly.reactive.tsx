import { requireUser } from "@arkorlab/reactive-state/server";
import { useReactiveState } from "framework/react";

import { db } from "@/data/db";
import { assertCanReadTodo } from "@/features/todos/todos.authz";

export default async function TodoReadonly({
  projectId,
  id,
}: {
  projectId: string;
  id: string;
}) {
  const user = await requireUser();
  await assertCanReadTodo(user, projectId, id);

  const todo = db.todos.ref(id);
  const [title] = useReactiveState(todo.title);
  const [done] = useReactiveState(todo.done);

  return (
    <div role="note" aria-label={`${id} の内容`}>
      {done ? "済" : "未"} {title}
    </div>
  );
}
