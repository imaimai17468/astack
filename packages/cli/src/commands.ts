import path from 'node:path';
import type { ParseArgsOptionsConfig } from 'node:util';

import { createFixture, instanceDoctor, launch, loadConfig, readLaunch, runId, stop, VERIFIERS } from '@astack/verify';

import { doctor, failed, formatReport } from './doctor.ts';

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

const log = (line: string): void => console.error(`[astack] ${line}`);

export function evidenceDir(values: Values, app: string): string {
  return path.resolve(text(values, 'out', path.join(app, '.astack', 'evidence', runId())));
}

export function baseUrl(values: Values, app: string): string {
  const url = text(values, 'url', readLaunch(app)?.url ?? '');
  if (url === '') throw new Error('URL がわからない。astack launch で立てるか --url で渡す。');
  return url;
}

export const COMMANDS: Record<string, Command> = {
  doctor: {
    summary: '版と構成を確かめ、読むドキュメントの URL を出す',
    help: [
      '使い方: astack doctor [--app <dir>] [--json]',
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
  fixture: {
    summary: 'reactive-state の fixture アプリを検証用に作る',
    help: [
      '使い方: astack fixture <dir> [--ref <commit>]',
      '',
      'reactive-state を固定したコミットから取ってきて pack し、fixtures/next-project-todo を動くアプリにする。',
      '.astack/config.json と .astack/verify.json も書く。取ってきたものは ~/.cache/astack に置く（ASTACK_CACHE で変えられる）。',
    ].join('\n'),
    options: { ref: { type: 'string' } },
    run(values, positionals) {
      const dir = positionals[0];
      if (dir === undefined) {
        console.error('作る場所を渡す: astack fixture <dir>');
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
      '使い方: astack launch [--app <dir>] [--port 3100] [--fresh]',
      '',
      '使える状態は GET / が 200 を返し authority が動き出したときとする。',
      '--fresh は .data/authority を消して seed からやり直す。',
      '同じアプリで 2 つは立てない。止めるのは astack cleanup。',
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
    summary: 'astack launch が立てたプロセスを止める。証拠は消さない',
    help: '使い方: astack cleanup [--app <dir>]\n\nlaunch.json の pid のグループだけを止める。名前では止めない。',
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
      '使い方: astack verify <check> [--app <dir>] [--url <base>] [--out <dir>] [--only <id>]',
      '',
      '検証:',
      '  doctor      立てたインスタンスが検証に使えるかを読むだけで調べる',
      ...Object.entries(VERIFIERS).map(([name, verifier]) => `  ${name.padEnd(11)} ${verifier.summary}`),
      '',
      '設定はアプリの .astack/verify.json。証拠は --out（既定は .astack/evidence/<時刻>）に残る。',
    ].join('\n'),
    options: {
      app: { type: 'string' },
      url: { type: 'string' },
      out: { type: 'string' },
      only: { type: 'string' },
      dir: { type: 'string' },
      base: { type: 'string' },
      json: { type: 'boolean' },
    },
    async run(values, positionals) {
      const app = path.resolve(text(values, 'app', process.cwd()));
      const check = positionals[0];
      if (check === 'doctor') {
        const result = await instanceDoctor(app);
        console.log(result.lines.join('\n'));
        return result.ok ? 0 : 1;
      }
      const verifier = check === undefined ? undefined : VERIFIERS[check];
      if (verifier === undefined) {
        console.error(`知らない検証: ${check ?? '無し'}。astack verify --help`);
        return 2;
      }
      const out = evidenceDir(values, app);
      const only = typeof values.only === 'string' ? values.only : undefined;
      const outcome = await verifier.run({ app, config: () => loadConfig(app), url: () => baseUrl(values, app),
        out,
        only,
        options: values,
        docsBase: doctor({ app }).docs.reactiveState?.base ?? 'https://raw.githubusercontent.com/arkorlab/reactive-state/main/docs/',
      });
      console.log(values.json === true ? JSON.stringify(outcome.data, null, 2) : outcome.text);
      return outcome.ok ? 0 : 1;
    },
  },
};
