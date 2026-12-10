/**
 * 検証で使うブラウザ。人ごとに 1 つのコンテキスト（クッキーを共有するタブの束）を作る。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { chromium, type Browser, type BrowserContext, type Locator, type Page } from 'playwright-core';

import type { Handle, UserAuth, WriteStep } from './config.ts';

export async function openBrowser(): Promise<Browser> {
  try {
    return await chromium.launch({ headless: process.env.ATEMPLATE_HEADED !== '1' });
  } catch (error) {
    throw new Error(
      `Chromium を起動できない。インストール方法: node ${path.join(import.meta.dirname, '..', 'node_modules', 'playwright-core', 'cli.js')} install chromium\n${String(error)}`,
    );
  }
}

export interface Captured {
  readonly url: string;
  readonly status: number;
  readonly body: string;
}

export interface UserSession {
  readonly name: string;
  readonly context: BrowserContext;
  readonly captured: Captured[];
}

const TEXT_TYPES = /json|text|javascript|x-component|octet-stream/;

/** 人のコンテキストを作り、そのコンテキストが受け取った応答の本文をすべて記録する。 */
export async function openUser(browser: Browser, baseURL: string, name: string, auth: UserAuth): Promise<UserSession> {
  const context = await browser.newContext(
    auth.kind === 'storageState' ? { baseURL, storageState: auth.file } : { baseURL },
  );
  const captured: Captured[] = [];
  context.on('response', (response) => {
    const type = response.headers()['content-type'] ?? '';
    if (!TEXT_TYPES.test(type) || type.includes('event-stream')) return;
    response
      .text()
      .then((body) => captured.push({ url: response.url(), status: response.status(), body }))
      .catch(() => {});
  });
  if (auth.kind === 'button') {
    const page = await context.newPage();
    await page.goto(auth.path, { waitUntil: 'networkidle', timeout: 180_000 });
    const signedIn = page.waitForResponse((response) => response.request().method() === 'POST', { timeout: 60_000 });
    await page.getByRole('button', { name: auth.button }).click();
    const response = await signedIn;
    await page.waitForLoadState('networkidle');
    const cookies = await context.cookies();
    if (cookies.length === 0) {
      throw new Error(`${name} のサインインでクッキーが付かなかった（${response.status()} ${response.url()}: ${(await response.text()).slice(0, 200)}）`);
    }
    await page.close();
  }
  return { name, context, captured };
}

export function locate(page: Page, target: Handle): Locator {
  return page.getByRole(target.role as Parameters<Page['getByRole']>[0], {
    name: target.name,
    exact: target.exact ?? true,
  });
}

export async function perform(page: Page, step: WriteStep, value: string): Promise<void> {
  const target = locate(page, step);
  switch (step.action) {
    case 'fill':
      await target.fill(value);
      return;
    case 'click':
      await target.click();
      return;
    case 'check':
      await target.check();
      return;
    case 'uncheck':
      await target.uncheck();
      return;
    case 'select':
      await target.selectOption(value);
      return;
  }
}

/** 画面に見えている文字と入力欄の値に token があるか。 */
export async function shows(page: Page, token: string): Promise<boolean> {
  return page.evaluate((needle) => {
    if (document.body.innerText.includes(needle)) return true;
    for (const element of document.querySelectorAll('input, textarea, select')) {
      if ((element as HTMLInputElement).value.includes(needle)) return true;
    }
    return false;
  }, token);
}

export async function waitShows(page: Page, token: string, timeoutMs: number): Promise<boolean> {
  try {
    await page.waitForFunction(
      (needle) => {
        if (document.body.innerText.includes(needle)) return true;
        for (const element of document.querySelectorAll('input, textarea, select')) {
          if ((element as HTMLInputElement).value.includes(needle)) return true;
        }
        return false;
      },
      token,
      { timeout: timeoutMs },
    );
    return true;
  } catch {
    return false;
  }
}

export interface Evidence {
  readonly dir: string;
  file(name: string): string;
  json(name: string, value: unknown): void;
  snapshot(page: Page, name: string): Promise<void>;
}

export function evidence(dir: string): Evidence {
  mkdirSync(dir, { recursive: true });
  return {
    dir,
    file: (name) => path.join(dir, name),
    json(name, value) {
      writeFileSync(path.join(dir, name), `${JSON.stringify(value, null, 2)}\n`);
    },
    async snapshot(page, name) {
      // 証拠の撮影が失敗しても検証は止めない。撮れなかったことを残す。
      try {
        writeFileSync(path.join(dir, `${name}.aria.yaml`), await page.locator('body').ariaSnapshot({ timeout: 10_000 }));
      } catch (error) {
        writeFileSync(path.join(dir, `${name}.aria.error.txt`), String(error));
      }
      try {
        await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true, animations: 'disabled', timeout: 10_000 });
      } catch (error) {
        writeFileSync(path.join(dir, `${name}.png.error.txt`), String(error));
      }
    },
  };
}

export function runId(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
}
