#!/usr/bin/env node
// atemplate:managed atemplate upgrade が更新する。直すと atemplate doctor が知らせる。
//
// atemplate/stack.json に書いたコミットの reactive-state と atemplate の実行部を atemplate/vendor/ に置く。
// package.json の preinstall から動く。依存は持たない。
//
// - reactive-state は npm に無い。GitHub のコミットの tarball から packages/reactive-state を取り出し、
//   pnpm の catalog: の指定を版に書き換える。中身のハッシュを stack.json と比べる。
// - Node は node_modules の下の .ts を動かさないので、vendor/ に置いて package.json の link: でつなぐ。
// - 取ってきたものは ~/.cache/atemplate（ATEMPLATE_CACHE で変えられる）に残し、次からはそこから写す。
// - ATEMPLATE_LOCAL に atemplate のリポジトリの場所を渡すと、atemplate の実行部をそこから写す（atemplate 自体の開発用）。
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const STACK = path.join(ROOT, 'atemplate', 'stack.json');
const VENDOR = path.join(ROOT, 'atemplate', 'vendor');
const CACHE = process.env.ATEMPLATE_CACHE ?? path.join(homedir(), '.cache', 'atemplate');

const log = (line) => console.error(`[atemplate sync] ${line}`);

function walk(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir).sort()) {
    const file = path.join(dir, entry);
    if (statSync(file).isDirectory()) out.push(...walk(file, base));
    else out.push(path.relative(base, file).split(path.sep).join('/'));
  }
  return out;
}

/** ファイルの並びと中身から決まるハッシュ。tarball のバイト列は GitHub が変えることがあるので使わない。 */
export function contentHash(dir) {
  const hash = createHash('sha256');
  for (const file of walk(dir)) {
    if (file === '.atemplate-source.json') continue;
    hash.update(file);
    hash.update('\0');
    hash.update(readFileSync(path.join(dir, file)));
    hash.update('\0');
  }
  return `sha256:${hash.digest('hex')}`;
}

async function download(repo, ref) {
  const url = `https://codeload.github.com/${repo}/tar.gz/${ref}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} を取れなかった: HTTP ${response.status}`);
  const work = mkdtempSync(path.join(tmpdir(), 'atemplate-sync-'));
  const file = path.join(work, 'source.tar.gz');
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  execFileSync('tar', ['-xzf', file, '-C', work]);
  const top = readdirSync(work).find((name) => name !== 'source.tar.gz');
  if (top === undefined) throw new Error(`${url} が空だった`);
  return path.join(work, top);
}

/** pnpm-workspace.yaml の catalog と catalogs を読む。インデントだけを見る小さな読み方。 */
export function readCatalogs(text) {
  const catalogs = { default: {} };
  let section = null;
  let group = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+#.*$/, '');
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;
    const match = /^\s*['"]?([^'":]+?)['"]?\s*:\s*['"]?([^'"]*?)['"]?\s*$/.exec(line);
    if (indent === 0) {
      section = match?.[1] ?? null;
      group = section === 'catalog' ? 'default' : null;
      continue;
    }
    if (match === null) continue;
    if (section === 'catalogs' && indent === 2 && match[2] === '') {
      group = match[1];
      catalogs[group] ??= {};
      continue;
    }
    if ((section === 'catalog' || section === 'catalogs') && group !== null && match[2] !== '') {
      catalogs[group][match[1]] = match[2];
    }
  }
  return catalogs;
}

export function rewriteCatalog(manifest, catalogs) {
  for (const key of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, spec] of Object.entries(manifest[key] ?? {})) {
      if (!spec.startsWith('catalog:')) continue;
      const group = spec.slice('catalog:'.length) || 'default';
      const version = catalogs[group]?.[name];
      if (version === undefined) throw new Error(`catalog ${group} に ${name} が無い`);
      manifest[key][name] = version;
    }
  }
  delete manifest.devDependencies;
  delete manifest.scripts;
  return manifest;
}

async function prepareReactiveState(spec) {
  const cached = path.join(CACHE, 'vendor', 'reactive-state', spec.ref);
  if (existsSync(path.join(cached, 'package.json'))) return cached;
  log(`reactive-state ${spec.ref.slice(0, 12)} を取ってくる`);
  const source = await download(spec.repo, spec.ref);
  const work = mkdtempSync(path.join(tmpdir(), 'atemplate-reactive-state-'));
  const pkg = path.join(source, spec.path ?? 'packages/reactive-state');
  cpSync(path.join(pkg, 'src'), path.join(work, 'src'), { recursive: true });
  for (const name of readdirSync(source)) {
    if (/^(LICENSE|NOTICE)/.test(name)) cpSync(path.join(source, name), path.join(work, name));
  }
  const catalogs = readCatalogs(readFileSync(path.join(source, 'pnpm-workspace.yaml'), 'utf8'));
  const manifest = rewriteCatalog(JSON.parse(readFileSync(path.join(pkg, 'package.json'), 'utf8')), catalogs);
  writeFileSync(path.join(work, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  mkdirSync(path.dirname(cached), { recursive: true });
  renameSync(work, cached);
  return cached;
}

async function prepareAtemplate(spec) {
  const local = process.env.ATEMPLATE_LOCAL;
  if (local !== undefined && local !== '') return path.resolve(local);
  const cached = path.join(CACHE, 'vendor', 'atemplate', spec.ref);
  if (existsSync(path.join(cached, 'packages'))) return cached;
  log(`atemplate ${spec.ref.slice(0, 12)} を取ってくる`);
  const source = await download(spec.repo, spec.ref);
  mkdirSync(path.dirname(cached), { recursive: true });
  const work = mkdtempSync(path.join(tmpdir(), 'atemplate-runtime-'));
  cpSync(path.join(source, 'packages'), path.join(work, 'packages'), { recursive: true });
  renameSync(work, cached);
  return cached;
}

function place(from, to, marker) {
  const markerFile = path.join(to, '.atemplate-source.json');
  if (existsSync(markerFile) && readFileSync(markerFile, 'utf8') === `${JSON.stringify(marker)}\n`) return false;
  rmSync(to, { recursive: true, force: true });
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, {
    recursive: true,
    filter: (file) => !file.split(path.sep).includes('node_modules') && !file.split(path.sep).includes('test'),
  });
  writeFileSync(markerFile, `${JSON.stringify(marker)}\n`);
  return true;
}

async function main() {
  if (!existsSync(STACK)) throw new Error(`${STACK} が無い`);
  const stack = JSON.parse(readFileSync(STACK, 'utf8'));

  const reactiveState = await prepareReactiveState(stack.reactiveState);
  const hash = contentHash(reactiveState);
  if (stack.reactiveState.contentHash !== undefined && stack.reactiveState.contentHash !== hash) {
    throw new Error(
      `reactive-state ${stack.reactiveState.ref} の中身が atemplate/stack.json の contentHash と違う。\n  期待 ${stack.reactiveState.contentHash}\n  実際 ${hash}\n取り直すには ${path.join(CACHE, 'vendor', 'reactive-state', stack.reactiveState.ref)} を消す。`,
    );
  }
  if (place(reactiveState, path.join(VENDOR, 'reactive-state'), { ref: stack.reactiveState.ref, contentHash: hash })) {
    log(`atemplate/vendor/reactive-state を ${stack.reactiveState.ref.slice(0, 12)} にした`);
  }

  const atemplate = await prepareAtemplate(stack.atemplate);
  const local = process.env.ATEMPLATE_LOCAL !== undefined && process.env.ATEMPLATE_LOCAL !== '';
  for (const name of stack.atemplate.packages) {
    const from = path.join(atemplate, 'packages', name);
    if (!existsSync(from)) throw new Error(`${from} が無い`);
    // ローカルから写すときは毎回写し直す。
    const marker = { ref: local ? `local:${Date.now()}` : stack.atemplate.ref };
    place(from, path.join(VENDOR, 'atemplate', name), marker);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(`[atemplate sync] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
