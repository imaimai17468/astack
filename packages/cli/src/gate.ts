/**
 * push の前の検証の記録（#21）。
 *
 * - atemplate ready: pnpm check、pnpm build、atemplate verify、atemplate verify formal を順に実行する。
 *   すべて成功し、実行の前後で作業ツリーが変わっていなければ .atemplate/passed/<tree>.json に記録する。
 * - atemplate prepush: git の pre-push フックから実行する。push するコミットの tree に記録が無ければ失敗にする。
 *
 * 記録は tree sha で照合する。記録した内容と同じ内容のコミットだけが push できる。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const HOOKS_PATH = 'atemplate/hooks';

function git(app: string, args: readonly string[], env?: NodeJS.ProcessEnv): string {
  return execFileSync('git', [...args], { cwd: app, encoding: 'utf8', env: env ?? process.env, maxBuffer: 64 * 1024 * 1024 }).trim();
}

/** 作業ツリー（追跡していない新しいファイルを含み、.gitignore の対象を除く）の tree sha。 */
export function workingTree(app: string): string {
  const work = mkdtempSync(path.join(tmpdir(), 'atemplate-index-'));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: path.join(work, 'index') };
    try {
      git(app, ['read-tree', 'HEAD'], env);
    } catch {
      // コミットが無いリポジトリでは空のインデックスから始める。
    }
    git(app, ['add', '-A'], env);
    return git(app, ['write-tree'], env);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const passedDir = (app: string): string => path.join(app, '.atemplate', 'passed');

export function recordPassed(app: string, tree: string, steps: readonly string[]): string {
  mkdirSync(passedDir(app), { recursive: true });
  const file = path.join(passedDir(app), `${tree}.json`);
  writeFileSync(file, `${JSON.stringify({ tree, at: new Date().toISOString(), steps }, null, 2)}\n`);
  return file;
}

export function hasPassed(app: string, tree: string): boolean {
  return existsSync(path.join(passedDir(app), `${tree}.json`));
}

export const READY_STEPS: ReadonlyArray<{ readonly name: string; readonly command: string; readonly args: readonly string[] }> = [
  { name: 'pnpm check', command: 'pnpm', args: ['check'] },
  { name: 'pnpm build', command: 'pnpm', args: ['build'] },
  { name: 'atemplate verify', command: 'pnpm', args: ['-s', 'atemplate', 'verify'] },
  { name: 'atemplate verify formal', command: 'pnpm', args: ['-s', 'atemplate', 'verify', 'formal'] },
];

export function ready(app: string): number {
  const before = workingTree(app);
  for (const step of READY_STEPS) {
    console.error(`[atemplate ready] ${step.name}`);
    const result = spawnSync(step.command, [...step.args], { cwd: app, stdio: 'inherit' });
    if (result.status !== 0) {
      console.error(`FAIL atemplate ready: ${step.name} が終了コード ${result.status ?? 'なし'} で終了した。修正してから再実行する。`);
      return 1;
    }
  }
  const after = workingTree(app);
  if (after !== before) {
    console.error('FAIL atemplate ready: 実行中に作業ツリーが変わった。変更を確認してから再実行する。');
    return 1;
  }
  const file = recordPassed(app, after, READY_STEPS.map((step) => step.name));
  console.log(`ok   atemplate ready: すべての検証が通った（記録: ${path.relative(app, file)}）。この内容のコミットを push できる。`);
  return 0;
}

export interface PushCheck {
  readonly ok: boolean;
  readonly message: string;
}

/** pre-push の標準入力（<local ref> <local sha> <remote ref> <remote sha> の行）を照合する。 */
export function checkPrePush(app: string, input: string): PushCheck {
  const missing: string[] = [];
  for (const line of input.split('\n')) {
    const [localRef, localSha] = line.trim().split(/\s+/);
    if (localRef === undefined || localSha === undefined || /^0+$/.test(localSha)) continue;
    const tree = git(app, ['rev-parse', `${localSha}^{tree}`]);
    if (!hasPassed(app, tree)) missing.push(`${localRef}（${localSha.slice(0, 12)}）`);
  }
  if (missing.length === 0) return { ok: true, message: '' };
  return {
    ok: false,
    message: [
      `push するコミットの内容で検証が通った記録が無い: ${missing.join(', ')}`,
      '変更をコミットしてから pnpm atemplate ready を実行し、すべて通ってから push する。',
    ].join('\n'),
  };
}
