/**
 * 検証が写す reactive-state の版を用意する。
 * --reactive-state か ATEMPLATE_REACTIVE_STATE で手元の checkout を渡せる。
 * 無ければ固定したコミットをキャッシュに取る。依存は pnpm で入れる。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { cacheDir } from './tools.ts';

export const REACTIVE_STATE = {
  repo: 'https://github.com/arkorlab/reactive-state.git',
  commit: '68a038d84d5bd34d53fa02a7b06cdea454b86cee',
  pnpm: 'pnpm@12.16.1',
} as const;

export interface Checkout {
  readonly root: string;
  readonly packageDir: string;
  readonly fixtureSrc: string;
  readonly commit: string;
}

function run(command: string, args: readonly string[], cwd: string): string {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (result.error !== undefined || result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} に失敗した (${cwd}): ${result.stderr || result.error?.message}`);
  }
  return result.stdout.trim();
}

function checkoutAt(root: string): Checkout {
  return {
    root,
    packageDir: path.join(root, 'packages', 'reactive-state'),
    fixtureSrc: path.join(root, 'fixtures', 'next-project-todo', 'src'),
    commit: run('git', ['rev-parse', 'HEAD'], root),
  };
}

function install(root: string, log: (line: string) => void): void {
  const marker = path.join(root, 'node_modules', '.atemplate-formal-installed');
  if (existsSync(marker)) return;
  log(`reactive-state の依存を ${REACTIVE_STATE.pnpm} で入れます。`);
  run('npx', ['-y', REACTIVE_STATE.pnpm, 'install', '--frozen-lockfile'], root);
  writeFileSync(marker, `${REACTIVE_STATE.commit}\n`);
}

/** 手元の checkout かキャッシュに取った固定のコミット。 */
export function ensureReactiveState(given: string | undefined, log: (line: string) => void): Checkout {
  const local = given ?? process.env['ATEMPLATE_REACTIVE_STATE'];
  if (local !== undefined) {
    const checkout = checkoutAt(path.resolve(local));
    if (checkout.commit !== REACTIVE_STATE.commit) {
      log(`注意: ${local} は ${checkout.commit.slice(0, 7)} にある。モデルが写したのは ${REACTIVE_STATE.commit.slice(0, 7)}。`);
    }
    if (!existsSync(path.join(checkout.root, 'node_modules'))) install(checkout.root, log);
    return checkout;
  }
  const root = path.join(cacheDir(), 'reactive-state', REACTIVE_STATE.commit);
  if (!existsSync(path.join(root, '.git'))) {
    log(`reactive-state ${REACTIVE_STATE.commit.slice(0, 7)} を取ります。`);
    mkdirSync(root, { recursive: true });
    run('git', ['init', '-q'], root);
    run('git', ['remote', 'add', 'origin', REACTIVE_STATE.repo], root);
    run('git', ['fetch', '-q', '--depth', '1', 'origin', REACTIVE_STATE.commit], root);
    run('git', ['checkout', '-q', 'FETCH_HEAD'], root);
  }
  install(root, log);
  return checkoutAt(root);
}
