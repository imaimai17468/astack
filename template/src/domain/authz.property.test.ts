import {
  assert,
  boolean,
  constantFrom,
  option,
  pre,
  property,
  record,
} from "fast-check";
import { describe, expect, it } from "vitest";

import { canEditProject, canReadProject, projectAccess } from "./authz";

const actor = record({ id: constantFrom("alice", "bob", "carol") });
const project = record({ ownerId: constantFrom("alice", "bob", "carol") });
const membership = option(record({ canEdit: boolean() }), { nil: null });

describe("権限の法則", () => {
  it("書ける人は必ず読める", () => {
    assert(
      property(actor, project, membership, (who, where, member) => {
        const access = projectAccess(who, where, member);
        expect(!canEditProject(access) || canReadProject(access)).toBeTruthy();
      })
    );
  });

  it("メンバーでない人は持ち主でなければ何もできない", () => {
    assert(
      property(actor, project, (who, where) => {
        pre(who.id !== where.ownerId);
        expect(projectAccess(who, where, null)).toBe("none");
      })
    );
  });
});
