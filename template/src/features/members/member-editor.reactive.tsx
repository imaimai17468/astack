import { requireUser } from "@arkorlab/reactive-state/server";
import { useReactiveState } from "framework/react";

import { db } from "@/data/db";
import { assertCanManageMembership } from "@/features/members/members.authz";

export default async function MemberEditor({
  projectId,
  id,
}: {
  projectId: string;
  id: string;
}) {
  const user = await requireUser();
  await assertCanManageMembership(user, projectId, id);

  const membership = db.memberships.ref(id);
  const [userId] = useReactiveState(membership.userId);
  const [canEdit, setCanEdit] = useReactiveState(membership.canEdit);

  return (
    <li>
      <label>
        <input
          type="checkbox"
          checked={canEdit}
          onChange={(event) => {
            setCanEdit(event.currentTarget.checked);
          }}
        />
        {userId} の編集権限
      </label>
    </li>
  );
}
