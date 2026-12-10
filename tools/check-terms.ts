/**
 * 文書とスキルの用語を調べる。和語の言い換えと口語を見つけたら失敗にする。
 * 対象は README.md、AGENTS.md、THIRD_PARTY.md、docs/、evals/README.md、skills/、template/atemplate/rules/ の Markdown。
 * コードブロックとインラインコードは対象外。
 *
 * 使い方: node tools/check-terms.ts
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const TARGETS = ['README.md', 'AGENTS.md', 'THIRD_PARTY.md', 'docs', 'evals/README.md', 'skills', 'template/atemplate/rules'];

/** 使わない語と、代わりに使う語。 */
export const TERMS: ReadonlyArray<{ readonly pattern: RegExp; readonly use: string }> = [
  { pattern: /版/u, use: 'バージョン' },
  { pattern: /雛形/u, use: 'テンプレート' },
  { pattern: /要[るりられっ]/u, use: '必要' },
  { pattern: /置き場所/u, use: '配置先、ディレクトリ' },
  { pattern: /取ってく/u, use: '取得する' },
  { pattern: /確かめ/u, use: '確認する、検証する' },
  { pattern: /入れ方/u, use: 'インストール方法、導入方法' },
  { pattern: /書き出/u, use: '生成する、出力する' },
  { pattern: /殻/u, use: '静的シェル' },
];

export interface Finding {
  readonly line: number;
  readonly text: string;
  readonly use: string;
}

/** コードブロックとインラインコードを除いて、使わない語を探す。 */
export function findTerms(markdown: string): Finding[] {
  const findings: Finding[] = [];
  let fenced = false;
  markdown.split('\n').forEach((raw, index) => {
    if (/^\s*(```|~~~)/.test(raw)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const line = raw.replace(/`[^`]*`/g, '');
    for (const term of TERMS) {
      const match = term.pattern.exec(line);
      if (match !== null) findings.push({ line: index + 1, text: match[0], use: term.use });
    }
  });
  return findings;
}

function markdownFiles(target: string): string[] {
  const full = path.join(ROOT, target);
  if (!existsSync(full)) return [];
  if (!statSync(full).isDirectory()) return [full];
  const out: string[] = [];
  for (const entry of readdirSync(full)) {
    if (entry === 'node_modules') continue;
    const child = path.join(target, entry);
    if (statSync(path.join(ROOT, child)).isDirectory()) out.push(...markdownFiles(child));
    else if (entry.endsWith('.md')) out.push(path.join(ROOT, child));
  }
  return out;
}

function main(): void {
  const problems: string[] = [];
  for (const file of TARGETS.flatMap(markdownFiles)) {
    for (const finding of findTerms(readFileSync(file, 'utf8'))) {
      problems.push(`${path.relative(ROOT, file)}:${finding.line}: 「${finding.text}」ではなく「${finding.use}」`);
    }
  }
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    console.error(`check-terms: ${problems.length} 件`);
    process.exit(1);
  }
  console.log('check-terms: ok');
}

if (import.meta.url === `file://${process.argv[1]}`) main();
