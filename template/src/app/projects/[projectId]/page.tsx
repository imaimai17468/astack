import { Suspense } from "react";

import ProjectView from "./project-view.reactive";

async function ProjectRoute({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <ProjectView projectId={projectId} />;
}

/** 見出しまでが静的な殻。セッションを読む部分は Suspense の中で描く。 */
export default function ProjectPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-bold">プロジェクト</h1>
      <Suspense fallback={<p>読み込み中…</p>}>
        <ProjectRoute params={params} />
      </Suspense>
    </main>
  );
}
