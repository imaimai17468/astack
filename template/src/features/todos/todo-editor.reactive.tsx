import { requireUser } from "@arkorlab/reactive-state/server";
import { useReactiveState } from "framework/react";

import { db } from "@/data/db";
import { deleteTodo } from "@/data/todos.operations";
import { assertCanEditTodo } from "@/features/todos/todos.authz";

export default async function TodoEditor({
  projectId,
  id,
}: {
  projectId: string;
  id: string;
}) {
  const user = await requireUser();
  await assertCanEditTodo(user, projectId, id);

  const todo = db.todos.ref(id);
  const [title, setTitle] = useReactiveState(todo.title);
  const [done, setDone] = useReactiveState(todo.done);

  return (
    <div className="flex items-center gap-2">
      <input
        type="checkbox"
        aria-label={`${id} を終えた`}
        checked={done}
        onChange={(event) => {
          setDone(event.currentTarget.checked);
        }}
      />
      <input
        className="flex-1 rounded border px-2 py-1"
        aria-label={`${id} のタイトル`}
        value={title}
        onChange={(event) => {
          setTitle(event.currentTarget.value);
        }}
      />
      <form action={deleteTodo.bind(null, projectId, id)}>
        <button type="submit" aria-label={`${id} を消す`}>
          消す
        </button>
      </form>
    </div>
  );
}
