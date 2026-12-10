import type { VerifyConfig } from './config.ts';
import { formatTwoUsers, runTwoUsers } from './two-users.ts';

export interface VerifyContext {
  readonly app: string;
  readonly config: () => VerifyConfig;
  readonly url: () => string;
  readonly out: string;
  readonly only: string | undefined;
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
};
