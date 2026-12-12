/**
 * 生成したアプリの CI（template/.github/workflows）の action のバージョンを、このリポジトリの CI にそろえる。
 * Dependabot はリポジトリ直下の .github/workflows しか更新しないため、雛形の側は検査で追随させる。
 *
 * 使い方: node tools/action-versions.ts
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

/** ワークフローの uses: から action と参照を取り出す。ローカルの action（./）と docker:// は除く。 */
export function actionRefs(text: string): Map<string, string> {
  const refs = new Map<string, string>();
  for (const match of text.matchAll(/^\s*(?:-\s+)?uses:\s*['"]?([^'"\s@]+)@([^'"\s#]+)/gm)) {
    const [, name, ref] = match;
    if (name === undefined || ref === undefined || name.startsWith('./') || name.startsWith('docker://')) continue;
    refs.set(name, ref);
  }
  return refs;
}

function readDir(dir: string): Map<string, Array<{ file: string; ref: string }>> {
  const result = new Map<string, Array<{ file: string; ref: string }>>();
  if (!existsSync(dir)) return result;
  for (const file of readdirSync(dir).filter((name) => /\.ya?ml$/.test(name))) {
    for (const [name, ref] of actionRefs(readFileSync(path.join(dir, file), 'utf8'))) {
      result.set(name, [...(result.get(name) ?? []), { file: path.join(dir, file), ref }]);
    }
  }
  return result;
}

/** 雛形の action のうち、リポジトリの CI と参照が違うもの。リポジトリの CI で使っていない action は対象外。 */
export function mismatches(repoDir: string, templateDir: string): string[] {
  const repo = readDir(repoDir);
  const wrong: string[] = [];
  for (const [name, uses] of readDir(templateDir)) {
    const expected = new Set((repo.get(name) ?? []).map((each) => each.ref));
    if (expected.size === 0) continue;
    for (const use of uses) {
      if (!expected.has(use.ref)) wrong.push(`${path.relative(ROOT, use.file)}: ${name}@${use.ref}（リポジトリの CI は ${[...expected].join(', ')}）`);
    }
  }
  return wrong;
}

if (import.meta.main) {
  const wrong = mismatches(path.join(ROOT, '.github', 'workflows'), path.join(ROOT, 'template', '.github', 'workflows'));
  for (const line of wrong) console.error(`FAIL ${line}`);
  if (wrong.length === 0) console.log('ok   雛形の CI の action はリポジトリの CI とそろっている');
  process.exitCode = wrong.length === 0 ? 0 : 1;
}
