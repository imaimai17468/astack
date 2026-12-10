import type { User } from "@arkorlab/reactive-state/program";
import { forbidden } from "@arkorlab/reactive-state/server";

import { loadProjectContext } from "@/data/access";
import { canManageProject } from "@/domain/authz";

export async function assertOwnsProject(
  user: User,
  projectId: string
): Promise<void> {
  const context = await loadProjectContext(projectId, user.id);
  if (context === null || !canManageProject(user, context.project)) {
    forbidden();
  }
}
