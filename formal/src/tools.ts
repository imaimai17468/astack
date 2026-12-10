/**
 * 検証に使う道具を用意する。
 * - Java: PATH の java が 11 以上ならそれを使う。無ければ mise で temurin-21 を入れる。
 * - tla2tools.jar: 版を固定する。sha256 を確かめてからキャッシュに置く。
 * キャッシュはリポジトリの外に置く (ATEMPLATE_FORMAL_CACHE か ~/.cache/atemplate-formal)。
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

export const TLA_TOOLS = {
  version: 'v1.7.4',
  url: 'https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar',
  sha256: '936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88',
} as const;

export const JAVA = { mise: 'java@temurin-21', minimumMajor: 11 } as const;

export function cacheDir(): string {
  const dir = process.env['ATEMPLATE_FORMAL_CACHE'] ?? path.join(process.env['XDG_CACHE_HOME'] ?? path.join(homedir(), '.cache'), 'atemplate-formal');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function sha256(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** `java -version` の出力から主版を読む。読めなければ null。 */
export function javaMajor(versionOutput: string): number | null {
  const match = /version "(\d+)(?:\.(\d+))?/.exec(versionOutput);
  if (match === null) return null;
  const first = Number(match[1]);
  return first === 1 ? Number(match[2]) : first;
}

function workingJava(bin: string): boolean {
  const result = spawnSync(bin, ['-version'], { encoding: 'utf8' });
  if (result.status !== 0) return false;
  const major = javaMajor(`${result.stderr}${result.stdout}`);
  return major !== null && major >= JAVA.minimumMajor;
}

/** 使える java のパスを返す。無ければ mise で入れる。 */
export function ensureJava(log: (line: string) => void): string {
  const fromEnv = process.env['JAVA_HOME'];
  if (fromEnv !== undefined && workingJava(path.join(fromEnv, 'bin', 'java'))) return path.join(fromEnv, 'bin', 'java');
  if (workingJava('java')) return 'java';
  const where = () => spawnSync('mise', ['where', JAVA.mise], { encoding: 'utf8' });
  let found = where();
  if (found.status !== 0) {
    log(`Java が無いので mise で ${JAVA.mise} を入れます。`);
    const install = spawnSync('mise', ['install', JAVA.mise], { encoding: 'utf8', stdio: ['ignore', 'inherit', 'inherit'] });
    if (install.error !== undefined || install.status !== 0) {
      throw new Error(`mise install ${JAVA.mise} に失敗した。Java 11 以上を入れて JAVA_HOME を指す。`);
    }
    found = where();
  }
  const home = found.stdout.trim();
  for (const bin of [path.join(home, 'bin', 'java'), path.join(home, 'Contents', 'Home', 'bin', 'java')]) {
    if (workingJava(bin)) return bin;
  }
  throw new Error(`${JAVA.mise} の java が動かない: ${home}`);
}

/** 固定した版の tla2tools.jar のパスを返す。無ければ落として sha256 を確かめる。 */
export async function ensureTlaTools(log: (line: string) => void): Promise<string> {
  const dir = path.join(cacheDir(), 'tla2tools', TLA_TOOLS.version);
  const jar = path.join(dir, 'tla2tools.jar');
  if (existsSync(jar) && sha256(jar) === TLA_TOOLS.sha256) return jar;
  mkdirSync(dir, { recursive: true });
  log(`tla2tools.jar ${TLA_TOOLS.version} を落とします。`);
  const response = await fetch(TLA_TOOLS.url);
  if (!response.ok) throw new Error(`${TLA_TOOLS.url} が ${response.status} を返した。`);
  const partial = `${jar}.part`;
  writeFileSync(partial, Buffer.from(await response.arrayBuffer()));
  const actual = sha256(partial);
  if (actual !== TLA_TOOLS.sha256) {
    throw new Error(`tla2tools.jar の sha256 が合わない: ${actual}。固定した ${TLA_TOOLS.sha256} と違う。`);
  }
  renameSync(partial, jar);
  return jar;
}
