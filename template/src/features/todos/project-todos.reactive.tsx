import { requireUser } from "@arkorlab/reactive-state/server";

import { db } from "@/data/db";
import NewTodo from "@/features/todos/new-todo.reactive";
import TodoItem from "@/features/todos/todo-item.reactive";
import { requireProjectAccess } from "@/features/todos/todos.authz";

export default async function ProjectTodos({
  projectId,
}: {
  projectId: string;
}) {
  const user = await requireUser();
  const access = await requireProjectAccess(user, projectId);
  const todos = await db.todos.findMany({
    where: { projectId },
    select: { id: true },
    orderBy: [{ id: "asc" }],
  });

  return (
    <section aria-label="Todo の一覧" className="space-y-3">
      <h2 className="text-xl font-semibold">{access.title}</h2>
      <ul className="space-y-2">
        {todos.map((todo) => (
          <TodoItem key={todo.id} projectId={projectId} id={todo.id} />
        ))}
      </ul>
      {access.canEdit ? (
        <NewTodo projectId={projectId} />
      ) : (
        <p>このプロジェクトは読むだけです。</p>
      )}
    </section>
  );
}
