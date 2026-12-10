import Link from "next/link";

/** 静的な殻。ユーザーごとの値を読まない。 */
export default function Home() {
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">atemplate app</h1>
      <ul className="list-disc pl-6">
        <li>
          <Link href="/projects/p1">プロジェクト p1</Link>
        </li>
        <li>
          <Link href="/projects/p2">プロジェクト p2</Link>
        </li>
      </ul>
    </main>
  );
}
