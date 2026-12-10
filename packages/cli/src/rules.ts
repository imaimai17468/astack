/**
 * atemplate/rules/*.md（ルールの元）を各ハーネスの場所指定の仕組みで書き出す。独自のフックで差し込まない。
 *
 * - Claude Code: .claude/rules/atemplate-<name>.md（frontmatter の paths）
 * - Cursor: .cursor/rules/atemplate-<name>.mdc（frontmatter の globs）
 * - Codex: 場所ごとの読み分けが無いので、AGENTS.md の atemplate の段に「触った場所ごとに読むファイル」を並べる。
 *   atemplate は src/ に触らないので src/ の中に AGENTS.md は置かない。
 * - always.md は AGENTS.md の atemplate の段にそのまま入れる。CLAUDE.md は @AGENTS.md で読む。
 *
 * 本文の `R:` は入っている reactive-state の版のドキュメントの根に置き換える。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface RuleSource {
  readonly name: string;
  readonly description: string;
  readonly paths: readonly string[];
  readonly body: string;
}

export function parseRule(file: string, text: string): RuleSource {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (match === null) throw new Error(`${file} に frontmatter が無い`);
  const head = match[1] ?? '';
  const name = /^name:\s*(.+)$/m.exec(head)?.[1]?.trim();
  const description = /^description:\s*(.+)$/m.exec(head)?.[1]?.trim();
  if (name === undefined || description === undefined) throw new Error(`${file} に name と description が必要`);
  const paths: string[] = [];
  const block = /^paths:\s*\n((?:\s+-\s*.+\n?)+)/m.exec(head);
  if (block !== null) {
    for (const line of (block[1] ?? '').split('\n')) {
      const item = /^\s+-\s*["']?(.+?)["']?\s*$/.exec(line);
      if (item !== null) paths.push(item[1] as string);
    }
  }
  return { name, description, paths, body: (match[2] ?? '').trim() };
}

export function readRules(app: string): RuleSource[] {
  const dir = path.join(app, 'atemplate', 'rules');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .sort()
    .map((file) => parseRule(file, readFileSync(path.join(dir, file), 'utf8')));
}

const GENERATED = (name: string): string => `atemplate rules が atemplate/rules/${name}.md から生成した。このファイルは編集せず、原本を修正して pnpm atemplate rules を実行する。`;

const BEGIN = '<!-- BEGIN:atemplate -->';
const END = '<!-- END:atemplate -->';

function withDocs(text: string, docsBase: string): string {
  return text.replaceAll(/`R:([^`]+)`/g, (_, page: string) => `${docsBase}${page}`);
}

export function claudeRule(rule: RuleSource, docsBase: string): string {
  const paths = rule.paths.map((each) => `  - "${each}"`).join('\n');
  return `---\npaths:\n${paths}\n---\n<!-- ${GENERATED(rule.name)} -->\n\n${withDocs(rule.body, docsBase)}\n`;
}

export function cursorRule(rule: RuleSource, docsBase: string): string {
  return `---\ndescription: ${rule.description}\nglobs: ${rule.paths.join(',')}\nalwaysApply: false\n---\n<!-- ${GENERATED(rule.name)} -->\n\n${withDocs(rule.body, docsBase)}\n`;
}

export function agentsBlock(rules: readonly RuleSource[], docsBase: string): string {
  const always = rules.find((rule) => rule.name === 'always');
  const scoped = rules.filter((rule) => rule.paths.length > 0);
  const lines = [
    BEGIN,
    `<!-- ${GENERATED('*')} -->`,
    '',
    '## atemplate',
    '',
    withDocs(always?.body ?? '', docsBase),
    `- reactive-state の公式の規則: ${docsBase}ai/agents.md`,
    '',
    '触った場所ごとに読むファイル（Claude Code と Cursor は自動で読みます）:',
    '',
    ...scoped.map((rule) => `- ${rule.paths.map((each) => `\`${each}\``).join(' ')} → \`atemplate/rules/${rule.name}.md\`（${rule.description}）`),
    END,
  ];
  return lines.join('\n');
}

/** AGENTS.md の atemplate の段を差し替える。ほかの段（Next.js が書くものなど）は残す。 */
export function mergeAgents(current: string, block: string): string {
  const start = current.indexOf(BEGIN);
  const end = current.indexOf(END);
  if (start >= 0 && end > start) return `${current.slice(0, start)}${block}${current.slice(end + END.length)}`;
  return current.trim() === '' ? `${block}\n` : `${current.trimEnd()}\n\n${block}\n`;
}

export interface RulesOutput {
  readonly files: ReadonlyMap<string, string>;
}

export function renderRules(app: string, docsBase: string): RulesOutput {
  const rules = readRules(app);
  const files = new Map<string, string>();
  for (const rule of rules) {
    if (rule.paths.length === 0) continue;
    files.set(path.join('.claude', 'rules', `atemplate-${rule.name}.md`), claudeRule(rule, docsBase));
    files.set(path.join('.cursor', 'rules', `atemplate-${rule.name}.mdc`), cursorRule(rule, docsBase));
  }
  const agentsFile = path.join(app, 'AGENTS.md');
  const current = existsSync(agentsFile) ? readFileSync(agentsFile, 'utf8') : '';
  files.set('AGENTS.md', mergeAgents(current, agentsBlock(rules, docsBase)));
  const claudeFile = path.join(app, 'CLAUDE.md');
  const claude = existsSync(claudeFile) ? readFileSync(claudeFile, 'utf8') : '';
  if (!claude.includes('@AGENTS.md')) files.set('CLAUDE.md', `${claude.trimEnd() === '' ? '' : `${claude.trimEnd()}\n\n`}@AGENTS.md\n`);
  return { files };
}

/** 書き出す。check なら書かずに古いファイルを返す。 */
export function writeRules(app: string, docsBase: string, check: boolean): string[] {
  const { files } = renderRules(app, docsBase);
  const stale: string[] = [];
  for (const [file, text] of files) {
    const full = path.join(app, file);
    const current = existsSync(full) ? readFileSync(full, 'utf8') : null;
    if (current === text) continue;
    stale.push(file);
    if (!check) {
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, text);
    }
  }
  // 元が消えたルールの書き出しを消す。
  for (const dir of [path.join('.claude', 'rules'), path.join('.cursor', 'rules')]) {
    const full = path.join(app, dir);
    if (!existsSync(full)) continue;
    for (const file of readdirSync(full)) {
      const relative = path.join(dir, file);
      if (file.startsWith('atemplate-') && !files.has(relative)) {
        stale.push(relative);
        if (!check) rmSync(path.join(app, relative));
      }
    }
  }
  return stale;
}
