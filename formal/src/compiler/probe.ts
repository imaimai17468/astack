/**
 * コンパイラに渡す .reactive.tsx を作る。ブラウザ向けの出力にサーバーの値が残っていないかを見る。
 *
 * サーバー部の値には見分けやすい名前 (srvUserQ7 など) を付ける。ブラウザ向けの出力にその名前か
 * サーバーのモジュールが 1 つでも出ればサーバーに依存する式がブラウザ側に残ったとみなす。
 */
import fc from 'fast-check';

export const SERVER_NAMES = ['srvUserQ7', 'srvAccessQ7', 'srvLabelQ7', 'srvRowQ7'] as const;
export const SERVER_MODULES = ['@/db', '@/permissions', '@/auth', '@arkorlab/reactive-state/server'] as const;

/** サーバー部の値から作る式。 */
const serverExpression = fc.constantFrom(
  'srvUserQ7.id',
  'srvAccessQ7.project.title',
  'srvLabelQ7',
  'srvAccessQ7.canEdit',
  'srvRowQ7?.title',
);

/** 式を包む形。包んでも名前は残る。コンパイラが見落とせば出力に出る。 */
const wrapped = fc.tuple(serverExpression, fc.constantFrom(
  (e: string) => e,
  (e: string) => `String(${e})`,
  (e: string) => `(${e})`,
  (e: string) => `[${e}][0]`,
  (e: string) => `({ v: ${e} }).v`,
  (e: string) => `(${e} ?? '')`,
  (e: string) => `\`\${${e}}!\``,
)).map(([e, wrap]) => wrap(e));

/** 値を置く場所。どれも状態を持つコンポーネントの中。 */
export type Site =
  | { readonly kind: 'markup'; readonly expr: string }
  | { readonly kind: 'attribute'; readonly expr: string }
  | { readonly kind: 'handler'; readonly expr: string }
  | { readonly kind: 'condition'; readonly expr: string }
  | { readonly kind: 'local'; readonly expr: string }
  | { readonly kind: 'closure'; readonly expr: string }
  | { readonly kind: 'child-prop'; readonly expr: string }
  | { readonly kind: 'state-initial'; readonly expr: string };

const site: fc.Arbitrary<Site> = fc.tuple(
  fc.constantFrom<Site['kind']>('markup', 'attribute', 'handler', 'condition', 'local', 'closure', 'child-prop', 'state-initial'),
  wrapped,
).map(([kind, expr]) => ({ kind, expr }));

export interface Probe {
  readonly label: string;
  readonly sites: readonly Site[];
}

export const probeArbitrary: fc.Arbitrary<Probe> = fc.record({
  label: fc.constantFrom('srvAccessQ7.project.title', "srvAccessQ7.canEdit ? 'edit' : 'read'", '`${srvUserQ7.id}:${srvAccessQ7.project.id}`'),
  sites: fc.array(site, { minLength: 1, maxLength: 3 }),
});

/** probe から .reactive.tsx の本文を作る。 */
export function probeSource(probe: Probe): string {
  const locals: string[] = [];
  const markup: string[] = [];
  let initial = '0';
  probe.sites.forEach((each, index) => {
    switch (each.kind) {
      case 'markup':
        markup.push(`      <p>{${each.expr}}</p>`);
        break;
      case 'attribute':
        markup.push(`      <p title={String(${each.expr})}>a${index}</p>`);
        break;
      case 'handler':
        markup.push(`      <button type="button" onClick={() => { console.log(${each.expr}); setCount((c) => c + 1); }}>h${index}</button>`);
        break;
      case 'condition':
        markup.push(`      {${each.expr} ? <b>c${index}</b> : null}`);
        break;
      case 'local':
        locals.push(`  const local${index} = ${each.expr};`);
        markup.push(`      <p>{local${index}}</p>`);
        break;
      case 'closure':
        locals.push(`  const read${index} = () => ${each.expr};`);
        markup.push(`      <button type="button" onClick={() => { console.log(read${index}()); }}>f${index}</button>`);
        break;
      case 'child-prop':
        markup.push(`      <TodoCommands projectId={String(${each.expr})} id="t1" />`);
        break;
      case 'state-initial':
        initial = `String(${each.expr}).length`;
        break;
    }
  });
  return [
    "import { useReactiveState } from 'framework/react';",
    "import { requireUser } from '@/auth';",
    "import { db } from '@/db';",
    "import { requireProjectAccess } from '@/permissions';",
    "import TodoCommands from '@/components/todo-commands.reactive';",
    '',
    'export default async function AtemplateProbe({ projectId }: { projectId: string }) {',
    '  const srvUserQ7 = await requireUser();',
    '  const srvAccessQ7 = await requireProjectAccess(srvUserQ7, projectId);',
    "  const srvRowQ7 = await db.todos.get('t1');",
    `  const srvLabelQ7 = ${probe.label};`,
    `  const [count, setCount] = useReactiveState(${initial});`,
    ...locals,
    '  return (',
    '    <section>',
    '      <button type="button" onClick={() => setCount((c) => c + 1)}>{count}</button>',
    ...markup,
    '    </section>',
    '  );',
    '}',
    '',
  ].join('\n');
}

/** 出力がブラウザに配られるか。 */
export function isBrowserOutput(file: string, text: string): boolean {
  return file.endsWith('.client.tsx') || /^\s*(?:\/\/[^\n]*\n\s*)*['"]use client['"]/.test(text);
}

/** ブラウザ向けの出力に残ったサーバーの名前とモジュール。 */
export function leaks(text: string): string[] {
  const found: string[] = [];
  for (const name of SERVER_NAMES) {
    if (new RegExp(`\\b${name}\\b`).test(text)) found.push(name);
  }
  for (const module of SERVER_MODULES) {
    if (text.includes(`'${module}'`) || text.includes(`"${module}"`)) found.push(module);
  }
  return found;
}
