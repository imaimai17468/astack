/**
 * atemplate verify formal: アプリの権限チェックと domain の権限の関数からアプリ用のモデルを生成し、TLC で検査する。
 * 実行部は formal/run.ts。アプリでは atemplate/bin/sync.mjs が atemplate/vendor/atemplate/formal に配置する。
 *
 * 手で書いた TLA+ のモデル（reactive-state の約束）はアプリに依存しないため実行しない。
 * それらは atemplate のリポジトリの CI が、固定したバージョンに対して検査している。
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const FORMAL_EXPECT = path.join('.atemplate', 'formal.expect.json');

/** formal/run.ts の場所。アプリの vendor と atemplate のリポジトリの順に探す。 */
export function findFormalRunner(cliSrc: string = import.meta.dirname): string | null {
  const candidates = [
    path.join(cliSrc, '..', '..', 'formal', 'run.ts'),
    path.join(cliSrc, '..', '..', '..', 'formal', 'run.ts'),
  ];
  return candidates.find((file) => existsSync(file)) ?? null;
}

export interface FormalStep {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
}

export type FormalPlan = { readonly ok: true; readonly steps: readonly FormalStep[] } | { readonly ok: false; readonly message: string };

/** 実行する手順を決める。必要なファイルが無ければ理由を返す。 */
export function planFormal(app: string, runner: string | null): FormalPlan {
  if (runner === null) {
    return { ok: false, message: 'formal/run.ts が見つからない。pnpm install を実行すると preinstall が atemplate/vendor/atemplate/formal を配置する。' };
  }
  if (!existsSync(path.join(app, FORMAL_EXPECT))) {
    return { ok: false, message: `${FORMAL_EXPECT} が無い。期待の表を書く。書き方は atemplate-formal スキルの「アプリ用のモデル」を参照する。` };
  }
  if (!existsSync(path.join(app, 'src'))) {
    return { ok: false, message: `${path.join(app, 'src')} が無い。アプリのルートで実行するか --app でパスを指定する。` };
  }
  const formalDir = path.dirname(runner);
  const steps: FormalStep[] = [];
  if (!existsSync(path.join(formalDir, 'node_modules'))) {
    steps.push({ command: 'npm', args: ['ci', '--prefix', formalDir, '--no-audit', '--no-fund'], cwd: app });
  }
  steps.push({
    command: process.execPath,
    args: [runner, '--app', 'src', '--expect', FORMAL_EXPECT, '--only', 'AppPermissions'],
    cwd: app,
  });
  return { ok: true, steps };
}

/** 手順を順に実行する。1 つでも失敗すれば 1 を返す。 */
export function runFormal(app: string, runner: string | null = findFormalRunner()): number {
  const plan = planFormal(app, runner);
  if (!plan.ok) {
    console.error(`FAIL atemplate verify formal: ${plan.message}`);
    return 1;
  }
  for (const step of plan.steps) {
    const result = spawnSync(step.command, [...step.args], { cwd: step.cwd, stdio: 'inherit' });
    if (result.status !== 0) {
      console.error(`FAIL atemplate verify formal: ${step.command} ${step.args.join(' ')} が終了コード ${result.status ?? 'なし'} で終了した。`);
      return 1;
    }
  }
  return 0;
}
