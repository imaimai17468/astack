/**
 * Codex は `disable-model-invocation: true` を読まない。印の付いたスキルごとに
 * agents/openai.yaml を書き、印が外れたスキルからは消す。
 * 考え方は pstack の mirror-assets/codex-policy.py（MIT, Copyright (c) 2026 Lauren Tan）に合わせた。コードは写していない。
 *
 * 使い方: node tools/codex-policy.ts [--check]
 */
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SKILLS = path.join(ROOT, 'skills');
const HEADER = '# tools/codex-policy.ts が SKILL.md の disable-model-invocation から書く。手で直さない。';
const BODY = `${HEADER}\npolicy:\n  allow_implicit_invocation: false\n`;

export function frontmatter(text: string): Record<string, string> | null {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (match === null) return null;
  const fields: Record<string, string> = {};
  for (const line of (match[1] ?? '').split('\n')) {
    const field = /^([A-Za-z-]+):\s*(.*)$/.exec(line);
    if (field !== null) fields[field[1] as string] = (field[2] ?? '').replace(/^"(.*)"$/, '$1');
  }
  return fields;
}

export function expectedPolicies(): Map<string, string | null> {
  const result = new Map<string, string | null>();
  for (const name of readdirSync(SKILLS)) {
    const skill = path.join(SKILLS, name, 'SKILL.md');
    if (!existsSync(skill)) continue;
    const fields = frontmatter(readFileSync(skill, 'utf8'));
    result.set(path.join(SKILLS, name, 'agents', 'openai.yaml'), fields?.['disable-model-invocation'] === 'true' ? BODY : null);
  }
  return result;
}

function main(): number {
  const check = process.argv.includes('--check');
  const wrong: string[] = [];
  for (const [file, body] of expectedPolicies()) {
    const current = existsSync(file) ? readFileSync(file, 'utf8') : null;
    const ours = current?.startsWith(HEADER) ?? false;
    if (body === null) {
      if (ours) {
        if (check) wrong.push(`${path.relative(ROOT, file)} は要らない`);
        else rmSync(file);
      }
      continue;
    }
    if (current === body) continue;
    if (check) wrong.push(`${path.relative(ROOT, file)} が古いか無い`);
    else {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, body);
    }
  }
  for (const line of wrong) console.error(line);
  if (wrong.length > 0) console.error('node tools/codex-policy.ts で書き直す。');
  return wrong.length > 0 ? 1 : 0;
}

if (import.meta.main) process.exitCode = main();
