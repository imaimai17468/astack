/**
 * reactive-state の fixture アプリ（fixtures/next-project-todo）を動く Next.js アプリにする。
 * パッケージは npm に無いので固定したコミットから pack して入れる。
 * Node は node_modules の下の .ts を動かさないので、展開したパッケージを vendor/ に置いてリンクする。
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import { SUPPORT } from './support.ts';

export interface FixtureOptions {
  readonly dir: string;
  readonly ref?: string;
  readonly cache?: string;
  readonly log?: (line: string) => void;
}

export function cacheDir(): string {
  return process.env.ATEMPLATE_CACHE ?? path.join(homedir(), '.cache', 'atemplate');
}

function run(command: string, args: readonly string[], cwd: string): string {
  return execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function pnpmOf(repo: string): readonly string[] {
  const manifest = JSON.parse(readFileSync(path.join(repo, 'package.json'), 'utf8')) as { packageManager?: string };
  const spec = (manifest.packageManager ?? 'pnpm@10').split('+')[0] ?? 'pnpm@10';
  return ['-y', spec];
}

/** 固定したコミットの reactive-state を取ってきて依存を入れ、パッケージを pack する。 */
export function packReactiveState(ref: string, cache: string, log: (line: string) => void): { repo: string; tarball: string } {
  const repo = path.join(cache, 'reactive-state', ref);
  if (!existsSync(path.join(repo, '.git'))) {
    log(`reactive-state ${ref} を取得する`);
    mkdirSync(repo, { recursive: true });
    run('git', ['init', '-q'], repo);
    run('git', ['remote', 'add', 'origin', `https://github.com/${SUPPORT.reactiveState.repository}.git`], repo);
    run('git', ['fetch', '-q', '--depth', '1', 'origin', ref], repo);
    run('git', ['checkout', '-q', 'FETCH_HEAD'], repo);
  }
  const packs = path.join(repo, '.atemplate-pack');
  const existing = existsSync(packs) ? readdirSync(packs).find((name) => name.endsWith('.tgz')) : undefined;
  if (existing !== undefined) return { repo, tarball: path.join(packs, existing) };
  log('reactive-state の依存をインストールして pack する');
  const pnpm = pnpmOf(repo);
  run('npx', [...pnpm, 'install', '--frozen-lockfile'], repo);
  mkdirSync(packs, { recursive: true });
  run('npx', [...pnpm, 'pack', '--pack-destination', packs], path.join(repo, 'packages', 'reactive-state'));
  const tarball = readdirSync(packs).find((name) => name.endsWith('.tgz'));
  if (tarball === undefined) throw new Error('pack が tarball を書かなかった');
  return { repo, tarball: path.join(packs, tarball) };
}

const TSCONFIG = {
  compilerOptions: {
    target: 'ES2024',
    lib: ['dom', 'dom.iterable', 'esnext'],
    skipLibCheck: true,
    strict: true,
    noEmit: true,
    esModuleInterop: true,
    module: 'esnext',
    moduleResolution: 'bundler',
    resolveJsonModule: true,
    isolatedModules: true,
    jsx: 'react-jsx',
    incremental: true,
    allowImportingTsExtensions: true,
    plugins: [{ name: 'next' }],
    paths: {
      '@/*': ['./src/*'],
      'framework/*': ['./node_modules/@arkorlab/reactive-state/src/framework/*.ts'],
    },
  },
  include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
  exclude: ['node_modules', 'vendor'],
};

/** fixture アプリを dir に作る。dir は空か無い場所にする。 */
export function createFixture(options: FixtureOptions): string {
  const log = options.log ?? (() => {});
  const ref = options.ref ?? SUPPORT.reactiveState.testedRef;
  const cache = options.cache ?? cacheDir();
  const dir = path.resolve(options.dir);
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error(`${dir} が空でない`);
  const { repo, tarball } = packReactiveState(ref, cache, log);

  log(`fixture アプリを ${dir} に作る`);
  mkdirSync(dir, { recursive: true });
  cpSync(path.join(repo, 'fixtures', 'next-project-todo', 'src'), path.join(dir, 'src'), { recursive: true });
  const vendor = path.join(dir, 'vendor');
  mkdirSync(vendor, { recursive: true });
  run('tar', ['-xzf', tarball, '-C', vendor], dir);
  cpSync(path.join(vendor, 'package'), path.join(vendor, 'reactive-state'), { recursive: true });
  rmSync(path.join(vendor, 'package'), { recursive: true, force: true });
  // pack が catalog: を版に書き換えた package.json から読む。
  const manifest = JSON.parse(readFileSync(path.join(vendor, 'reactive-state', 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
  };
  const typescript = manifest.dependencies?.typescript;

  writeFileSync(
    path.join(dir, 'package.json'),
    `${JSON.stringify(
      {
        name: 'atemplate-fixture-todo',
        private: true,
        type: 'module',
        scripts: { dev: 'reactive dev' },
        dependencies: {
          '@arkorlab/reactive-state': 'link:./vendor/reactive-state',
          next: SUPPORT.next.tested,
          react: SUPPORT.react.tested,
          'react-dom': SUPPORT.react.tested,
        },
        devDependencies: {
          '@types/node': '24.19.2',
          '@types/react': '19.3.0',
          '@types/react-dom': '19.3.0',
          ...(typescript === undefined ? {} : { typescript }),
        },
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(path.join(dir, 'tsconfig.json'), `${JSON.stringify(TSCONFIG, null, 2)}\n`);
  mkdirSync(path.join(dir, '.atemplate'), { recursive: true });
  writeFileSync(path.join(dir, '.atemplate', 'config.json'), `${JSON.stringify({ reactiveStateRef: ref }, null, 2)}\n`);
  cpSync(path.join(import.meta.dirname, '..', 'fixture', 'verify.json'), path.join(dir, '.atemplate', 'verify.json'));
  log('fixture アプリの依存をインストールする');
  run('npx', [...pnpmOf(repo), 'install'], dir);
  // 差分で回避策を調べられるように最初の状態をコミットしておく。
  writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\n.next/\n.data/\n.reactive/.input-digest\n.reactive/.lock\n.atemplate/evidence/\n.atemplate/run/\nvendor/\n');
  run('git', ['init', '-q'], dir);
  run('git', ['add', '-A'], dir);
  run('git', ['-c', 'user.name=atemplate', '-c', 'user.email=atemplate@localhost', 'commit', '-qm', 'fixture'], dir);
  return dir;
}
