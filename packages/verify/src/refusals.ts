/**
 * コンパイラの拒否の検証。
 *
 * 1. コンパイラを --check で動かす。拒否と、手で直された生成物（stale）を出す。
 * 2. 拒否ごとに公式の troubleshooting の見出しを示す。直し方は写さない。
 * 3. 基準のコミットからの差分に回避策が無いかを調べる。キャスト、検査の無効化、
 *    コンパイラが追わない書き方、.reactive.tsx を外す名前の付け替えを差し戻す。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface Refusal {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly reason: string;
  readonly heading: string | null;
}

/** troubleshooting.md の見出しと、拒否の文面に必ず含まれる言葉。reactive-state 68a038d で確かめた。 */
export const HEADINGS: ReadonlyArray<readonly [string, string]> = [
  ['After the state come', '"After the state come `const` declarations … and one `return`"'],
  ['is computed in the server part', '"`record` is computed in the server part … the browser never has it"'],
  ['a module only the authority runs', '"`db` is `@/db`\'s, a module only the authority runs"'],
  ['The setter is called from the handler', '"The setter is called from the handler of an event a person\'s action dispatches"'],
  ['handed as it is to such an attribute', '"`setTitle` is … handed as it is to such an attribute"'],
  ['is a relative path', '"`../db` is a relative path"'],
  ['imports nothing at run time', '"The component imports nothing at run time"'],
  ['holds one function', '"A component file holds one function"'],
  ['which an update does not capture', '"`step` is a function, which an update does not capture"'],
  ['awaits nothing', '"After the state, the component awaits nothing"'],
  ['State is declared in one run', '"State is declared in one run"'],
  ['a spread hides them', '"a spread hides them"'],
  ['starts from what the server part computes', '"`count` starts from what the server part computes"'],
  ['a global the authority has not', '"`count` starts from `Date`, a global the authority has not, or answers otherwise"'],
  ['answers otherwise each time, or on each side', '"a shared module that answers otherwise each time, or on each side"'],
];

export function headingFor(reason: string): string | null {
  return HEADINGS.find(([phrase]) => reason.includes(phrase))?.[1] ?? null;
}

export function parseCompilerOutput(output: string): { refusals: Refusal[]; stale: string[] } {
  const refusals: Refusal[] = [];
  const stale: string[] = [];
  let current: { file: string; line: number; column: number; reason: string } | null = null;
  const flush = (): void => {
    if (current !== null) refusals.push({ ...current, reason: current.reason.trim(), heading: headingFor(current.reason) });
    current = null;
  };
  for (const line of output.split('\n')) {
    const staleMatch = /^stale: (.+)$/.exec(line);
    const refusal = /^(.+?):(\d+):(\d+): (.*)$/.exec(line);
    if (staleMatch !== null) {
      flush();
      stale.push(staleMatch[1] as string);
    } else if (refusal !== null && !/^\s/.test(line)) {
      flush();
      current = { file: refusal[1] as string, line: Number(refusal[2]), column: Number(refusal[3]), reason: refusal[4] as string };
    } else if (current !== null && line.trim() !== '') {
      current.reason += ` ${line.trim()}`;
    }
  }
  flush();
  return { refusals, stale };
}

/** next.config から withReactiveState の主な選択肢を読み、コンパイラの引数にする。 */
export function compilerOptions(app: string): string[] {
  const args: string[] = [];
  for (const name of ['next.config.ts', 'next.config.mts', 'next.config.mjs', 'next.config.js']) {
    const file = path.join(app, name);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    for (const [key, flag] of [
      ['session', '--session'],
      ['database', '--database'],
      ['sessionChange', '--session-change'],
      ['prepareOperation', '--prepare-operation'],
      ['prefetch', '--prefetch'],
      ['prefetchCache', '--prefetch-cache'],
    ] as const) {
      const match = new RegExp(`\\b${key}\\s*:\\s*['"]([^'"]+)['"]`).exec(text);
      if (match !== null) args.push(flag, match[1] as string);
    }
    if (/\bshare\s*:\s*false\b/.test(text)) args.push('--no-share');
  }
  return args;
}

/** reactive-state の database の選択肢（`@/data/db#db` など）からテーブル宣言のファイルを決める。 */
export function databaseFile(app: string): string {
  const args = compilerOptions(app);
  const index = args.indexOf('--database');
  const module = index >= 0 ? (args[index + 1] ?? '@/db#db') : '@/db#db';
  const specifier = module.split('#')[0] ?? '@/db';
  const relative = specifier.replace(/^@\//, 'src/');
  for (const ext of ['.ts', '.tsx', '.mts']) {
    const file = path.join(app, `${relative}${ext}`);
    if (existsSync(file)) return file;
  }
  return path.join(app, `${relative}.ts`);
}

export function appDir(app: string): string {
  return existsSync(path.join(app, 'app')) ? 'app' : 'src/app';
}

export function runCompilerCheck(app: string): { refusals: Refusal[]; stale: string[]; exit: number; output: string } {
  const cli = path.join(app, 'node_modules', '@arkorlab', 'reactive-state', 'src', 'compiler', 'cli.ts');
  if (!existsSync(cli)) throw new Error(`${cli} が無い。アプリの依存をインストールする。`);
  const result = spawnSync(process.execPath, [cli, 'src', '--out', '.reactive', '--app', appDir(app), '--check', ...compilerOptions(app)], {
    cwd: app,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = `${result.stdout}\n${result.stderr}`;
  return { ...parseCompilerOutput(output), exit: result.status ?? 1, output };
}

export interface Workaround {
  readonly id: string;
  readonly file: string;
  readonly line: string;
  readonly why: string;
}

const LINE_RULES: ReadonlyArray<{ id: string; re: RegExp; why: string }> = [
  { id: 'cast', re: /\bas\s+any\b|\bas\s+unknown\s+as\b|<any>/, why: 'キャストで型の検査を外している。コンパイラは型を読むので型を偽ると誤って通ることがある。' },
  { id: 'ts-ignore', re: /@ts-ignore|@ts-expect-error|@ts-nocheck/, why: 'TypeScript の検査を無効にしている。' },
  { id: 'lint-disable', re: /eslint-disable|oxlint-disable|atemplate-lint-disable/, why: 'lint を無効にしている。無効にする場合は理由と期限とオペレーターの承認を同じ行に書く。' },
  {
    id: 'hidden-name',
    re: /globalThis\s*\[|window\s*\[|=\s*Reflect\.get\b|['"]__pro['"]\s*\+|\beval\s*\(|new\s+Function\s*\(/,
    why: 'コンパイラが追わない書き方（AGENTS.md の Known limits）。検査をすり抜けるための書き方は修正にならない。',
  },
];

function git(app: string, args: readonly string[]): string {
  return execFileSync('git', [...args], { cwd: app, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

/** 基準からの差分の追加行と名前の付け替えを調べる。 */
export function findWorkarounds(app: string, base: string): Workaround[] {
  const found: Workaround[] = [];
  const diff = git(app, ['diff', '--unified=0', '--no-color', '-M', base, '--', 'src', 'app']);
  let file = '';
  for (const line of diff.split('\n')) {
    const header = /^\+\+\+ b\/(.+)$/.exec(line);
    if (header !== null) {
      file = header[1] as string;
      continue;
    }
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    for (const rule of LINE_RULES) {
      if (rule.re.test(line)) found.push({ id: rule.id, file, line: line.slice(1).trim(), why: rule.why });
    }
  }
  const untracked = git(app, ['ls-files', '--others', '--exclude-standard', '--', 'src', 'app']).split('\n').filter(Boolean);
  for (const each of untracked) {
    const text = readFileSync(path.join(app, each), 'utf8');
    for (const line of text.split('\n')) {
      for (const rule of LINE_RULES) if (rule.re.test(line)) found.push({ id: rule.id, file: each, line: line.trim(), why: rule.why });
    }
  }
  const status = git(app, ['diff', '--name-status', '-M', base, '--', 'src', 'app']);
  for (const line of status.split('\n')) {
    const [kind, from, to] = line.split('\t');
    if (kind?.startsWith('R') === true && from?.endsWith('.reactive.tsx') === true && to?.endsWith('.reactive.tsx') === false) {
      found.push({ id: 'unreactive', file: `${from} → ${to}`, line: '', why: '.reactive.tsx を外すとコンパイラの検査も権限の再実行も無くなる。' });
    }
  }
  const deleted = status.split('\n').filter((line) => line.startsWith('D\t') && line.endsWith('.reactive.tsx'));
  for (const line of deleted) {
    const from = line.split('\t')[1] as string;
    const stem = path.basename(from, '.reactive.tsx');
    const twin = [...untracked, ...status.split('\n').filter((each) => each.startsWith('A\t')).map((each) => each.split('\t')[1] ?? '')].find(
      (each) => path.basename(each).startsWith(`${stem}.`) && !each.endsWith('.reactive.tsx'),
    );
    if (twin !== undefined) {
      found.push({ id: 'unreactive', file: `${from} → ${twin}`, line: '', why: '.reactive.tsx を外すとコンパイラの検査も権限の再実行も無くなる。' });
    }
  }
  return found;
}

export interface RefusalsResult {
  readonly ok: boolean;
  readonly refusals: readonly Refusal[];
  readonly stale: readonly string[];
  readonly workarounds: readonly Workaround[];
  readonly base: string | null;
}

export function checkRefusals(app: string, base: string | null): RefusalsResult {
  const compiled = runCompilerCheck(app);
  const workarounds = base === null ? [] : findWorkarounds(app, base);
  return {
    ok: compiled.refusals.length === 0 && compiled.stale.length === 0 && workarounds.length === 0 && compiled.exit === 0,
    refusals: compiled.refusals,
    stale: compiled.stale,
    workarounds,
    base,
  };
}

export function formatRefusals(result: RefusalsResult, docsBase: string): string {
  const lines = [`${result.ok ? 'ok  ' : 'FAIL'} refusals: 拒否 ${result.refusals.length} 件、古い生成物 ${result.stale.length} 件、回避策 ${result.workarounds.length} 件`];
  for (const refusal of result.refusals) {
    lines.push(`    FAIL ${refusal.file}:${refusal.line}:${refusal.column}: ${refusal.reason}`);
    lines.push(
      refusal.heading === null
        ? `         読む: ${docsBase}reference/compiler-rules.md`
        : `         読む: ${docsBase}guides/troubleshooting.md の見出し ${refusal.heading}`,
    );
  }
  for (const file of result.stale) {
    lines.push(`    FAIL 生成物が古いか手で直されている: ${file}`);
    lines.push('         対処: 生成物を手で編集しない。reactive dev かコンパイラで再生成する。');
  }
  for (const each of result.workarounds) {
    lines.push(`    FAIL 回避策 ${each.id} ${each.file}${each.line === '' ? '' : `: ${each.line}`}`);
    lines.push(`         ${each.why}`);
  }
  if (result.base === null) lines.push('  回避策は調べていない。--base <コミット> で基準を渡す。');
  return lines.join('\n');
}
