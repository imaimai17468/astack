/**
 * reactive-state の本物のコンパイラに作ったコンポーネントを渡して確かめる。
 * 性質: コンパイラが受け入れたならブラウザ向けの出力にサーバー部の値もサーバーのモジュールも無い。
 * (拒否するのは構わない。拒否は「ブラウザに残さない」ための正しい答えの 1 つ。)
 *
 * TLA+ のモデルにはしない。この約束は順番の問題ではない。コンパイラという 1 つの関数の
 * すべての入力についての約束である。手で書いたモデルはコンパイラの数百のファイルを写せない。
 * そこで本物のコンパイラを作った入力で何度も動かす。pstack の create-formal-verification-skill が
 * 検証器の無い言語について求めるやり方 (手のモデルではなく本物のコードを生成した入力で試す) に従う。
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import fc from 'fast-check';

import { isBrowserOutput, leaks, type Probe, probeArbitrary, probeSource } from './probe.ts';

const PROBE_FILE = 'components/atemplate-probe.reactive.tsx';

/** 試し方そのものの誤り。漏れとは分ける。 */
class HarnessError extends Error {}

interface CompilerModule {
  compileApp(options: { srcDir: string; outDir: string; appDir: string; api?: unknown }): {
    outputs: ReadonlyMap<string, string>;
    refusals: readonly { message: string }[];
  };
  openTypeScript(): { [Symbol.dispose](): void };
}

export interface PropertyOptions {
  /** reactive-state の packages/reactive-state。 */
  readonly packageDir: string;
  /** コンパイラの src。壊した版では写しを渡す。 */
  readonly compilerSrc: string;
  readonly runs: number;
  readonly seed: number;
}

export interface PropertyResult {
  /** pass: 漏れなし。leak: 受け入れた出力にサーバーの値が残った。error: 試し方の誤り。 */
  readonly outcome: 'pass' | 'leak' | 'error';
  readonly runs: number;
  readonly accepted: number;
  readonly refused: number;
  readonly counterexample: string | null;
  readonly leaked: readonly string[];
  readonly message: string;
}

/**
 * 壊した版のコンパイラを作る: reads.ts の「server part の値をブラウザが読む」拒否を外す。
 * 写しは package の中に置く (typescript などの依存がそこから解ける)。
 */
export function brokenCompilerCopy(packageDir: string): string {
  const copy = mkdtempSync(path.join(packageDir, '.atemplate-broken-src-'));
  cpSync(path.join(packageDir, 'src'), copy, { recursive: true });
  const file = path.join(copy, 'compiler', 'reads.ts');
  const text = readFileSync(file, 'utf8');
  const pattern = /case 'server': \{\n\s*state\.fail\(\n[^;]*?is computed in the server part, on the authority[\s\S]*?\);\n\s*break;\n\s*\}/;
  const matches = text.match(new RegExp(pattern.source, 'g')) ?? [];
  if (matches.length !== 1) {
    rmSync(copy, { recursive: true, force: true });
    throw new Error(`reads.ts の server の拒否が ${matches.length} 箇所ある。1 箇所のはず。コンパイラが変わったので壊し方を直す。`);
  }
  writeFileSync(file, text.replace(pattern, "case 'server': {\n      state.browser.add(identifier, space);\n      break;\n    }"));
  return copy;
}

function application(packageDir: string): { root: string; src: string; out: string; appDir: string } {
  const root = mkdtempSync(path.join(packageDir, '.atemplate-formal-app-'));
  const src = path.join(root, 'src');
  cpSync(path.resolve(packageDir, '../../fixtures/next-project-todo/src'), src, { recursive: true });
  writeFileSync(path.join(root, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      allowImportingTsExtensions: true,
      jsx: 'react-jsx',
      paths: { '@/*': ['./src/*'], 'framework/*': ['../src/framework/*.ts'] },
    },
    extends: '../../../tsconfig.base.json',
  }));
  return { root, src, out: path.join(root, '.reactive'), appDir: path.join(src, 'app') };
}

export async function runCompilerProperty(options: PropertyOptions): Promise<PropertyResult> {
  const compiler = (await import(pathToFileURL(path.join(options.compilerSrc, 'compiler', 'index.ts')).href)) as CompilerModule;
  const app = application(options.packageDir);
  let accepted = 0;
  let refused = 0;
  let leaked: string[] = [];
  using api = compiler.openTypeScript();
  const check = (probe: Probe): boolean => {
    const source = probeSource(probe);
    writeFileSync(path.join(app.src, PROBE_FILE), source);
    const compiled = compiler.compileApp({ srcDir: app.src, outDir: app.out, appDir: app.appDir, api });
    if (compiled.refusals.length > 0) {
      const elsewhere = compiled.refusals.filter((refusal) => !refusal.message.includes('atemplate-probe'));
      if (elsewhere.length > 0) throw new HarnessError(`作った部品以外が拒否された: ${elsewhere[0]?.message}`);
      refused += 1;
      return true;
    }
    accepted += 1;
    leaked = [];
    for (const [file, text] of compiled.outputs) {
      if (isBrowserOutput(file, text)) leaked.push(...leaks(text).map((name) => `${path.relative(app.root, file)}: ${name}`));
    }
    return leaked.length === 0;
  };
  try {
    const details = fc.check(fc.property(probeArbitrary, check), { numRuns: options.runs, seed: options.seed });
    const counterexample = details.counterexample?.[0];
    const thrown = details.errorInstance instanceof HarnessError;
    if (counterexample !== undefined && !thrown) check(counterexample);
    return {
      outcome: !details.failed ? 'pass' : thrown ? 'error' : 'leak',
      runs: details.numRuns,
      accepted,
      refused,
      counterexample: counterexample === undefined ? null : probeSource(counterexample),
      leaked,
      message: thrown ? (details.errorInstance as Error).message : '',
    };
  } finally {
    rmSync(app.root, { recursive: true, force: true });
  }
}
