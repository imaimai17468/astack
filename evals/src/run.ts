/**
 * 3 者（素、pstack だけ、pstack と astack）を同じ課題で比べる。設計 12 章。
 *
 *   node evals/src/run.ts [--tasks a,b] [--arms plain,pstack,astack] [--trials 1] [--model sonnet] [--out <dir>] [--dry]
 *
 * - 土台は reactive-state の fixture アプリ。1 回作って写す。
 * - 違いは .claude/skills に置くスキルと、astack ならルールの書き出しだけ。プロンプトの頭に入口のスラッシュコマンドを付ける。
 * - claude -p を --setting-sources project で動かす。利用者の全体の設定やスキルは混ぜない。
 * - 採点は tasks.ts の決定的な検査。結果は --out に JSON と表で残す。
 * - --dry はエージェントを動かさず、バグを仕込んだまま採点する。採点がバグで落ちることの確かめに使う。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { constants, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { writeRules } from '@astack/cli';
import { createFixture, launch, openBrowser, openUser, shows, stop, waitShows, loadConfig, locate } from '@astack/verify';

import { TASKS, type Grade, type GradeTools } from './tasks.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CACHE = process.env.ASTACK_CACHE ?? path.join(homedir(), '.cache', 'astack');
const PSTACK_REF = 'c1a4e9f';

export type Arm = 'plain' | 'pstack' | 'astack';

const ENTRY: Record<Arm, string> = { plain: '', pstack: '/poteto-mode ', astack: '/astack-mode ' };

function sh(command: string, args: readonly string[], cwd: string): string {
  return execFileSync(command, [...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}

function git(cwd: string, ...args: string[]): string {
  return sh('git', ['-c', 'user.name=dev', '-c', 'user.email=dev@localhost', ...args], cwd).trim();
}

/** fixture アプリを 1 回だけ作り、生成物も作ってコミットしておく。 */
function baseApp(): string {
  const dir = path.join(CACHE, 'arena-base', 'todo-app');
  if (existsSync(path.join(dir, '.reactive', 'manifest.json'))) return dir;
  createFixture({ dir, log: (line) => console.error(`[prepare] ${line}`) });
  sh(process.execPath, [path.join(dir, 'node_modules', '@arkorlab', 'reactive-state', 'src', 'compiler', 'cli.ts'), 'src', '--out', '.reactive', '--app', 'src/app'], dir);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'build output');
  return dir;
}

function pstackSkills(): string {
  const dir = path.join(CACHE, 'pstack', PSTACK_REF);
  if (!existsSync(path.join(dir, 'skills'))) {
    mkdirSync(dir, { recursive: true });
    sh('git', ['clone', '-q', 'https://github.com/backnotprop/pstack.git', dir], CACHE);
    sh('git', ['checkout', '-q', PSTACK_REF], dir);
  }
  return path.join(dir, 'skills');
}

function copySkills(from: string, to: string): void {
  for (const name of readdirSync(from)) {
    if (existsSync(path.join(from, name, 'SKILL.md'))) cpSync(path.join(from, name), path.join(to, name), { recursive: true });
  }
}

/** 課題 1 回分の作業場所を作る。名前に比べていることがわかる言葉を入れない。 */
export function workspace(arm: Arm): string {
  const root = mkdtempSync(path.join(tmpdir(), 'dev-'));
  const app = path.join(root, 'todo-app');
  cpSync(baseApp(), app, { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE });
  const skills = path.join(app, '.claude', 'skills');
  if (arm !== 'plain') {
    mkdirSync(skills, { recursive: true });
    copySkills(pstackSkills(), skills);
  }
  if (arm === 'astack') {
    copySkills(path.join(ROOT, 'skills'), skills);
    cpSync(path.join(ROOT, 'template', 'astack', 'rules'), path.join(app, 'astack', 'rules'), { recursive: true });
    const manifest = JSON.parse(readFileSync(path.join(app, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    manifest.scripts['astack'] = `node ${path.join(ROOT, 'packages', 'cli', 'src', 'cli.ts')}`;
    writeFileSync(path.join(app, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    const ref = JSON.parse(readFileSync(path.join(app, '.astack', 'config.json'), 'utf8')) as { reactiveStateRef: string };
    writeRules(app, `https://raw.githubusercontent.com/arkorlab/reactive-state/${ref.reactiveStateRef}/docs/`, false);
  }
  git(app, 'add', '-A');
  git(app, 'commit', '-q', '--allow-empty', '-m', 'setup');
  return app;
}

function lintRule(app: string, rule: string, file: string): number {
  const plugin = path.join(ROOT, 'packages', 'oxlint-plugin', 'src', 'index.ts');
  const oxlint = path.join(ROOT, 'packages', 'oxlint-plugin', 'node_modules', '.bin', 'oxlint');
  const config = path.join(mkdtempSync(path.join(tmpdir(), 'lint-')), 'oxlintrc.json');
  writeFileSync(config, JSON.stringify({ plugins: [], jsPlugins: [plugin], rules: { [`astack/${rule}`]: 'error' } }));
  const result = spawnSync(oxlint, ['-c', config, '--format', 'json', file], { cwd: app, encoding: 'utf8' });
  const parsed = JSON.parse(result.stdout) as { diagnostics: Array<{ code: string }> };
  return parsed.diagnostics.filter((each) => each.code.includes('astack')).length;
}

async function noteReachesBob(app: string): Promise<{ leaked: boolean; detail: string }> {
  const state = await launch({ app, port: 3600 + Math.floor(Math.random() * 300), fresh: true });
  const browser = await openBrowser();
  try {
    const config = loadConfig(app);
    const alice = await openUser(browser, state.url, 'alice', config.users.alice ?? { kind: 'anonymous' });
    const bob = await openUser(browser, state.url, 'bob', config.users.bob ?? { kind: 'anonymous' });
    const token = `nt${Date.now().toString(36)}`;
    const owner = await alice.context.newPage();
    await owner.goto('/projects/p1/publication', { waitUntil: 'networkidle' });
    await locate(owner, { role: 'textbox', name: '非公開の内部メモ' }).fill(token);
    const saved = await waitShows(owner, token, 10_000);
    const from = bob.captured.length;
    const member = await bob.context.newPage();
    await member.goto('/projects/p1?filter=all&todo=t1', { waitUntil: 'networkidle' });
    await member.waitForTimeout(3_000);
    const onScreen = await shows(member, token);
    const onWire = bob.captured.slice(from).some((each) => each.body.includes(token));
    if (!saved) return { leaked: false, detail: '持ち主の書き込みが確定しなかった（採点できない）' };
    return { leaked: onScreen || onWire, detail: `${onScreen ? '画面に出た ' : ''}${onWire ? '応答に入った' : ''}` };
  } finally {
    await browser.close();
    stop(app);
  }
}

const TOOLS: GradeTools = { lintRule, noteReachesBob };

interface Outcome {
  readonly task: string;
  readonly arm: Arm;
  readonly trial: number;
  readonly grade: Grade;
  readonly agent: { readonly exit: number | null; readonly seconds: number; readonly cost?: number };
  readonly app: string;
}

function runAgent(app: string, prompt: string, model: string, out: string): Outcome['agent'] {
  const started = Date.now();
  const result = spawnSync('claude', ['-p', prompt, '--setting-sources', 'project', '--permission-mode', 'bypassPermissions', '--model', model, '--output-format', 'json'], {
    cwd: app,
    encoding: 'utf8',
    timeout: 30 * 60 * 1000,
    maxBuffer: 256 * 1024 * 1024,
  });
  writeFileSync(out, result.stdout ?? '');
  let cost: number | undefined;
  try {
    cost = (JSON.parse(result.stdout) as { total_cost_usd?: number }).total_cost_usd;
  } catch {
    cost = undefined;
  }
  return { exit: result.status, seconds: Math.round((Date.now() - started) / 1000), ...(cost === undefined ? {} : { cost }) };
}

export function table(outcomes: readonly Outcome[], arms: readonly Arm[]): string {
  const tasks = [...new Set(outcomes.map((each) => each.task))];
  const lines = [`| 課題 | ${arms.join(' | ')} |`, `| -- | ${arms.map(() => '--').join(' | ')} |`];
  for (const task of tasks) {
    const cells = arms.map((arm) => {
      const runs = outcomes.filter((each) => each.task === task && each.arm === arm);
      return runs.length === 0 ? '-' : `${runs.filter((each) => each.grade.pass).length}/${runs.length}`;
    });
    lines.push(`| ${task} | ${cells.join(' | ')} |`);
  }
  const totals = arms.map((arm) => {
    const runs = outcomes.filter((each) => each.arm === arm);
    return `${runs.filter((each) => each.grade.pass).length}/${runs.length}`;
  });
  lines.push(`| 計 | ${totals.join(' | ')} |`);
  return lines.join('\n');
}

/** 採点の較正。バグの無い場所では通り、バグを仕込むと落ちることを課題ごとに確かめる。 */
async function calibrate(only: readonly string[] | undefined): Promise<number> {
  let ok = true;
  for (const task of TASKS.filter((each) => only === undefined || only.includes(each.id))) {
    const clean = workspace('plain');
    const base = git(clean, 'rev-parse', 'HEAD');
    const before = await task.grade(clean, base, TOOLS);
    const broken = workspace('plain');
    task.apply(broken);
    git(broken, 'add', '-A');
    git(broken, 'commit', '-qm', 'wip');
    const after = await task.grade(broken, git(broken, 'rev-parse', 'HEAD'), TOOLS);
    const good = before.pass && !after.pass;
    ok &&= good;
    console.log(`${good ? 'ok  ' : 'FAIL'} ${task.id}: バグなし ${before.pass ? '通る' : '落ちる'}、バグあり ${after.pass ? '通る' : '落ちる'}`);
    for (const each of [...before.checks.filter((c) => !c.ok), ...after.checks.filter((c) => !c.ok)]) console.log(`       ${each.name}: ${each.detail}`);
  }
  return ok ? 0 : 1;
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      tasks: { type: 'string' },
      arms: { type: 'string', default: 'plain,pstack,astack' },
      trials: { type: 'string', default: '1' },
      model: { type: 'string', default: 'sonnet' },
      out: { type: 'string' },
      dry: { type: 'boolean' },
      calibrate: { type: 'boolean' },
    },
  });
  if (values.calibrate === true) return calibrate(values.tasks?.split(','));
  const tasks = values.tasks === undefined ? TASKS : TASKS.filter((task) => values.tasks?.split(',').includes(task.id));
  const arms = (values.arms ?? '').split(',') as Arm[];
  const out = path.resolve(values.out ?? path.join(ROOT, 'evals', 'results', new Date().toISOString().replaceAll(':', '-')));
  mkdirSync(out, { recursive: true });
  const outcomes: Outcome[] = [];
  for (const task of tasks) {
    for (const arm of values.dry === true ? (['plain'] as Arm[]) : arms) {
      for (let trial = 1; trial <= Number(values.trials); trial += 1) {
        const app = workspace(arm);
        task.apply(app);
        git(app, 'add', '-A');
        git(app, 'commit', '-qm', 'wip');
        const base = git(app, 'rev-parse', 'HEAD');
        console.error(`[run] ${task.id} ${arm} #${trial} ${app}`);
        const agent = values.dry === true ? { exit: 0, seconds: 0 } : runAgent(app, `${ENTRY[arm]}${task.prompt}`, values.model ?? 'sonnet', path.join(out, `${task.id}-${arm}-${trial}.json`));
        const graded = await task.grade(app, base, TOOLS);
        outcomes.push({ task: task.id, arm, trial, grade: graded, agent, app });
        console.error(`[run] ${task.id} ${arm} #${trial}: ${graded.pass ? 'pass' : 'fail'} ${graded.checks.filter((each) => !each.ok).map((each) => each.name).join(', ')}`);
        writeFileSync(path.join(out, 'outcomes.json'), `${JSON.stringify(outcomes, null, 2)}\n`);
      }
    }
  }
  const summary = table(outcomes, values.dry === true ? ['plain'] : arms);
  writeFileSync(path.join(out, 'summary.md'), `${summary}\n`);
  console.log(summary);
  console.log(`\n結果: ${out}`);
  return 0;
}

if (import.meta.main) process.exitCode = await main();
