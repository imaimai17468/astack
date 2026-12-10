import { requireUser } from "@arkorlab/reactive-state/server";

import { createTodo } from "@/data/todos.operations";
import { assertCanEditProject } from "@/features/todos/todos.authz";

export default async function NewTodo({ projectId }: { projectId: string }) {
  const user = await requireUser();
  await assertCanEditProject(user, projectId);

  return (
    <form action={createTodo.bind(null, projectId)} className="flex gap-2">
      <input
        name="title"
        aria-label="新しい Todo"
        required
        maxLength={200}
        className="flex-1 rounded border px-2 py-1"
      />
      <button type="submit">足す</button>
    </form>
  );
}
