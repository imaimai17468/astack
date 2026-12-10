/**
 * models/ の cfg から検査の一覧を作る。期待は cfg の先頭の行に書く。
 *   \* atemplate-formal: expect=pass
 *   \* atemplate-formal: expect=violation invariant=<名前> kind=broken|finding|reach
 * broken は壊した版。finding は今の設計で破れる性質 (報告済みの発見)。reach は経路に届くことの確かめ。
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import type { TlcResult } from './tlc.ts';

export type Expectation =
  | { readonly result: 'pass' }
  | { readonly result: 'violation'; readonly invariant: string; readonly kind: 'broken' | 'finding' | 'reach' };

export interface ModelCheck {
  readonly id: string;
  readonly model: string;
  readonly config: string;
  readonly description: string;
  readonly expect: Expectation;
}

export function parseExpectation(text: string, file: string): Expectation {
  const line = /^\\\* atemplate-formal: (.*)$/m.exec(text);
  if (line === null) throw new Error(`${file}: 先頭に \\* atemplate-formal: expect=... が無い`);
  const fields = Object.fromEntries((line[1] ?? '').trim().split(/\s+/).map((pair) => pair.split('=') as [string, string]));
  if (fields['expect'] === 'pass') return { result: 'pass' };
  const kind = fields['kind'];
  if (fields['expect'] === 'violation' && fields['invariant'] !== undefined && (kind === 'broken' || kind === 'finding' || kind === 'reach')) {
    return { result: 'violation', invariant: fields['invariant'], kind };
  }
  throw new Error(`${file}: 期待が読めない: ${line[1]}`);
}

/** cfg の INVARIANT 行の名前。 */
export function invariantsOf(text: string): string[] {
  return [...text.matchAll(/^INVARIANTS?\s+(.+)$/gm)].flatMap((match) => (match[1] ?? '').trim().split(/\s+/));
}

export function discoverModelChecks(modelsDir: string): ModelCheck[] {
  const checks: ModelCheck[] = [];
  for (const file of readdirSync(modelsDir).sort()) {
    if (!file.endsWith('.cfg')) continue;
    const config = path.join(modelsDir, file);
    const text = readFileSync(config, 'utf8');
    const modelName = file.replace(/(_[a-z0-9_]+)?\.cfg$/, '');
    const description = /^\\\* (.*)$/m.exec(text)?.[1] ?? '';
    checks.push({
      id: file.replace(/\.cfg$/, ''),
      model: path.join(modelsDir, `${modelName}.tla`),
      config,
      description,
      expect: parseExpectation(text, file),
    });
  }
  return checks;
}

/** 結果が期待どおりか。違えば理由を返す。 */
export function judge(expect: Expectation, result: Pick<TlcResult, 'outcome' | 'invariant'>): string | null {
  if (result.outcome === 'error') return 'TLC が誤りで止まった (構文か設定か道具の問題)';
  if (expect.result === 'pass') {
    return result.outcome === 'pass' ? null : `通るはずが ${result.invariant ?? '?'} が破れた`;
  }
  if (result.outcome === 'pass') return `${expect.invariant} が破れるはずが通った`;
  return result.invariant === expect.invariant ? null : `${expect.invariant} ではなく ${result.invariant ?? '?'} が破れた`;
}
