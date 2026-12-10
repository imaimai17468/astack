/**
 * アプリのソースからモデルに要るものを読む。
 * - db.ts: 表とフィールドの型と seed の行 (モデルの最初の状態)
 * - 権限ヘルパーのモジュール: export された async 関数
 * - *.reactive.tsx: サーバー部 (最初の useReactiveState かフックの呼び出しの前まで) と使われる setter
 * - カスタムフック: FieldRef の引数を setter 付きで束ねるもの
 * アプリのソースを読むのはこのモジュールだけにする。別の読み方 (例: domain/ の純粋な権限の関数) は
 * ここに並べて足し、generate.ts は読んだ結果だけを使う。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import ts from 'typescript';

import { type Helper, type Schema, unsupported, UnsupportedError } from './translate.ts';

export type Seed = ReadonlyMap<string, ReadonlyMap<string, Readonly<Record<string, string | boolean | number>>>>;

export interface Database {
  readonly schema: Schema;
  readonly seed: Seed;
}

export interface FieldWrite {
  readonly table: string;
  /** レコードの id を出す式 (サーバー部の中の名前で書く)。 */
  readonly id: ts.Expression;
  /** ref 経由なら ref の名前。 */
  readonly ref: string | null;
  readonly field: string;
  readonly line: number;
  /** 書き込みの経路: setter の名前かフックの名前。 */
  readonly via: string;
}

export interface Component {
  readonly file: string;
  readonly name: string;
  readonly props: readonly string[];
  readonly serverPart: readonly ts.Statement[];
  readonly writes: readonly FieldWrite[];
  readonly source: ts.SourceFile;
}

export function parse(file: string, text = readFileSync(file, 'utf8')): ts.SourceFile {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

function literalValue(node: ts.Expression): string | boolean | number {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isNumericLiteral(node)) return Number(node.text.replaceAll('_', ''));
  return unsupported(node, 'seed の値は文字列か真偽値か数で書く');
}

function propertyName(node: ts.PropertyName): string {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node)) return node.text;
  return unsupported(node, '名前を読めない');
}

/** db.ts の database({...}, { seed }) を読む。 */
export function readDatabase(file: string): Database {
  const source = parse(file);
  let call: ts.CallExpression | undefined;
  const visit = (node: ts.Node): void => {
    if (call === undefined && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'database') call = node;
    else ts.forEachChild(node, visit);
  };
  visit(source);
  if (call === undefined) throw new UnsupportedError(`${file}: database(...) が無い`);
  const [tablesArg, optionsArg] = call.arguments;
  if (tablesArg === undefined || !ts.isObjectLiteralExpression(tablesArg)) unsupported(call, 'database の最初の引数はオブジェクトで書く');
  const tables = new Map<string, Map<string, 'text' | 'boolean' | 'integer'>>();
  for (const property of tablesArg.properties) {
    if (!ts.isPropertyAssignment(property)) unsupported(property, '表の宣言');
    const table = property.initializer;
    if (!ts.isCallExpression(table) || !ts.isIdentifier(table.expression) || table.expression.text !== 'table') unsupported(property, 'table(...) で宣言する');
    const fieldsArg = table.arguments[0];
    if (fieldsArg === undefined || !ts.isObjectLiteralExpression(fieldsArg)) unsupported(table, 'フィールドはオブジェクトで書く');
    const fields = new Map<string, 'text' | 'boolean' | 'integer'>();
    for (const field of fieldsArg.properties) {
      if (!ts.isPropertyAssignment(field) || !ts.isCallExpression(field.initializer) || !ts.isIdentifier(field.initializer.expression)) unsupported(field, 'フィールドの宣言');
      const kind = field.initializer.expression.text;
      if (kind !== 'text' && kind !== 'boolean' && kind !== 'integer') unsupported(field, '知らないフィールドの型');
      fields.set(propertyName(field.name), kind);
    }
    tables.set(propertyName(property.name), fields);
  }
  const seed = new Map<string, Map<string, Record<string, string | boolean | number>>>();
  for (const name of tables.keys()) seed.set(name, new Map());
  if (optionsArg !== undefined && ts.isObjectLiteralExpression(optionsArg)) {
    for (const option of optionsArg.properties) {
      if (!ts.isPropertyAssignment(option) || propertyName(option.name) !== 'seed') continue;
      if (!ts.isObjectLiteralExpression(option.initializer)) unsupported(option, 'seed はオブジェクトで書く');
      for (const tableSeed of option.initializer.properties) {
        if (!ts.isPropertyAssignment(tableSeed) || !ts.isObjectLiteralExpression(tableSeed.initializer)) unsupported(tableSeed, 'seed の表');
        const rows = seed.get(propertyName(tableSeed.name));
        if (rows === undefined) unsupported(tableSeed, 'seed に宣言の無い表');
        for (const row of tableSeed.initializer.properties) {
          if (!ts.isPropertyAssignment(row) || !ts.isObjectLiteralExpression(row.initializer)) unsupported(row, 'seed の行');
          const record: Record<string, string | boolean | number> = {};
          for (const cell of row.initializer.properties) {
            if (!ts.isPropertyAssignment(cell)) unsupported(cell, 'seed のセル');
            record[propertyName(cell.name)] = literalValue(cell.initializer);
          }
          rows.set(propertyName(row.name), record);
        }
      }
    }
  }
  return { schema: { tables }, seed };
}

function functionParams(fn: ts.FunctionLikeDeclaration): string[] {
  return fn.parameters.map((param) => {
    if (!ts.isIdentifier(param.name)) unsupported(param, 'ヘルパーの引数は名前で受ける');
    return param.name.text;
  });
}

/** 権限ヘルパーのモジュールの export された関数。 */
export function readHelpers(file: string): Map<string, Helper> {
  const source = parse(file);
  const helpers = new Map<string, Helper>();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name !== undefined && statement.body !== undefined) {
      helpers.set(statement.name.text, {
        name: statement.name.text,
        params: functionParams(statement),
        body: statement.body.statements,
        file: source,
      });
    }
  }
  return helpers;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const file = path.join(dir, entry);
    if (statSync(file).isDirectory()) walk(file, out);
    else out.push(file);
  }
  return out;
}

export function reactiveComponents(srcDir: string): string[] {
  return walk(srcDir).filter((file) => file.endsWith('.reactive.tsx')).sort();
}

function containsCall(node: ts.Node, test: (name: string) => boolean): boolean {
  let found = false;
  const visit = (child: ts.Node): void => {
    if (found) return;
    if (ts.isCallExpression(child) && ts.isIdentifier(child.expression) && test(child.expression.text)) found = true;
    else ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

const isHook = (name: string): boolean => /^use[A-Z]/.test(name);

/** 名前が宣言以外で使われる回数。 */
function uses(root: ts.Node, name: string, declaration: ts.Node): number {
  let count = 0;
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && node.text === name && node !== declaration) count += 1;
    ts.forEachChild(node, visit);
  };
  visit(root);
  return count;
}

/** ref.f か db.T.ref(id).f を表と id とフィールドに分ける。 */
function fieldRef(node: ts.Expression, refs: ReadonlyMap<string, string>): { table: string; id: ts.Expression | null; ref: string | null; field: string } | null {
  if (!ts.isPropertyAccessExpression(node)) return null;
  const field = node.name.text;
  const target = node.expression;
  if (ts.isIdentifier(target) && refs.has(target.text)) return { table: refs.get(target.text) as string, id: null, ref: target.text, field };
  if (ts.isCallExpression(target) && ts.isPropertyAccessExpression(target.expression) && target.expression.name.text === 'ref') {
    const db = target.expression.expression;
    if (ts.isPropertyAccessExpression(db) && ts.isIdentifier(db.expression) && db.expression.text === 'db') {
      const [id] = target.arguments;
      if (id !== undefined) return { table: db.name.text, id, ref: null, field };
    }
  }
  return null;
}

/** フックのどの引数が setter 付きで束ねられるか。 */
export function hookWrites(file: string, name: string): number[] {
  const source = parse(file);
  const written: number[] = [];
  for (const statement of source.statements) {
    if (!ts.isFunctionDeclaration(statement) || statement.name?.text !== name || statement.body === undefined) continue;
    const params = statement.parameters.map((param) => (ts.isIdentifier(param.name) ? param.name.text : ''));
    const visit = (node: ts.Node): void => {
      if (ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name) && node.initializer !== undefined && ts.isCallExpression(node.initializer)
        && ts.isIdentifier(node.initializer.expression) && node.initializer.expression.text === 'useReactiveState') {
        const [arg] = node.initializer.arguments;
        const setter = node.name.elements[1];
        if (arg !== undefined && ts.isIdentifier(arg) && setter !== undefined && ts.isBindingElement(setter) && ts.isIdentifier(setter.name)) {
          const index = params.indexOf(arg.text);
          if (index !== -1 && uses(statement.body as ts.Block, setter.name.text, setter.name) > 0) written.push(index);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(statement.body);
  }
  return written;
}

/** import の指定をファイルに解く。@/ は src を指す。 */
function resolveImport(srcDir: string, from: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith('@/')) base = path.join(srcDir, specifier.slice(2));
  else if (specifier.startsWith('.')) base = path.resolve(path.dirname(from), specifier);
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

export function readComponent(srcDir: string, file: string, text?: string): Component | null {
  const source = parse(file, text);
  const fn = source.statements.find((statement): statement is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(statement) && (statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword) ?? false));
  if (fn === undefined || fn.body === undefined) return null;
  const imports = new Map<string, string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const named = statement.importClause?.namedBindings;
    if (named !== undefined && ts.isNamedImports(named)) {
      for (const element of named.elements) imports.set(element.name.text, statement.moduleSpecifier.text);
    }
  }
  const props: string[] = [];
  const [first] = fn.parameters;
  if (first !== undefined && ts.isObjectBindingPattern(first.name)) {
    for (const element of first.name.elements) {
      if (ts.isIdentifier(element.name)) props.push(element.name.text);
    }
  }
  const statements = fn.body.statements;
  const end = statements.findIndex((statement) => ts.isReturnStatement(statement) || containsCall(statement, isHook));
  const serverPart = end === -1 ? statements : statements.slice(0, end);
  const refs = new Map<string, string>();
  for (const statement of serverPart) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.initializer !== undefined && ts.isCallExpression(declaration.initializer)) {
        const callee = declaration.initializer.expression;
        if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'ref' && ts.isPropertyAccessExpression(callee.expression)
          && ts.isIdentifier(callee.expression.expression) && callee.expression.expression.text === 'db') {
          refs.set(declaration.name.text, callee.expression.name.text);
        }
      }
    }
  }
  const writes: FieldWrite[] = [];
  const line = (node: ts.Node): number => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.initializer !== undefined && ts.isCallExpression(node.initializer) && ts.isIdentifier(node.initializer.expression)) {
      const callee = node.initializer.expression.text;
      if (callee === 'useReactiveState' && ts.isArrayBindingPattern(node.name)) {
        const [arg] = node.initializer.arguments;
        const setter = node.name.elements[1];
        const target = arg === undefined ? null : fieldRef(arg, refs);
        if (target !== null && setter !== undefined && ts.isBindingElement(setter) && ts.isIdentifier(setter.name)
          && uses(fn.body as ts.Block, setter.name.text, setter.name) > 0) {
          writes.push({ table: target.table, id: target.id ?? (arg as ts.Expression), ref: target.ref, field: target.field, line: line(node), via: setter.name.text });
        }
      } else if (isHook(callee) && callee !== 'useReactiveState') {
        const specifier = imports.get(callee);
        const hookFile = specifier === undefined ? null : resolveImport(srcDir, file, specifier);
        if (hookFile !== null) {
          for (const index of hookWrites(hookFile, callee)) {
            const arg = node.initializer.arguments[index];
            const target = arg === undefined ? null : fieldRef(arg, refs);
            if (target !== null) writes.push({ table: target.table, id: target.id ?? (arg as ts.Expression), ref: target.ref, field: target.field, line: line(node), via: callee });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(fn.body);
  return { file, name: fn.name?.text ?? path.basename(file), props, serverPart, writes, source };
}
