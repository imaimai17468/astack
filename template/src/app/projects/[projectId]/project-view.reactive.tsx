import { currentUser } from "@arkorlab/reactive-state/server";

import MemberList from "@/features/members/member-list.reactive";
import ProjectNote from "@/features/settings/project-note.reactive";
import ProjectTodos from "@/features/todos/project-todos.reactive";

/**
 * ページの root を 1 つにまとめる。root ごとにイベントの流れを 1 本開くので、
 * root が多いと同じ人の複数のタブで HTTP/1.1 の接続の上限（6）に当たり、更新が届かなくなる。
 */
export default async function ProjectView({
  projectId,
}: {
  projectId: string;
}) {
  const user = await currentUser();
  if (user === null) {
    return <p>サインインすると見られます。</p>;
  }
  return (
    <>
      <ProjectTodos projectId={projectId} />
      <MemberList projectId={projectId} />
      <ProjectNote projectId={projectId} />
    </>
  );
}
