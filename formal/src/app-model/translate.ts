/**
 * 権限ヘルパーとサーバー部の TypeScript を TLA+ の式に訳す。
 * 訳せるのは権限チェックによく出る小さな部分だけ。知らない形に出会ったら場所を添えて止まる。
 * 推測では訳さない。推測で訳すとコードと違うモデルが通ってしまう。
 */
import ts from 'typescript';

export class UnsupportedError extends Error {}

export type Type =
  | { readonly kind: 'bool' }
  | { readonly kind: 'value' }
  | { readonly kind: 'user' }
  | { readonly kind: 'row'; readonly table: string }
  | { readonly kind: 'rows'; readonly table: string }
  | { readonly kind: 'record'; readonly fields: ReadonlyMap<string, Type> };

export interface Typed {
  readonly code: string;
  readonly type: Type;
}

export const BOOL: Type = { kind: 'bool' };
export const VALUE: Type = { kind: 'value' };
export const USER: Type = { kind: 'user' };

export interface Schema {
  /** 表の名前 -> フィールドの名前 -> text / boolean / integer */
  readonly tables: ReadonlyMap<string, ReadonlyMap<string, 'text' | 'boolean' | 'integer'>>;
}

export interface Helper {
  readonly name: string;
  readonly params: readonly string[];
  readonly body: readonly ts.Statement[];
  readonly file: ts.SourceFile;
}

/** 訳したヘルパー: TLA+ の演算子の定義と成功したときに返す値の型。 */
export interface TranslatedHelper {
  readonly name: string;
  readonly definition: string;
  readonly returns: Type;
}

export interface Context {
  readonly schema: Schema;
  readonly helpers: ReadonlyMap<string, Helper>;
  readonly translated: Map<string, TranslatedHelper>;
  /** user.id と比べられた表のフィールド (例: projects.ownerId)。利用者の集合を作るのに使う。 */
  readonly userFields: Set<string>;
  /** サーバー部が読んだ表。 */
  readonly readTables: Set<string>;
  /** 条件の中で読んだ真偽値のフィールド。モデルはこれを切り替える。 */
  readonly readBooleans: Set<string>;
  /** 一意な名前を作る。 */
  counter: { value: number };
}

export interface Scope {
  readonly vars: Map<string, Typed>;
  /** db.<table>.ref(<id>) を持つ名前。 */
  readonly refs: Map<string, { readonly table: string; readonly id: Typed }>;
  /** requireUser() が返す利用者の式。 */
  readonly actingUser: string;
}

function where(node: ts.Node): string {
  const file = node.getSourceFile();
  const { line, character } = file.getLineAndCharacterOfPosition(node.getStart());
  return `${file.fileName}:${line + 1}:${character + 1}`;
}

export function unsupported(node: ts.Node, what: string): never {
  throw new UnsupportedError(`${where(node)}: ${what}: ${node.getText().slice(0, 120)}`);
}

function unwrap(node: ts.Expression): ts.Expression {
  let current = node;
  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isNonNullExpression(current) || ts.isSatisfiesExpression(current)) {
    current = current.expression;
  }
  return current;
}

/** TLA+ の文字列。TLA+ は ASCII しか読まない。ほかの文字は ~XXXX (UTF-16 の 16 進) に置き換える。 */
export function tlaString(value: string): string {
  return JSON.stringify(value).replace(/[^\x20-\x7e]/g, (char) => `~${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

export function tableVar(table: string): string {
  return `t_${table}`;
}

/** db.<table> の <table>。違えば null。 */
function dbTable(node: ts.Expression): string | null {
  const expression = unwrap(node);
  if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression) && expression.expression.text === 'db') {
    return expression.name.text;
  }
  return null;
}

/** db.<table>.<method>(...) なら [table, method, call]。 */
export function dbCall(node: ts.Expression): { table: string; method: string; call: ts.CallExpression } | null {
  const expression = unwrap(node);
  if (!ts.isCallExpression(expression) || !ts.isPropertyAccessExpression(expression.expression)) return null;
  const table = dbTable(expression.expression.expression);
  return table === null ? null : { table, method: expression.expression.name.text, call: expression };
}

function fieldType(context: Context, table: string, field: string, node: ts.Node): Type {
  if (field === 'id') return VALUE;
  const fields = context.schema.tables.get(table);
  const kind = fields?.get(field);
  if (kind === undefined) unsupported(node, `${table} に ${field} というフィールドが無い`);
  return kind === 'boolean' ? BOOL : VALUE;
}

export function asBool(value: Typed): string {
  if (value.type.kind === 'bool') return value.code;
  // 値が無いことを偽とみなす。文字列の空や 0 は区別しない (権限チェックでは使わない前提)。
  return `((${value.code}) # Null)`;
}

function isUserId(value: ts.Expression, scope: Scope): boolean {
  const expression = unwrap(value);
  return ts.isPropertyAccessExpression(expression) && expression.name.text === 'id' && ts.isIdentifier(expression.expression) && scope.vars.get(expression.expression.text)?.type.kind === 'user';
}

/** a.b が表の行のフィールドなら "table.field"。 */
function rowField(value: ts.Expression, scope: Scope): string | null {
  const expression = unwrap(value);
  if (!ts.isPropertyAccessExpression(expression) || !ts.isIdentifier(expression.expression)) return null;
  const type = scope.vars.get(expression.expression.text)?.type;
  return type?.kind === 'row' ? `${type.table}.${expression.name.text}` : null;
}

export function translateExpression(node: ts.Expression, scope: Scope, context: Context): Typed {
  const expression = unwrap(node);
  if (ts.isIdentifier(expression)) {
    if (expression.text === 'undefined') return { code: 'Null', type: VALUE };
    const found = scope.vars.get(expression.text);
    if (found === undefined) unsupported(expression, '知らない名前');
    return found;
  }
  if (expression.kind === ts.SyntaxKind.NullKeyword) return { code: 'Null', type: VALUE };
  if (expression.kind === ts.SyntaxKind.TrueKeyword) return { code: 'TRUE', type: BOOL };
  if (expression.kind === ts.SyntaxKind.FalseKeyword) return { code: 'FALSE', type: BOOL };
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) return { code: tlaString(expression.text), type: VALUE };
  if (ts.isNumericLiteral(expression)) return { code: expression.text, type: VALUE };
  if (ts.isPrefixUnaryExpression(expression) && expression.operator === ts.SyntaxKind.ExclamationToken) {
    return { code: `~(${asBool(translateExpression(expression.operand, scope, context))})`, type: BOOL };
  }
  if (ts.isBinaryExpression(expression)) {
    const operator = expression.operatorToken.kind;
    if (operator === ts.SyntaxKind.AmpersandAmpersandToken || operator === ts.SyntaxKind.BarBarToken) {
      const left = asBool(translateExpression(expression.left, scope, context));
      const right = asBool(translateExpression(expression.right, scope, context));
      return { code: `(${left} ${operator === ts.SyntaxKind.AmpersandAmpersandToken ? '/\\' : '\\/'} ${right})`, type: BOOL };
    }
    const equal = operator === ts.SyntaxKind.EqualsEqualsEqualsToken || operator === ts.SyntaxKind.EqualsEqualsToken;
    const notEqual = operator === ts.SyntaxKind.ExclamationEqualsEqualsToken || operator === ts.SyntaxKind.ExclamationEqualsToken;
    if (equal || notEqual) {
      for (const [a, b] of [[expression.left, expression.right], [expression.right, expression.left]] as const) {
        if (isUserId(a, scope)) {
          const field = rowField(b, scope);
          if (field !== null) context.userFields.add(field);
        }
      }
      const left = translateExpression(expression.left, scope, context);
      const right = translateExpression(expression.right, scope, context);
      return { code: `((${left.code}) ${equal ? '=' : '#'} (${right.code}))`, type: BOOL };
    }
    unsupported(expression, '訳せない演算子');
  }
  if (ts.isPropertyAccessExpression(expression)) {
    const target = translateExpression(expression.expression, scope, context);
    const field = expression.name.text;
    let type: Type;
    if (target.type.kind === 'user') {
      if (field !== 'id') unsupported(expression, 'User は id だけを持つ');
      type = VALUE;
    } else if (target.type.kind === 'row') {
      type = fieldType(context, target.type.table, field, expression);
      if (type.kind === 'bool') context.readBooleans.add(`${target.type.table}.${field}`);
    } else if (target.type.kind === 'record') {
      const found = target.type.fields.get(field);
      if (found === undefined) unsupported(expression, `${field} を返さない`);
      type = found;
    } else {
      unsupported(expression, 'フィールドを読めない値');
    }
    if (expression.questionDotToken !== undefined) {
      // a?.b は a が無ければ無い。真偽値でも無いことがあるので値として扱う。
      return { code: `(IF (${target.code}) = Null THEN Null ELSE (${target.code}).${field})`, type: VALUE };
    }
    return { code: `(${target.code}).${field}`, type };
  }
  if (ts.isElementAccessExpression(expression)) {
    const target = translateExpression(expression.expression, scope, context);
    const index = unwrap(expression.argumentExpression);
    if (target.type.kind === 'rows' && ts.isNumericLiteral(index) && index.text === '0') {
      // findMany の答えの先頭。順番は持たない。一意な組で 1 件に絞れる前提で 1 つ選ぶ。
      return { code: `First(${target.code})`, type: { kind: 'row', table: target.type.table } };
    }
    unsupported(expression, '[0] 以外の添字');
  }
  if (ts.isObjectLiteralExpression(expression)) {
    const fields = new Map<string, Type>();
    const parts: string[] = [];
    for (const property of expression.properties) {
      if (ts.isPropertyAssignment(property) && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))) {
        const value = translateExpression(property.initializer, scope, context);
        fields.set(property.name.text, value.type);
        parts.push(`${property.name.text} |-> ${value.code}`);
      } else if (ts.isShorthandPropertyAssignment(property)) {
        const value = translateExpression(property.name, scope, context);
        fields.set(property.name.text, value.type);
        parts.push(`${property.name.text} |-> ${value.code}`);
      } else {
        unsupported(property, '訳せないオブジェクトの項目');
      }
    }
    if (parts.length === 0) return { code: 'Null', type: VALUE };
    return { code: `[${parts.join(', ')}]`, type: { kind: 'record', fields } };
  }
  if (ts.isAwaitExpression(expression)) {
    const call = dbCall(expression.expression);
    if (call !== null) return translateDbRead(call, scope, context);
  }
  unsupported(expression, '訳せない式');
}

function translateDbRead(read: { table: string; method: string; call: ts.CallExpression }, scope: Scope, context: Context): Typed {
  const { table, method, call } = read;
  if (!context.schema.tables.has(table)) unsupported(call, `db.ts に ${table} が無い`);
  context.readTables.add(table);
  const variable = tableVar(table);
  if (method === 'get') {
    const [id] = call.arguments;
    if (id === undefined) unsupported(call, 'get に id が無い');
    return { code: `Get(${variable}, ${translateExpression(id, scope, context).code})`, type: { kind: 'row', table } };
  }
  if (method === 'findMany') {
    const [options] = call.arguments;
    const conditions: string[] = [];
    if (options !== undefined) {
      const literal = unwrap(options);
      if (!ts.isObjectLiteralExpression(literal)) unsupported(options, 'findMany の引数はオブジェクトで書く');
      for (const property of literal.properties) {
        const name = property.name !== undefined && ts.isIdentifier(property.name) ? property.name.text : '';
        if (name === 'orderBy' || name === 'take' || name === 'limit') continue;
        if (name !== 'where' || !ts.isPropertyAssignment(property)) unsupported(property, 'findMany の where 以外');
        const whereLiteral = unwrap(property.initializer);
        if (!ts.isObjectLiteralExpression(whereLiteral)) unsupported(property.initializer, 'where はオブジェクトで書く');
        for (const condition of whereLiteral.properties) {
          let field: string;
          let value: ts.Expression;
          if (ts.isPropertyAssignment(condition) && ts.isIdentifier(condition.name)) {
            field = condition.name.text;
            value = condition.initializer;
          } else if (ts.isShorthandPropertyAssignment(condition)) {
            field = condition.name.text;
            value = condition.name;
          } else {
            unsupported(condition, '訳せない where の項目');
          }
          const type = fieldType(context, table, field, condition);
          if (type.kind === 'bool') context.readBooleans.add(`${table}.${field}`);
          if (isUserId(value, scope)) context.userFields.add(`${table}.${field}`);
          conditions.push(`${variable}[k].${field} = ${translateExpression(value, scope, context).code}`);
        }
      }
    }
    const filter = conditions.length === 0 ? 'TRUE' : conditions.join(' /\\ ');
    return { code: `{${variable}[j] : j \\in {k \\in DOMAIN ${variable} : ${filter}}}`, type: { kind: 'rows', table } };
  }
  unsupported(call, `db.${table}.${method} は訳さない`);
}

/** await <helper>(...) なら名前と引数。 */
function helperCall(node: ts.Expression, context: Context): { name: string; call: ts.CallExpression } | null {
  const expression = unwrap(node);
  if (!ts.isAwaitExpression(expression)) return null;
  const inner = unwrap(expression.expression);
  if (ts.isCallExpression(inner) && ts.isIdentifier(inner.expression) && context.helpers.has(inner.expression.text)) {
    return { name: inner.expression.text, call: inner };
  }
  return null;
}

function isCallTo(node: ts.Expression, name: string): boolean {
  let expression = unwrap(node);
  if (ts.isAwaitExpression(expression)) expression = unwrap(expression.expression);
  return ts.isCallExpression(expression) && ts.isIdentifier(expression.expression) && expression.expression.text === name;
}

/** if (cond) forbidden(); の形か。 */
function forbiddenBranch(statement: ts.IfStatement): boolean {
  if (statement.elseStatement !== undefined) return false;
  let body: ts.Statement = statement.thenStatement;
  if (ts.isBlock(body)) {
    if (body.statements.length !== 1) return false;
    body = body.statements[0] as ts.Statement;
  }
  if (ts.isExpressionStatement(body)) return isCallTo(body.expression, 'forbidden');
  if (ts.isReturnStatement(body) && body.expression !== undefined) return isCallTo(body.expression, 'forbidden');
  if (ts.isThrowStatement(body)) return isCallTo(body.expression, 'forbidden');
  return false;
}

function fresh(context: Context, prefix: string): string {
  context.counter.value += 1;
  return `${prefix}${context.counter.value}`;
}

/** 文の中で名前が使われるか (後の文で使わない宣言を読み飛ばすため)。 */
function mentions(statements: readonly ts.Statement[], name: string): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) return;
    if (ts.isIdentifier(node) && node.text === name) found = true;
    else ts.forEachChild(node, visit);
  };
  for (const statement of statements) visit(statement);
  return found;
}

export interface Translated {
  /** [ok |-> BOOLEAN, val |-> ...] を返す TLA+ の式。 */
  readonly code: string;
  readonly returns: Type;
}

/**
 * 文の列を訳す。forbidden() は Deny になる。最後まで行けば Allow(返す値) になる。
 * サーバー部では useReactiveState の前までを渡す。
 */
export function translateStatements(statements: readonly ts.Statement[], scope: Scope, context: Context): Translated {
  const [first, ...rest] = statements;
  if (first === undefined) return { code: 'Allow(Null)', returns: VALUE };
  if (ts.isReturnStatement(first)) {
    if (first.expression === undefined) return { code: 'Allow(Null)', returns: VALUE };
    const value = translateExpression(first.expression, scope, context);
    return { code: `Allow(${value.code})`, returns: value.type };
  }
  if (ts.isIfStatement(first)) {
    if (!forbiddenBranch(first)) unsupported(first, 'if は「条件なら forbidden()」の形だけを訳す');
    const condition = asBool(translateExpression(first.expression, scope, context));
    const next = translateStatements(rest, scope, context);
    return { code: `IF ${condition} THEN Deny ELSE ${next.code}`, returns: next.returns };
  }
  if (ts.isExpressionStatement(first)) {
    if (isCallTo(first.expression, 'forbidden')) return { code: 'Deny', returns: VALUE };
    const call = helperCall(first.expression, context);
    if (call === null) unsupported(first, '訳せない文 (権限ヘルパーの呼び出しではない)');
    const result = callHelper(call, scope, context);
    const name = fresh(context, 'r');
    const next = translateStatements(rest, scope, context);
    return { code: `LET ${name} == ${result.code} IN IF ~${name}.ok THEN Deny ELSE ${next.code}`, returns: next.returns };
  }
  if (ts.isVariableStatement(first)) {
    const declarations = first.declarationList.declarations;
    if (declarations.length !== 1) unsupported(first, '1 つの文で 1 つだけ宣言する');
    const declaration = declarations[0] as ts.VariableDeclaration;
    if (!ts.isIdentifier(declaration.name) || declaration.initializer === undefined) unsupported(first, '分割代入や初期値の無い宣言');
    const name = declaration.name.text;
    const initializer = declaration.initializer;
    if (isCallTo(initializer, 'requireUser')) {
      scope.vars.set(name, { code: `[id |-> ${scope.actingUser}]`, type: USER });
      return translateStatements(rest, scope, context);
    }
    const ref = dbCall(initializer);
    if (ref !== null && ref.method === 'ref') {
      const [id] = ref.call.arguments;
      if (id === undefined) unsupported(initializer, 'ref に id が無い');
      scope.refs.set(name, { table: ref.table, id: translateExpression(id, scope, context) });
      return translateStatements(rest, scope, context);
    }
    const call = helperCall(initializer, context);
    if (call !== null) {
      const result = callHelper(call, scope, context);
      const resultName = fresh(context, 'r');
      const local = `v_${name}_${context.counter.value}`;
      scope.vars.set(name, { code: local, type: result.returns });
      const next = translateStatements(rest, scope, context);
      return {
        code: `LET ${resultName} == ${result.code} IN IF ~${resultName}.ok THEN Deny ELSE LET ${local} == ${resultName}.val IN ${next.code}`,
        returns: next.returns,
      };
    }
    let value: Typed;
    try {
      value = translateExpression(initializer, scope, context);
    } catch (error) {
      // 後で使わない宣言 (表示のための読み取りなど) は権限に関わらないので読み飛ばす。
      if (error instanceof UnsupportedError && !mentions(rest, name)) return translateStatements(rest, scope, context);
      throw error;
    }
    const local = `v_${name}_${fresh(context, '')}`;
    scope.vars.set(name, { code: local, type: value.type });
    const next = translateStatements(rest, scope, context);
    return { code: `LET ${local} == ${value.code} IN ${next.code}`, returns: next.returns };
  }
  unsupported(first, '訳せない文');
}

function callHelper(call: { name: string; call: ts.CallExpression }, scope: Scope, context: Context): Typed & { returns: Type } {
  const helper = translateHelper(call.name, context);
  const args = call.call.arguments.map((argument) => translateExpression(argument, scope, context).code);
  return { code: `H_${call.name}(${args.join(', ')})`, type: VALUE, returns: helper.returns };
}

/** ヘルパーを 1 度だけ訳す。中で呼ぶヘルパーも先に訳す。 */
export function translateHelper(name: string, context: Context): TranslatedHelper {
  const done = context.translated.get(name);
  if (done !== undefined) return done;
  const helper = context.helpers.get(name);
  if (helper === undefined) throw new UnsupportedError(`権限ヘルパー ${name} が見つからない`);
  const scope: Scope = { vars: new Map(), refs: new Map(), actingUser: 'user' };
  const params = helper.params.map((param, index) => {
    // 最初の引数は User。ほかは id の文字列とみなす。
    if (index === 0) {
      scope.vars.set(param, { code: 'a_user', type: USER });
      return 'a_user';
    }
    scope.vars.set(param, { code: `a_${param}`, type: VALUE });
    return `a_${param}`;
  });
  const body = translateStatements(helper.body, scope, context);
  const translated: TranslatedHelper = {
    name,
    definition: `H_${name}(${params.join(', ')}) ==\n  ${body.code}`,
    returns: body.returns,
  };
  context.translated.set(name, translated);
  return translated;
}
