#!/usr/bin/env node
// create-astack: reactive-state と Upwind のアプリを、astack の検証器と lint とスキルを配線した状態で書き出す。
// 依存を持たない JS にする。npm に出す前は GitHub から動かすので、node_modules の下で TS を動かせないため。
//
//   node index.mjs <dir> [--ref <astack の ref>] [--local <astack のリポジトリ>] [--skip-install] [--no-git]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const REPO = 'imaimai17468/astack';

const log = (line) => console.error(`[create-astack] ${line}`);

export function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

async function resolveRemote(ref) {
  const response = await fetch(`https://api.github.com/repos/${REPO}/commits/${encodeURIComponent(ref)}`, {
    headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'create-astack' },
  });
  if (!response.ok) throw new Error(`${REPO} の ${ref} を解決できなかった: HTTP ${response.status}`);
  return (await response.text()).trim();
}

async function downloadRepo(sha) {
  const response = await fetch(`https://codeload.github.com/${REPO}/tar.gz/${sha}`);
  if (!response.ok) throw new Error(`${REPO}@${sha} を取れなかった: HTTP ${response.status}`);
  const work = mkdtempSync(path.join(tmpdir(), 'create-astack-'));
  const file = path.join(work, 'astack.tar.gz');
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  execFileSync('tar', ['-xzf', file, '-C', work]);
  const top = readdirSync(work).find((name) => name !== 'astack.tar.gz');
  return path.join(work, top);
}

/** 書き出したアプリの管理ファイルと、その中身のハッシュを記録する。doctor と upgrade が読む。 */
export function writeManifest(dir, astackRef) {
  const managed = JSON.parse(readFileSync(path.join(dir, 'astack', 'managed.json'), 'utf8'));
  const files = {};
  for (const file of managed.files) {
    const full = path.join(dir, file);
    if (existsSync(full)) files[file] = sha256(full);
  }
  const manifest = { astackRef, files };
  writeFileSync(path.join(dir, 'astack', 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export function copyTemplate(source, dir, astackRef) {
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error(`${dir} が空でない`);
  mkdirSync(dir, { recursive: true });
  cpSync(path.join(source, 'template'), dir, { recursive: true });
  // npm は .gitignore を配らないので雛形では gitignore と書いておく。
  if (existsSync(path.join(dir, 'gitignore'))) renameSync(path.join(dir, 'gitignore'), path.join(dir, '.gitignore'));
  const stackFile = path.join(dir, 'astack', 'stack.json');
  const stack = JSON.parse(readFileSync(stackFile, 'utf8'));
  stack.astack.ref = astackRef;
  writeFileSync(stackFile, `${JSON.stringify(stack, null, 2)}\n`);
  const pkgFile = path.join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
  pkg.name = path.basename(dir).toLowerCase().replace(/[^a-z0-9-]/g, '-');
  writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  return writeManifest(dir, astackRef);
}

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      ref: { type: 'string', default: 'main' },
      local: { type: 'string' },
      'skip-install': { type: 'boolean' },
      'no-git': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: true,
  });
  if (values.help === true || positionals[0] === undefined) {
    console.log('使い方: create-astack <dir> [--ref <astack の ref>] [--local <astack のリポジトリ>] [--skip-install] [--no-git]');
    return positionals[0] === undefined && values.help !== true ? 2 : 0;
  }
  const dir = path.resolve(positionals[0]);
  let source;
  let ref;
  if (values.local !== undefined) {
    source = path.resolve(values.local);
    ref = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim();
  } else {
    ref = await resolveRemote(values.ref);
    log(`astack ${ref.slice(0, 12)} を取ってくる`);
    source = await downloadRepo(ref);
  }
  copyTemplate(source, dir, ref);
  log(`${dir} に書き出した（astack ${ref.slice(0, 12)}）`);

  if (values['skip-install'] !== true) {
    const env = values.local === undefined ? process.env : { ...process.env, ASTACK_LOCAL: source };
    log('reactive-state と astack の実行部を astack/vendor/ に置く');
    execFileSync(process.execPath, ['astack/bin/sync.mjs'], { cwd: dir, stdio: 'inherit', env });
    log('依存を入れる');
    execFileSync('pnpm', ['install'], { cwd: dir, stdio: 'inherit', env });
    log('ルールを Claude Code・Cursor・Codex の場所に書き出す');
    execFileSync(process.execPath, ['astack/vendor/astack/cli/src/cli.ts', 'rules'], { cwd: dir, stdio: 'inherit', env });
  }
  if (values['no-git'] !== true) {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', ['add', '-A'], { cwd: dir });
    execFileSync('git', ['-c', 'user.name=create-astack', '-c', 'user.email=create-astack@localhost', 'commit', '-qm', 'create-astack'], { cwd: dir });
  }
  console.log(
    [
      '',
      `cd ${path.relative(process.cwd(), dir) || '.'}`,
      'pnpm astack doctor     # 版と pstack と管理ファイルを確かめる',
      'pnpm dev               # reactive dev',
      'pnpm astack verify     # 検証を全部回す',
    ].join('\n'),
  );
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('create-astack')) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(`[create-astack] ${error instanceof Error ? error.message : String(error)}`);
      process.exit(1);
    },
  );
}
