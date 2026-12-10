/**
 * TLC を動かして結果を読む。
 * モデルと cfg を一時ディレクトリに写してから動かす。リポジトリに states/ や trace は残らない。
 */
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** TLC の終了コード (tlc2.output.EC.ExitStatus)。 */
export const EXIT = { success: 0, safety: 12, deadlock: 11, liveness: 13 } as const;

export interface TlcResult {
  /** pass: 全部の状態を見て破れなし。violation: 不変条件が破れた。error: 構文や設定や TLC の誤り。 */
  readonly outcome: 'pass' | 'violation' | 'error';
  readonly exitCode: number;
  /** 破れた不変条件の名前。 */
  readonly invariant: string | null;
  readonly distinctStates: number | null;
  /** 反例の行 (State 1: ... から最後まで)。 */
  readonly trace: string;
  readonly output: string;
  readonly workDir: string;
}

export function parseTlc(output: string, exitCode: number): Omit<TlcResult, 'output' | 'workDir'> {
  const violated = /Error: Invariant (\w+) is violated/.exec(output);
  const counts = [...output.matchAll(/([\d,]+) distinct states found/g)];
  const states = counts.at(-1) ?? null;
  const traceStart = output.indexOf('State 1:');
  const trace = violated !== null && traceStart !== -1 ? output.slice(traceStart).trim() : '';
  const finished = /Model checking completed\. No error has been found\./.test(output);
  let outcome: TlcResult['outcome'] = 'error';
  if (exitCode === EXIT.success && finished) outcome = 'pass';
  else if (exitCode === EXIT.safety && violated !== null) outcome = 'violation';
  return {
    outcome,
    exitCode,
    invariant: violated?.[1] ?? null,
    distinctStates: states === null ? null : Number((states[1] ?? '').replaceAll(',', '')),
    trace,
  };
}

export interface TlcRun {
  readonly java: string;
  readonly jar: string;
  /** .tla のパス。生成したモデルは text で渡す。 */
  readonly model: string | { readonly name: string; readonly text: string };
  readonly config: string | { readonly name: string; readonly text: string };
  readonly workers?: string;
}

function place(dir: string, source: TlcRun['model']): string {
  if (typeof source === 'string') {
    const target = path.join(dir, path.basename(source));
    copyFileSync(source, target);
    return path.basename(source);
  }
  writeFileSync(path.join(dir, source.name), source.text);
  return source.name;
}

export function runTlc(run: TlcRun): Promise<TlcResult> {
  const workDir = mkdtempSync(path.join(tmpdir(), 'atemplate-formal-'));
  const model = place(workDir, run.model);
  const config = place(workDir, run.config);
  const args = [
    '-XX:+UseParallelGC',
    '-cp', run.jar,
    'tlc2.TLC',
    '-deadlock',
    '-workers', run.workers ?? 'auto',
    '-config', config,
    '-metadir', path.join(workDir, 'states'),
    model,
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(run.java, args, { cwd: workDir });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ ...parseTlc(output, code ?? -1), output, workDir });
    });
  });
}
