import { differs, oracleProperty, pass } from "@tanstack/oracles";

import {
  canEditProject,
  canManageProject,
  canReadProject,
  projectAccess,
} from "./authz";

/** 人とプロジェクトの関係の全部の組み合わせ。 */
interface History {
  readonly owner: boolean;
  readonly member: "none" | "reader" | "editor";
}

const enumerated: History[] = [true, false].flatMap((owner) =>
  (["none", "reader", "editor"] as const).map((member) => ({ member, owner }))
);

/** 仕様の表。コードの分岐とは別に書く独立したモデル。 */
const TABLE: Record<
  "owner" | History["member"],
  { read: boolean; edit: boolean; manage: boolean }
> = {
  owner: { edit: true, manage: true, read: true },
  editor: { edit: true, manage: false, read: true },
  reader: { edit: false, manage: false, read: true },
  none: { edit: false, manage: false, read: false },
};

/** 較正用。観測した決定の edit だけを反転する。 */
const flipEdit = (value: unknown): unknown =>
  typeof value === "object" && value !== null && "edit" in value
    ? { ...value, edit: value.edit !== true }
    : value;

oracleProperty({
  id: "authz.projectAccess.table",
  law: {
    statement:
      "持ち主は読み書きと管理ができる。書けるメンバーは読み書き、読むだけのメンバーは読むだけ、ほかは何もできない。",
    authority:
      "atemplate の雛形の権限の表（.atemplate/verify.json の matrix と同じ）",
    limits:
      "人の id は持ち主かどうかだけを変える。プロジェクトの存在は前提にする。",
  },
  histories: { enumerated },
  label: (history) => `${history.owner ? "owner" : "other"}-${history.member}`,
  owns: [
    "src/domain/authz.ts#projectAccess",
    "src/domain/authz.ts#canReadProject",
    "src/domain/authz.ts#canEditProject",
    "src/domain/authz.ts#canManageProject",
  ],
  model: (history) => TABLE[history.owner ? "owner" : history.member],
  driver: (history, observe) => {
    const actor = { id: "u1" };
    const project = { ownerId: history.owner ? "u1" : "u2" };
    const membership =
      history.member === "none"
        ? null
        : { canEdit: history.member === "editor" };
    // 例外も観測にする。落ちる変更を見逃さないため。
    try {
      const access = projectAccess(actor, project, membership);
      observe("decision", {
        edit: canEditProject(access),
        manage: canManageProject(actor, project),
        read: canReadProject(access),
      });
    } catch (error) {
      observe("decision", { error: String(error) });
    }
  },
  check: (_history, observations, expected) =>
    differs(
      "decision",
      "permission table",
      JSON.stringify(observations[0]?.value),
      JSON.stringify(expected)
    ) ?? pass,
  calibrations: [
    {
      name: "flipped edit",
      law: "permission table",
      history: { enumerated: 0 },
      corrupt: (trace) =>
        trace.map((each) => ({ ...each, value: flipEdit(each.value) })),
    },
  ],
});
