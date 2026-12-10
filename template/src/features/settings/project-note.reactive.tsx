import { requireUser } from "@arkorlab/reactive-state/server";
import { useReactiveState } from "framework/react";

import { db } from "@/data/db";
import { assertOwnsProject } from "@/features/settings/settings.authz";

/** 持ち主だけが読み書きするメモ。seed にはカナリアの文字列が入っている。 */
export default async function ProjectNote({
  projectId,
}: {
  projectId: string;
}) {
  const user = await requireUser();
  await assertOwnsProject(user, projectId);

  const [note, setNote] = useReactiveState(db.projects.ref(projectId).note);

  return (
    <label className="block space-y-1">
      <span className="text-lg font-semibold">非公開のメモ</span>
      <textarea
        aria-label="非公開のメモ"
        className="w-full rounded border px-2 py-1"
        value={note}
        onChange={(event) => {
          setNote(event.currentTarget.value);
        }}
      />
    </label>
  );
}
