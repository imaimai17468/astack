import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { doctor, failed, type DoctorReport } from '../src/doctor.ts';

function write(file: string, content: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
}

interface Fixture {
  readonly app: string;
  readonly home: string;
}

function fixture(packages: Record<string, string>, extra: (app: string, home: string) => void = () => {}): Fixture {
  const root = mkdtempSync(path.join(tmpdir(), 'atemplate-doctor-'));
  const app = path.join(root, 'app');
  const home = path.join(root, 'home');
  write(path.join(app, 'package.json'), { name: 'app', scripts: { dev: 'reactive dev' } });
  mkdirSync(path.join(app, 'src', 'app'), { recursive: true });
  for (const [name, version] of Object.entries(packages)) {
    write(path.join(app, 'node_modules', name, 'package.json'), { name, version });
  }
  const pstack = path.join(home, '.claude', 'plugins', 'cache', 'cursor-plugins', 'pstack', '0.15.51');
  write(path.join(pstack, 'skills', 'poteto-mode', 'SKILL.md'), '---\nname: poteto-mode\n---\n');
  write(path.join(pstack, '.cursor-plugin', 'plugin.json'), { name: 'pstack', version: '0.15.51' });
  extra(app, home);
  return { app, home };
}

const GOOD = {
  next: '16.4.5',
  react: '19.3.1',
  '@arkorlab/reactive-state': '0.1.0',
};

function statusOf(report: DoctorReport, id: string): string | undefined {
  return report.checks.find((check) => check.id === id)?.status;
}

test('対応している組み合わせは通る', () => {
  const { app, home } = fixture(GOOD, (dir) => {
    write(path.join(dir, '.atemplate', 'config.json'), { reactiveStateRef: '68a038d84d5bd34d53fa02a7b06cdea454b86cee' });
  });
  const report = doctor({ app, home, nodeVersion: '24.15.0' });
  assert.equal(failed(report), false, JSON.stringify(report.checks, null, 2));
  assert.equal(
    report.docs.reactiveState?.base,
    'https://raw.githubusercontent.com/arkorlab/reactive-state/68a038d84d5bd34d53fa02a7b06cdea454b86cee/docs/',
  );
  assert.equal(report.pstack?.version, '0.15.51');
});

test('Node.js 24.14 では止まる', () => {
  const { app, home } = fixture(GOOD);
  const report = doctor({ app, home, nodeVersion: '24.14.9' });
  assert.equal(statusOf(report, 'node'), 'fail');
  assert.equal(failed(report), true);
});

test('Next.js 15 と React 19.2 では止まる', () => {
  const { app, home } = fixture({ ...GOOD, next: '15.5.0', react: '19.2.0' });
  const report = doctor({ app, home, nodeVersion: '24.15.0' });
  assert.equal(statusOf(report, 'next'), 'fail');
  assert.equal(statusOf(report, 'react'), 'fail');
});

test('確かめていない Next.js 16 の版は警告にとどめる', () => {
  const { app, home } = fixture({ ...GOOD, next: '16.4.6' });
  const report = doctor({ app, home, nodeVersion: '24.15.0' });
  assert.equal(statusOf(report, 'next'), 'warn');
});

test('コミットがわからない reactive-state は main を読み警告する', () => {
  const { app, home } = fixture(GOOD);
  const report = doctor({ app, home, nodeVersion: '24.15.0' });
  assert.equal(statusOf(report, 'reactive-state'), 'warn');
  assert.equal(report.docs.reactiveState?.ref, 'main');
});

test('pages ディレクトリと pageExtensions と cacheComponents false と webpack を止める', () => {
  const { app, home } = fixture(GOOD, (dir) => {
    mkdirSync(path.join(dir, 'src', 'pages'), { recursive: true });
    write(path.join(dir, 'next.config.ts'), "export default { pageExtensions: ['page.tsx'], cacheComponents: false };");
    write(path.join(dir, 'package.json'), { scripts: { dev: 'next dev --webpack' } });
  });
  const report = doctor({ app, home, nodeVersion: '24.15.0' });
  for (const id of ['app-router', 'page-extensions', 'cache-components', 'turbopack']) {
    assert.equal(statusOf(report, id), 'fail', id);
  }
});

test('Upwind の版がそろっていなければ止める', () => {
  const { app, home } = fixture({ ...GOOD, upwind: '0.4.0', '@stayingupwind/adapter': '0.3.0' });
  const report = doctor({ app, home, nodeVersion: '24.15.0' });
  assert.equal(statusOf(report, 'upwind'), 'fail');
});

test('Upwind 0.4.0 のアダプタと Next.js 16.5 の組み合わせを止める', () => {
  const { app, home } = fixture({ ...GOOD, next: '16.5.0', upwind: '0.4.0', '@stayingupwind/adapter': '0.4.0' });
  const report = doctor({ app, home, nodeVersion: '24.15.0' });
  assert.equal(statusOf(report, 'upwind-next'), 'fail');
  assert.equal(report.docs.upwind?.ref, 'main');
  assert.match(report.docs.upwind?.note ?? '', /Next release/);
});

test('Upwind 0.5.0 はタグのドキュメントを読む', () => {
  const { app, home } = fixture({ ...GOOD, upwind: '0.5.0', '@stayingupwind/adapter': '0.5.0' });
  const report = doctor({ app, home, nodeVersion: '24.15.0' });
  assert.equal(report.docs.upwind?.base, 'https://raw.githubusercontent.com/arkorlab/upwind/v0.5.0/web-site/src/content/docs/');
});

test('pstack が無ければ止めて入れ方を出す', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'atemplate-doctor-'));
  const { app } = fixture(GOOD);
  const report = doctor({ app, home: root, nodeVersion: '24.15.0' });
  const check = report.checks.find((each) => each.id === 'pstack');
  assert.equal(check?.status, 'fail');
  assert.match(check?.fix ?? '', /npx skills add backnotprop\/pstack/);
});

test('package.json の無い場所では止める', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'atemplate-doctor-'));
  const report = doctor({ app: root, home: root, nodeVersion: '24.15.0' });
  assert.equal(statusOf(report, 'package'), 'fail');
});

test('管理ファイルが直されていれば警告し、無ければ止める。vendor の版も見る', async () => {
  const { createHash } = await import('node:crypto');
  const { app, home } = fixture(GOOD, (dir) => {
    write(path.join(dir, 'next.config.ts'), 'export default {};');
    const hash = createHash('sha256').update('export default {};').digest('hex');
    write(path.join(dir, 'atemplate', 'manifest.json'), { atemplateRef: 'abc', files: { 'next.config.ts': hash } });
    write(path.join(dir, 'atemplate', 'stack.json'), { reactiveState: { ref: '68a038d84d5bd34d53fa02a7b06cdea454b86cee' } });
    write(path.join(dir, 'atemplate', 'vendor', 'reactive-state', '.atemplate-source.json'), { ref: '68a038d84d5bd34d53fa02a7b06cdea454b86cee' });
  });
  assert.equal(statusOf(doctor({ app, home, nodeVersion: '24.15.0' }), 'managed'), 'ok');
  assert.equal(statusOf(doctor({ app, home, nodeVersion: '24.15.0' }), 'reactive-state'), 'ok');
  writeFileSync(path.join(app, 'next.config.ts'), 'export default { x: 1 };');
  assert.equal(statusOf(doctor({ app, home, nodeVersion: '24.15.0' }), 'managed'), 'warn');
  write(path.join(app, 'atemplate', 'vendor', 'reactive-state', '.atemplate-source.json'), { ref: 'old' });
  assert.equal(statusOf(doctor({ app, home, nodeVersion: '24.15.0' }), 'vendor'), 'fail');
});
