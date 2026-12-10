/**
 * 2 人 × 2 タブの検証。書いた値が許された人の全タブに再読み込みなしで届き、
 * 拒否された人には画面にも応答にも届かないことを確かめる。
 */
import { randomBytes } from 'node:crypto';
import path from 'node:path';

import type { Page } from 'playwright-core';

import { evidence, locate, openBrowser, openUser, perform, shows, waitShows, type UserSession } from './browser.ts';
import type { TwoUsersScenario, VerifyConfig } from './config.ts';

export interface TabResult {
  readonly user: string;
  readonly tab: number;
  readonly expected: 'shows' | 'hidden';
  readonly ok: boolean;
  readonly detail: string;
}

export interface RoundResult {
  readonly writer: string;
  readonly token: string;
  readonly tabs: readonly TabResult[];
  readonly leaks: readonly string[];
}

export interface ScenarioResult {
  readonly id: string;
  readonly ok: boolean;
  readonly rounds: readonly RoundResult[];
  readonly restored: boolean;
  readonly evidence: string;
}

const MARK = '__atemplateNoReload';

async function mark(page: Page): Promise<void> {
  await page.evaluate((key) => {
    (window as unknown as Record<string, boolean>)[key] = true;
  }, MARK);
}

async function stillSamePage(page: Page): Promise<boolean> {
  return page.evaluate((key) => (window as unknown as Record<string, boolean>)[key] === true, MARK);
}

function token(): string {
  return `ax${randomBytes(4).toString('hex')}`;
}

async function round(
  scenario: TwoUsersScenario,
  writer: string,
  tabs: Map<string, Page[]>,
  sessions: Map<string, UserSession>,
): Promise<RoundResult> {
  const value = token();
  const text = (scenario.write.value ?? '{value}').replaceAll('{value}', value);
  for (const pages of tabs.values()) for (const page of pages) await mark(page);
  const deniedBefore = new Map(scenario.denied.map((name) => [name, sessions.get(name)?.captured.length ?? 0]));
  const writerTabs = tabs.get(writer) ?? [];
  const first = writerTabs[0];
  if (first === undefined) throw new Error(`${writer} のタブが無い`);
  await perform(first, scenario.write, text);

  const results: TabResult[] = [];
  const allowed = [...new Set([...scenario.writers, ...scenario.readers])];
  await Promise.all(
    allowed.flatMap((name) =>
      (tabs.get(name) ?? []).map(async (page, index) => {
        const arrived = await waitShows(page, value, scenario.timeoutMs);
        const same = await stillSamePage(page);
        results.push({
          user: name,
          tab: index + 1,
          expected: 'shows',
          ok: arrived && same,
          detail: !arrived ? `${scenario.timeoutMs}ms 以内に届かなかった` : same ? '再読み込みなしで届いた' : '再読み込みされた',
        });
      }),
    ),
  );
  const leaks: string[] = [];
  for (const name of scenario.denied) {
    const session = sessions.get(name);
    for (const [index, page] of (tabs.get(name) ?? []).entries()) {
      const visible = await shows(page, value);
      results.push({ user: name, tab: index + 1, expected: 'hidden', ok: !visible, detail: visible ? '画面に出た' : '画面に出ていない' });
    }
    for (const response of session?.captured.slice(deniedBefore.get(name) ?? 0) ?? []) {
      if (response.body.includes(value)) leaks.push(`${name}: ${response.status} ${response.url}`);
    }
    if (session !== undefined) {
      const fresh = await session.context.request.get(scenario.path);
      if ((await fresh.text()).includes(value)) leaks.push(`${name}: 新しく取った ${scenario.path} の HTML`);
    }
  }
  return { writer, token: value, tabs: results.sort((a, b) => a.user.localeCompare(b.user) || a.tab - b.tab), leaks };
}

export async function runTwoUsers(
  config: VerifyConfig,
  baseURL: string,
  outDir: string,
  only?: string,
): Promise<ScenarioResult[]> {
  const browser = await openBrowser();
  const results: ScenarioResult[] = [];
  try {
    for (const scenario of config.twoUsers.filter((each) => only === undefined || each.id === only)) {
      const proof = evidence(path.join(outDir, 'two-users', scenario.id));
      const names = [...new Set([...scenario.writers, ...scenario.readers, ...scenario.denied])];
      const sessions = new Map<string, UserSession>();
      const tabs = new Map<string, Page[]>();
      for (const name of names) {
        const auth = config.users[name];
        if (auth === undefined) throw new Error(`${name} が users に無い`);
        const session = await openUser(browser, baseURL, name, auth);
        sessions.set(name, session);
        const pages: Page[] = [];
        for (let index = 0; index < 2; index += 1) {
          const page = await session.context.newPage();
          await page.goto(scenario.path, { waitUntil: 'networkidle', timeout: 180_000 });
          pages.push(page);
        }
        tabs.set(name, pages);
      }
      for (const [name, pages] of tabs) {
        for (const [index, page] of pages.entries()) await proof.snapshot(page, `before-${name}-${index + 1}`);
      }
      const firstWriter = tabs.get(scenario.writers[0] ?? '')?.[0];
      const original =
        firstWriter !== undefined && scenario.write.action === 'fill'
          ? await locate(firstWriter, scenario.write).inputValue()
          : null;

      const rounds: RoundResult[] = [];
      for (const writer of scenario.writers) rounds.push(await round(scenario, writer, tabs, sessions));

      for (const [name, pages] of tabs) {
        for (const [index, page] of pages.entries()) await proof.snapshot(page, `after-${name}-${index + 1}`);
      }
      let restored = original === null;
      if (original !== null && firstWriter !== undefined) {
        await locate(firstWriter, scenario.write).fill(original);
        restored = await waitShows(firstWriter, original, scenario.timeoutMs);
      }
      const ok = rounds.every((each) => each.leaks.length === 0 && each.tabs.every((tab) => tab.ok));
      const result: ScenarioResult = { id: scenario.id, ok, rounds, restored, evidence: proof.dir };
      proof.json('result.json', result);
      results.push(result);
      for (const session of sessions.values()) await session.context.close();
    }
  } finally {
    await browser.close();
  }
  return results;
}

export function formatTwoUsers(results: readonly ScenarioResult[]): string {
  const lines: string[] = [];
  for (const result of results) {
    lines.push(`${result.ok ? 'ok  ' : 'FAIL'} two-users ${result.id}`);
    for (const round of result.rounds) {
      lines.push(`  ${round.writer} が ${round.token} を書いた`);
      for (const tab of round.tabs) {
        lines.push(`    ${tab.ok ? 'ok  ' : 'FAIL'} ${tab.user} タブ${tab.tab} (${tab.expected === 'shows' ? '届く' : '届かない'}): ${tab.detail}`);
      }
      for (const leak of round.leaks) lines.push(`    FAIL 漏れ ${leak}`);
    }
    lines.push(`  元の値に戻した: ${result.restored ? 'はい' : 'いいえ'}`);
    lines.push(`  証拠: ${result.evidence}`);
  }
  return lines.join('\n');
}
