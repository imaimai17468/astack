/**
 * 権限の規則。入出力を持たない純粋関数だけを置く（Core）。
 * 画面のサーバー部、サーバー操作、権限マトリクスの期待、法則のテスト、形式検証のモデルが同じ関数を使う。
 */

interface Actor {
  readonly id: string;
}

export interface ProjectFacts {
  readonly ownerId: string;
}

export interface MembershipFacts {
  readonly canEdit: boolean;
}

type Access = "none" | "read" | "write";

/** プロジェクトへの権限。持ち主は書ける。メンバーは canEdit で書ける。ほかは何もできない。 */
export function projectAccess(
  actor: Actor,
  project: ProjectFacts,
  membership: MembershipFacts | null
): Access {
  if (project.ownerId === actor.id) {
    return "write";
  }
  if (membership === null) {
    return "none";
  }
  return membership.canEdit ? "write" : "read";
}

export function canReadProject(access: Access): boolean {
  return access !== "none";
}

export function canEditProject(access: Access): boolean {
  return access === "write";
}

/** メンバーの権限と非公開のメモを変えられるのは持ち主だけ。 */
export function canManageProject(actor: Actor, project: ProjectFacts): boolean {
  return project.ownerId === actor.id;
}

/** 行はそのプロジェクトに属するときだけ扱える。 */
export function belongsTo(
  todo: { readonly projectId: string },
  projectId: string
): boolean {
  return todo.projectId === projectId;
}
