import { describe, expect, it } from "vitest";

import {
  belongsTo,
  canEditProject,
  canManageProject,
  canReadProject,
  projectAccess,
} from "@/domain/authz";

const project = { ownerId: "alice" };

describe(projectAccess, () => {
  it.each([
    ["持ち主", "alice", null, "write"],
    ["書けるメンバー", "bob", { canEdit: true }, "write"],
    ["読むだけのメンバー", "bob", { canEdit: false }, "read"],
    ["メンバーでない人", "carol", null, "none"],
  ] as const)("%s は %s", (_, id, membership, access) => {
    expect(projectAccess({ id }, project, membership)).toBe(access);
  });

  it("読めるのは none 以外、書けるのは write だけ", () => {
    expect([
      canReadProject("none"),
      canReadProject("read"),
      canReadProject("write"),
    ]).toStrictEqual([false, true, true]);
    expect([
      canEditProject("none"),
      canEditProject("read"),
      canEditProject("write"),
    ]).toStrictEqual([false, false, true]);
  });

  it("管理できるのは持ち主だけ", () => {
    expect(canManageProject({ id: "alice" }, project)).toBeTruthy();
    expect(canManageProject({ id: "bob" }, project)).toBeFalsy();
  });

  it("行は同じプロジェクトのときだけ属する", () => {
    expect(belongsTo({ projectId: "p1" }, "p1")).toBeTruthy();
    expect(belongsTo({ projectId: "p1" }, "p2")).toBeFalsy();
  });
});
