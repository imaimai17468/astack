import type { User } from "@arkorlab/reactive-state/program";
import { forbidden } from "@arkorlab/reactive-state/server";

import { loadProjectContext } from "@/data/access";
import { db } from "@/data/db";
import { canManageProject } from "@/domain/authz";

export async function assertCanManageProject(
  user: User,
  projectId: string
): Promise<void> {
  const context = await loadProjectContext(projectId, user.id);
  if (context === null || !canManageProject(user, context.project)) {
    forbidden();
  }
}

export async function assertCanManageMembership(
  user: User,
  projectId: string,
  id: string
): Promise<void> {
  await assertCanManageProject(user, projectId);
  const membership = await db.memberships.get(id);
  if (membership === null || membership.projectId !== projectId) {
    forbidden();
  }
}
