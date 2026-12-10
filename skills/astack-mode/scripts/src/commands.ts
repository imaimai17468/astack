import type { ParseArgsOptionsConfig } from 'node:util';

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
};
