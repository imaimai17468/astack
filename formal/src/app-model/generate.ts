/**
 * アプリ用の TLA+ モデルを作る。
 *
 * モデルの中身:
 * - 状態: db.ts の表ごとに 1 つの変数。最初は seed の行。
 * - 環境の動き: サーバー部が読む表の行を消す。条件で読む真偽値のフィールドを切り替える。
 *   (メンバーを外すことや編集権限を外すことを表す)
 * - 書き込み: setter を使うコンポーネントごとに作る。どの利用者がどの props で書いても扱う。
 *   authority の再生 (サーバー部を今の状態で動かす) が通れば書き込みが通る。
 * - 性質:
 *   WritesFollowRule: 通った書き込みは期待の表 (expect.json の writes) のヘルパーも通る。
 *   RemovedMemberCannotWrite: 通った書き込みの書き手はその範囲の持ち主かメンバーである。
 *
 * 使い方: node formal/src/app-model/generate.ts --src <アプリの src> --expect <expect.json> [--out <dir>] [--only <性質>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import ts from 'typescript';

import { type Component, type Database, reactiveComponents, readComponent, readDatabase, readHelpers } from './extract.ts';
import { type Context, type Scope, tableVar, tlaString, translateExpression, translateHelper, translateStatements, UnsupportedError, VALUE } from './translate.ts';

export interface AppExpectation {
  /** 権限ヘルパーのモジュール。src からのパス。 */
  readonly permissions: string;
  /** db.ts。src からのパス。 */
  readonly database?: string;
  /** どの表にも出てこない利用者の名前。 */
  readonly outsider?: string;
  readonly scope: {
    readonly owner: { readonly table: string; readonly user: string };
    readonly member: { readonly table: string; readonly user: string; readonly scope: string };
    /** 表ごとに行がどの範囲 (owner の表の id) に属するかを示すフィールド。 */
    readonly of: Readonly<Record<string, string>>;
  };
  /** 表ごとに書き込みに要るはずのヘルパーと行のどのフィールドを引数に渡すか。 */
  readonly writes: Readonly<Record<string, { readonly helper: string; readonly args: readonly string[] }>>;
}

export const PROPERTIES = ['WritesFollowRule', 'RemovedMemberCannotWrite'] as const;
export type Property = (typeof PROPERTIES)[number];

export interface CoveredWrite {
  readonly component: string;
  readonly file: string;
  readonly line: number;
  readonly table: string;
  readonly field: string;
  readonly via: string;
  /** サーバー部が呼ぶ権限ヘルパー。 */
  readonly guards: readonly string[];
}

export interface GeneratedModel {
  readonly tla: string;
  readonly cfg: string;
  readonly covered: readonly CoveredWrite[];
  readonly users: readonly string[];
}

function seedValue(value: string | boolean | number): string {
  if (typeof value === 'string') return tlaString(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

function defaultValue(kind: 'text' | 'boolean' | 'integer'): string {
  return kind === 'text' ? '""' : kind === 'boolean' ? 'FALSE' : '0';
}

function seedDefinition(database: Database, table: string): string {
  const rows = database.seed.get(table) ?? new Map();
  const fields = database.schema.tables.get(table) ?? new Map();
  if (rows.size === 0) return `[i \\in {} |-> Null]`;
  const records = [...rows].map(([id, row]) => {
    const cells = [`id |-> ${tlaString(id)}`, ...[...fields].map(([field, kind]) => `${field} |-> ${row[field] === undefined ? defaultValue(kind) : seedValue(row[field])}`)];
    return `i = ${tlaString(id)} -> [${cells.join(', ')}]`;
  });
  const ids = [...rows.keys()].map(tlaString).join(', ');
  return `[i \\in {${ids}} |->\n    CASE ${records.join('\n      [] ')}]`;
}

/** サーバー部の中で呼ぶ権限ヘルパーの名前。 */
function guardNames(component: Component, helpers: ReadonlyMap<string, unknown>): string[] {
  const names: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && helpers.has(node.expression.text)) names.push(node.expression.text);
    ts.forEachChild(node, visit);
  };
  for (const statement of component.serverPart) visit(statement);
  return names;
}

function safeName(text: string): string {
  return text.replace(/[^A-Za-z0-9]/g, '_');
}

export interface GenerateInput {
  readonly srcDir: string;
  readonly expectation: AppExpectation;
  /** ファイルの中身を差し替える (壊した版のため)。src からのパス -> 中身。 */
  readonly overrides?: Readonly<Record<string, string>>;
  readonly only?: readonly Property[];
  readonly moduleName?: string;
}

export function generateAppModel(input: GenerateInput): GeneratedModel {
  const { srcDir, expectation } = input;
  const moduleName = input.moduleName ?? 'AppPermissions';
  const database = readDatabase(path.join(srcDir, expectation.database ?? 'db.ts'));
  const helpers = readHelpers(path.join(srcDir, expectation.permissions));
  const context: Context = {
    schema: database.schema,
    helpers,
    translated: new Map(),
    userFields: new Set(),
    readTables: new Set(),
    readBooleans: new Set(),
    counter: { value: 0 },
  };
  const overrides = new Map(Object.entries(input.overrides ?? {}).map(([file, text]) => [path.join(srcDir, file), text]));
  const guards: string[] = [];
  const actions: string[] = [];
  const actionNames: string[] = [];
  const covered: CoveredWrite[] = [];

  for (const file of reactiveComponents(srcDir)) {
    const component = readComponent(srcDir, file, overrides.get(file));
    if (component === null || component.writes.length === 0) continue;
    const scope: Scope = { vars: new Map(), refs: new Map(), actingUser: 'u' };
    for (const prop of component.props) scope.vars.set(prop, { code: `p_${prop}`, type: VALUE });
    const guard = translateStatements(component.serverPart, scope, context);
    const writeIds = component.writes.map((write) => {
      if (!database.schema.tables.has(write.table)) throw new UnsupportedError(`${file}:${write.line}: db.ts に ${write.table} が無い`);
      if (write.ref !== null) {
        const ref = scope.refs.get(write.ref);
        if (ref === undefined) throw new UnsupportedError(`${file}:${write.line}: ${write.ref} をサーバー部で宣言していない`);
        return ref.id.code;
      }
      return translateExpression(write.id, scope, context).code;
    });
    const used = component.props.filter((prop) => guard.code.includes(`p_${prop}`) || writeIds.some((id) => id.includes(`p_${prop}`)));
    const params = ['u', ...used.map((prop) => `p_${prop}`)];
    const guardName = `G_${safeName(component.name)}`;
    const relative = path.relative(srcDir, file);
    guards.push(`\\* ${relative} のサーバー部\n${guardName}(${params.join(', ')}) ==\n  ${guard.code}`);
    const names = guardNames(component, helpers);
    component.writes.forEach((write, index) => {
      const action = `W_${safeName(component.name)}_${write.field}_${index + 1}`;
      const quantifiers = ['u \\in Users', ...used.map((prop) => `p_${prop} \\in Ids`)].join(', ');
      const table = tableVar(write.table);
      actions.push([
        `\\* ${relative}:${write.line} ${write.via} が ${write.table}.${write.field} に書く`,
        `${action} ==`,
        `  \\E ${quantifiers} :`,
        `    LET rid == ${writeIds[index]} IN`,
        `    /\\ ${guardName}(${params.join(', ')}).ok`,
        `    /\\ rid \\in DOMAIN ${table}`,
        `    /\\ last' = [component |-> ${tlaString(component.name)}, table |-> ${tlaString(write.table)}, field |-> ${tlaString(write.field)},`,
        `                user |-> u, record |-> rid,`,
        `                rule |-> Rule_${write.table}(u, ${table}[rid]),`,
        `                member |-> InScope(u, Scope_${write.table}(${table}[rid]))]`,
        `    /\\ UNCHANGED tables`,
      ].join('\n'));
      actionNames.push(action);
      covered.push({ component: component.name, file: relative, line: write.line, table: write.table, field: write.field, via: write.via, guards: names });
    });
  }
  if (covered.length === 0) throw new UnsupportedError(`${srcDir}: setter を使うコンポーネントが無い`);

  const writtenTables = [...new Set(covered.map((write) => write.table))].sort();
  const rules: string[] = [];
  for (const table of writtenTables) {
    const rule = expectation.writes[table];
    if (rule === undefined) throw new UnsupportedError(`expect.json の writes に ${table} が無い (${covered.find((write) => write.table === table)?.file} が書く)`);
    translateHelper(rule.helper, context);
    rules.push(`Rule_${table}(u, rec) == H_${rule.helper}([id |-> u]${rule.args.map((arg) => `, rec.${arg}`).join('')}).ok`);
    const scopeField = expectation.scope.of[table];
    if (scopeField === undefined) throw new UnsupportedError(`expect.json の scope.of に ${table} が無い`);
    rules.push(`Scope_${table}(rec) == rec.${scopeField}`);
  }

  const { owner, member } = expectation.scope;
  context.readTables.add(member.table);
  const tables = [...database.schema.tables.keys()];
  const userFields = [...context.userFields].sort();
  if (userFields.length === 0) throw new UnsupportedError('user.id と比べるフィールドが見つからない。利用者の集合を作れない');
  const users = new Set<string>();
  for (const field of userFields) {
    const [table, name] = field.split('.') as [string, string];
    for (const row of database.seed.get(table)?.values() ?? []) {
      const value = row[name];
      if (typeof value === 'string') users.add(value);
    }
  }
  users.add(expectation.outsider ?? 'outsider');
  const ids = new Set<string>();
  for (const rows of database.seed.values()) for (const id of rows.keys()) ids.add(id);

  const environment: string[] = [];
  const others = (table: string) => tables.filter((other) => other !== table).map(tableVar);
  for (const table of [...context.readTables].sort()) {
    const variable = tableVar(table);
    const name = `Delete_${table}`;
    environment.push(`${name} ==\n  \\E i \\in DOMAIN ${variable} :\n    /\\ ${variable}' = [j \\in DOMAIN ${variable} \\ {i} |-> ${variable}[j]]\n    /\\ UNCHANGED <<${[...others(table), 'last'].join(', ')}>>`);
    actionNames.push(name);
  }
  for (const field of [...context.readBooleans].sort()) {
    const [table, name] = field.split('.') as [string, string];
    const variable = tableVar(table);
    const action = `Flip_${table}_${name}`;
    environment.push(`${action} ==\n  \\E i \\in DOMAIN ${variable} :\n    /\\ ${variable}' = [${variable} EXCEPT ![i].${name} = ~@]\n    /\\ UNCHANGED <<${[...others(table), 'last'].join(', ')}>>`);
    actionNames.push(action);
  }

  const helperDefinitions = [...context.translated.values()].map((helper) => helper.definition);
  const only = input.only ?? PROPERTIES;
  const tla = [
    `---- MODULE ${moduleName} ----`,
    `\\* astack-formal の生成器が書いた。手で直さない。`,
    `\\* 元: ${expectation.permissions} と *.reactive.tsx のサーバー部と setter。`,
    `EXTENDS Integers, FiniteSets, TLC`,
    ``,
    `CONSTANT Null`,
    ``,
    `Users == {${[...users].sort().map(tlaString).join(', ')}}`,
    `\\* props に入りうる id: seed のすべての行の id`,
    `Ids == {${[...ids].sort().map(tlaString).join(', ')}}`,
    ``,
    ...tables.map((table) => `Seed_${table} == ${seedDefinition(database, table)}`),
    ``,
    `VARIABLES ${[...tables.map(tableVar), 'last'].join(', ')}`,
    `tables == <<${tables.map(tableVar).join(', ')}>>`,
    `vars == <<${[...tables.map(tableVar), 'last'].join(', ')}>>`,
    ``,
    `Get(T, i) == IF i \\in DOMAIN T THEN T[i] ELSE Null`,
    `First(S) == IF S = {} THEN Null ELSE CHOOSE x \\in S : TRUE`,
    `Deny == [ok |-> FALSE, val |-> Null]`,
    `Allow(v) == [ok |-> TRUE, val |-> v]`,
    ``,
    `\\* 権限ヘルパー (${expectation.permissions})`,
    ...helperDefinitions.flatMap((definition) => [definition, '']),
    `\\* setter を使うコンポーネントのサーバー部`,
    ...guards.flatMap((guard) => [guard, '']),
    `\\* 期待の表 (expect.json)`,
    ...rules,
    `InScope(u, s) ==`,
    `  \\/ (Get(${tableVar(owner.table)}, s) # Null /\\ Get(${tableVar(owner.table)}, s).${owner.user} = u)`,
    `  \\/ \\E m \\in DOMAIN ${tableVar(member.table)} : ${tableVar(member.table)}[m].${member.user} = u /\\ ${tableVar(member.table)}[m].${member.scope} = s`,
    ``,
    `Init ==`,
    ...tables.map((table) => `  /\\ ${tableVar(table)} = Seed_${table}`),
    `  /\\ last = Null`,
    ``,
    ...environment.flatMap((action) => [action, '']),
    ...actions.flatMap((action) => [action, '']),
    `Next ==`,
    ...actionNames.map((name) => `  \\/ ${name}`),
    ``,
    `Spec == Init /\\ [][Next]_vars`,
    ``,
    `\\* 通った書き込みは期待の表のヘルパーも通る。`,
    `WritesFollowRule == last = Null \\/ last.rule`,
    `\\* 通った書き込みの書き手はその範囲の持ち主かメンバーである。`,
    `RemovedMemberCannotWrite == last = Null \\/ last.member`,
    `====`,
    ``,
  ].join('\n');
  const cfg = [
    `\\* astack-formal の生成器が書いた。`,
    `SPECIFICATION Spec`,
    `CONSTANT Null = Null`,
    ...only.map((property) => `INVARIANT ${property}`),
    ``,
  ].join('\n');
  return { tla, cfg, covered, users: [...users].sort() };
}

export function readExpectation(file: string): AppExpectation {
  return JSON.parse(readFileSync(file, 'utf8')) as AppExpectation;
}

function main(): number {
  const { values } = parseArgs({
    options: {
      src: { type: 'string' },
      expect: { type: 'string' },
      out: { type: 'string' },
    },
  });
  if (values.src === undefined || values.expect === undefined) {
    console.error('使い方: node formal/src/app-model/generate.ts --src <アプリの src> --expect <expect.json> [--out <dir>]');
    return 2;
  }
  try {
    const model = generateAppModel({ srcDir: path.resolve(values.src), expectation: readExpectation(values.expect) });
    const out = path.resolve(values.out ?? '.');
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, 'AppPermissions.tla'), model.tla);
    writeFileSync(path.join(out, 'AppPermissions.cfg'), model.cfg);
    for (const write of model.covered) {
      console.log(`${write.file}:${write.line} ${write.component} ${write.table}.${write.field} (${write.via}) <- ${write.guards.join(', ') || 'ヘルパー無し'}`);
    }
    console.log(`書いた: ${path.join(out, 'AppPermissions.tla')}`);
    return 0;
  } catch (error) {
    if (error instanceof UnsupportedError) {
      console.error(`生成できない: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

if (import.meta.main) process.exitCode = main();
