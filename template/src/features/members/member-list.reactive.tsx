import { requireUser } from "@arkorlab/reactive-state/server";

import { db } from "@/data/db";
import MemberEditor from "@/features/members/member-editor.reactive";
import { assertCanManageProject } from "@/features/members/members.authz";

export default async function MemberList({ projectId }: { projectId: string }) {
  const user = await requireUser();
  await assertCanManageProject(user, projectId);
  const memberships = await db.memberships.findMany({
    where: { projectId },
    select: { id: true },
    orderBy: [{ id: "asc" }],
  });

  return (
    <section aria-label="メンバー" className="space-y-2">
      <h2 className="text-lg font-semibold">メンバー</h2>
      <ul>
        {memberships.map((membership) => (
          <MemberEditor
            key={membership.id}
            projectId={projectId}
            id={membership.id}
          />
        ))}
      </ul>
    </section>
  );
}
