import { db } from "@/data/db";
import type { MembershipFacts, ProjectFacts } from "@/domain/authz";

/** 権限の判断に要る事実を読む（Shell）。判断はしない。 */
interface ProjectContext {
  readonly project: ProjectFacts & {
    readonly id: string;
    readonly title: string;
  };
  readonly membership: MembershipFacts | null;
}

export async function loadProjectContext(
  projectId: string,
  userId: string
): Promise<ProjectContext | null> {
  const project = await db.projects.get(projectId);
  if (project === null) {
    return null;
  }
  const [membership] = await db.memberships.findMany({
    where: { projectId, userId },
  });
  return {
    project: { id: project.id, ownerId: project.ownerId, title: project.title },
    membership:
      membership === undefined ? null : { canEdit: membership.canEdit },
  };
}
