import { existsSync } from 'node:fs';
import path from 'node:path';
import type { ParseArgsOptionsConfig } from 'node:util';

import { alive, createFixture, instanceDoctor, launch, loadConfig, readLaunch, runId, stop, VERIFIERS } from '@atemplate/verify';

import { doctor, failed, formatReport } from './doctor.ts';
import { quick, type Hook } from './quick.ts';
import { writeRules } from './rules.ts';
import { formatUpgrade, upgrade } from './upgrade.ts';

export type Values = Record<string, string | boolean | string[] | undefined>;

export interface Command {
  readonly summary: string;
  readonly help: string;
  readonly options: ParseArgsOptionsConfig;
  readonly run: (values: Values, positionals: readonly string[]) => Promise<number> | number;
}

export function text(values: Values, key: string, fallback: string): string {
  const value = values[key];
  return typeof value === 'string' ? value : fallback;
}

const log = (line: string): void => console.error(`[atemplate] ${line}`);

export function evidenceDir(values: Values, app: string): string {
  return path.resolve(text(values, 'out', path.join(app, '.atemplate', 'evidence', runId())));
}

export function baseUrl(values: Values, app: string): string {
  const url = text(values, 'url', readLaunch(app)?.url ?? '');
  if (url === '') throw new Error('URL がわからない。atemplate launch で立てるか --url で渡す。');
  return url;
}

/** ブラウザで動かす検証。立てたインスタンスが要る。 */
const BROWSER_CHECKS = new Set(['two-users', 'matrix', 'limits']);

function isGitRepo(app: string): boolean {
  return existsSync(path.join(app, '.git'));
}

/** 設定にある検証を速い順に並べる。 */
export function planAll(app: string, values: Values): string[] {
  const raw = loadConfig(app).raw;
  const plan = ['refusals', 'bundle'];
  if (raw.routes !== undefined) plan.push('ppr');
  if (existsSync(path.join(app, 'node_modules', '@stayingupwind', 'adapter'))) plan.push('arkor');
  if (Array.isArray(raw.twoUsers) && raw.twoUsers.length > 0) plan.push('two-users');
  if (Array.isArray(raw.matrix) && raw.matrix.length > 0) plan.push('matrix');
  if (Array.isArray(raw.limits) && raw.limits.length > 0) plan.push('limits');
  if (values['skip-build'] === true) return plan.filter((name) => !['bundle', 'ppr', 'arkor'].includes(name));
  return plan;
}

export const COMMANDS: Record<string, Command> = {
  doctor: {
    summary: '版と構成を確かめ、読むドキュメントの URL を出す',
    help: [
      '使い方: atemplate doctor [--app <dir>] [--json]',
      '',
      'Next.js・React・Node・reactive-state・Upwind・pstack の版と構成を確かめる。',
      '対応していなければ終了コード 1 で止まる。',
      '入っている版に合うドキュメントの raw URL も出す。',
    ].join('\n'),
    options: { app: { type: 'string' }, json: { type: 'boolean' } },
    run(values) {
      const report = doctor({ app: text(values, 'app', process.cwd()) });
      console.log(values.json === true ? JSON.stringify(report, null, 2) : formatReport(report));
      return failed(report) ? 1 : 0;
    },
  },
  rules: {
    summary: 'atemplate/rules の元を Claude Code・Cursor・Codex の場所に書き出す',
    help: [
      '使い方: atemplate rules [--app <dir>] [--check]',
      '',
      '.claude/rules/atemplate-*.md（paths）、.cursor/rules/atemplate-*.mdc（globs）、AGENTS.md の atemplate の段を書く。',
      '--check は書かずに古いものを出して終了コード 1 にする。',
    ].join('\n'),
    options: { app: { type: 'string' }, check: { type: 'boolean' } },
    run(values) {
      const app = path.resolve(text(values, 'app', process.cwd()));
      const docsBase = doctor({ app }).docs.reactiveState?.base ?? 'https://raw.githubusercontent.com/arkorlab/reactive-state/main/docs/';
      const check = values.check === true;
      const changed = writeRules(app, docsBase, check);
      if (changed.length === 0) console.log('ルールの書き出しは最新');
      else console.log(`${check ? '古い' : '書いた'}: ${changed.join(', ')}`);
      return check && changed.length > 0 ? 1 : 0;
    },
  },
  upgrade: {
    summary: '対応表に沿って版を上げ、管理ファイルを 3-way マージで更新する',
    help: [
      '使い方: atemplate upgrade [--app <dir>] [--to <atemplate の ref>] [--local <atemplate のリポジトリ>]',
      '',
      'アプリを作ったときの雛形（atemplate/manifest.json の atemplateRef）と上げる先の雛形とアプリの今のファイルを比べる。',
      '直していない管理ファイルは新しい雛形にする。直したものは git merge-file で混ぜ、ぶつかったら印を残して終了コード 1。',
      'package.json は雛形が持つ依存とスクリプトだけをキーごとに更新する。src/ には触らない。',
    ].join('\n'),
    options: { app: { type: 'string' }, to: { type: 'string' }, local: { type: 'string' } },
    async run(values) {
      const app = path.resolve(text(values, 'app', process.cwd()));
      const local = typeof values.local === 'string' ? path.resolve(values.local) : undefined;
      const report = await upgrade({ app, to: text(values, 'to', local === undefined ? 'main' : 'local'), ...(local === undefined ? {} : { local }) });
      console.log(formatUpgrade(report));
      return report.files.some((each) => each.result === 'conflict') ? 1 : 0;
    },
  },
  quick: {
    summary: '完了の前に、変えたファイルに関わる速い検査だけを回す（フック用）',
    help: [
      '使い方: atemplate quick [--app <dir>] [--hook claude|cursor]',
      '',
      '型検査、変えたファイルの lint、関わるテスト、コンパイラの --check、ルールの書き出しの古さを見る。',
      '--hook claude は通らなければ終了コード 2 で stderr に出す（Claude Code の Stop フック）。',
      '--hook cursor は通らなければ followup_message を出す（Cursor の stop フック）。',
    ].join('\n'),
    options: { app: { type: 'string' }, hook: { type: 'string' } },
    run(values) {
      const app = path.resolve(text(values, 'app', process.cwd()));
      const hook = values.hook === 'claude' || values.hook === 'cursor' ? (values.hook as Hook) : null;
      const docsBase = doctor({ app }).docs.reactiveState?.base ?? 'https://raw.githubusercontent.com/arkorlab/reactive-state/main/docs/';
      return quick(app, hook, docsBase);
    },
  },
  fixture: {
    summary: 'reactive-state の fixture アプリを検証用に作る',
    help: [
      '使い方: atemplate fixture <dir> [--ref <commit>]',
      '',
      'reactive-state を固定したコミットから取ってきて pack し、fixtures/next-project-todo を動くアプリにする。',
      '.atemplate/config.json と .atemplate/verify.json も書く。取ってきたものは ~/.cache/atemplate に置く（ATEMPLATE_CACHE で変えられる）。',
    ].join('\n'),
    options: { ref: { type: 'string' } },
    run(values, positionals) {
      const dir = positionals[0];
      if (dir === undefined) {
        console.error('作る場所を渡す: atemplate fixture <dir>');
        return 2;
      }
      const ref = values.ref;
      const created = createFixture({ dir, log, ...(typeof ref === 'string' ? { ref } : {}) });
      console.log(created);
      return 0;
    },
  },
  launch: {
    summary: 'reactive dev を検証用に立てて使える状態まで待つ',
    help: [
      '使い方: atemplate launch [--app <dir>] [--port 3100] [--fresh]',
      '',
      '使える状態は GET / が 200 を返し authority が動き出したときとする。',
      '--fresh は .data/authority を消して seed からやり直す。',
      '同じアプリで 2 つは立てない。止めるのは atemplate cleanup。',
    ].join('\n'),
    options: { app: { type: 'string' }, port: { type: 'string' }, fresh: { type: 'boolean' } },
    async run(values) {
      const state = await launch({
        app: text(values, 'app', process.cwd()),
        port: Number(text(values, 'port', '3100')),
        fresh: values.fresh === true,
      });
      console.log(JSON.stringify(state, null, 2));
      return 0;
    },
  },
  cleanup: {
    summary: 'atemplate launch が立てたプロセスを止める。証拠は消さない',
    help: '使い方: atemplate cleanup [--app <dir>]\n\nlaunch.json の pid のグループだけを止める。名前では止めない。',
    options: { app: { type: 'string' } },
    run(values) {
      const app = text(values, 'app', process.cwd());
      console.log(stop(app) ? '止めた' : '立てたものは無い');
      return 0;
    },
  },
  verify: {
    summary: '検証を動かす（doctor / two-users ほか）',
    help: [
      '使い方: atemplate verify [<check>] [--app <dir>] [--url <base>] [--out <dir>] [--only <id>] [--base <ref>]',
      '',
      '<check> を省くと設定にある検証を全部回す。立てたインスタンスが無ければ立てて最後に止める。',
      '',
      '検証:',
      '  doctor      立てたインスタンスが検証に使えるかを読むだけで調べる',
      ...Object.entries(VERIFIERS).map(([name, verifier]) => `  ${name.padEnd(11)} ${verifier.summary}`),
      '',
      '設定はアプリの .atemplate/verify.json。証拠は --out（既定は .atemplate/evidence/<時刻>）に残る。',
    ].join('\n'),
    options: {
      app: { type: 'string' },
      url: { type: 'string' },
      out: { type: 'string' },
      only: { type: 'string' },
      dir: { type: 'string' },
      base: { type: 'string' },
      port: { type: 'string' },
      'skip-build': { type: 'boolean' },
      json: { type: 'boolean' },
    },
    async run(values, positionals) {
      const app = path.resolve(text(values, 'app', process.cwd()));
      const check = positionals[0] ?? 'all';
      if (check === 'doctor') {
        const result = await instanceDoctor(app);
        console.log(result.lines.join('\n'));
        return result.ok ? 0 : 1;
      }
      const names = check === 'all' ? planAll(app, values) : [check];
      const unknown = names.find((name) => VERIFIERS[name] === undefined);
      if (unknown !== undefined) {
        console.error(`知らない検証: ${unknown}。atemplate verify --help`);
        return 2;
      }
      const out = evidenceDir(values, app);
      const only = typeof values.only === 'string' ? values.only : undefined;
      const docsBase = doctor({ app }).docs.reactiveState?.base ?? 'https://raw.githubusercontent.com/arkorlab/reactive-state/main/docs/';
      const needsBrowser = names.some((name) => BROWSER_CHECKS.has(name));
      const running = readLaunch(app);
      const launchedHere = needsBrowser && typeof values.url !== 'string' && (running === null || !alive(running.pid));
      if (launchedHere) {
        log('検証用に reactive dev を立てる');
        await launch({ app, port: Number(text(values, 'port', '3100')), fresh: true });
      }
      const options = check === 'all' && typeof values.base !== 'string' && isGitRepo(app) ? { ...values, base: 'HEAD' } : values;
      let ok = true;
      const data: Record<string, unknown> = {};
      try {
        for (const name of names) {
          const verifier = VERIFIERS[name] as (typeof VERIFIERS)[string];
          const outcome = await verifier.run({ app, config: () => loadConfig(app), url: () => baseUrl(values, app), out, only, options, docsBase });
          data[name] = outcome.data;
          ok &&= outcome.ok;
          if (values.json !== true) console.log(outcome.text);
        }
      } finally {
        if (launchedHere) stop(app);
      }
      if (values.json === true) console.log(JSON.stringify(data, null, 2));
      if (names.length > 1) console.log(`${ok ? 'ok  ' : 'FAIL'} atemplate verify: ${names.join(', ')}（証拠: ${out}）`);
      return ok ? 0 : 1;
    },
  },
};
