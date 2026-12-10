import type { VerifyConfig } from './config.ts';
import path from 'node:path';

import { evidence } from './browser.ts';
import { buildWithSourceMaps, formatBundle, loadRules, scanStatic } from './bundle.ts';
import { formatMatrix, runMatrix } from './matrix.ts';
import { formatTwoUsers, runTwoUsers } from './two-users.ts';

export interface VerifyContext {
  readonly app: string;
  readonly config: () => VerifyConfig;
  readonly url: () => string;
  readonly out: string;
  readonly only: string | undefined;
  readonly options: Readonly<Record<string, string | boolean | string[] | undefined>>;
}

export interface Outcome {
  readonly ok: boolean;
  readonly text: string;
  readonly data: unknown;
}

export interface Verifier {
  readonly summary: string;
  readonly run: (context: VerifyContext) => Promise<Outcome>;
}

export const VERIFIERS: Record<string, Verifier> = {
  'two-users': {
    summary: '2 人 × 2 タブで許された人にだけ更新が届くかを確かめる',
    async run(context) {
      const results = await runTwoUsers(context.config(), context.url(), context.out, context.only);
      if (results.length === 0) return { ok: false, text: 'twoUsers のシナリオが無い', data: results };
      return { ok: results.every((each) => each.ok), text: formatTwoUsers(results), data: results };
    },
  },
  matrix: {
    summary: '権限マトリクスの全組み合わせを画面と送り直しで試す',
    async run(context) {
      const results = await runMatrix(context.config(), context.url(), context.out, context.only);
      if (results.length === 0) return { ok: false, text: 'matrix が無い', data: results };
      return { ok: results.every((each) => each.ok), text: formatMatrix(results), data: results };
    },
  },
  bundle: {
    summary: 'ブラウザに配る JS にサーバーのモジュールと秘密が無いかを調べる',
    async run(context) {
      const config = context.config();
      const rules = loadRules(config.raw);
      const dir = context.options.dir;
      const log = (line: string): void => console.error(`[astack] ${line}`);
      const built = typeof dir === 'string' ? null : buildWithSourceMaps(context.app, log);
      const staticDir = typeof dir === 'string' ? path.resolve(dir) : path.join(built as string, '.next', 'static');
      const result = scanStatic(staticDir, built ?? context.app, rules, context.app);
      evidence(path.join(context.out, 'bundle')).json('result.json', result);
      if (result.scanned.maps === 0 && typeof dir !== 'string') {
        return { ok: false, text: `${formatBundle(result)}\n  ソースマップが無い。どのモジュールが入ったかを確かめられない。`, data: result };
      }
      return { ok: result.ok, text: formatBundle(result), data: result };
    },
  },
};
