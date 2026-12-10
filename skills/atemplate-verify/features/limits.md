# 上限の境界

`R:reference/limits.md` の上限ちょうどは通り、1 つ超えは決められたエラーコードで拒否されることを確認します。現在は text の長さ（UTF-16 の単位）を検証します。

## Sub-features

- `exact`: 上限ちょうどの値を画面から書いて通る。
- `over`: 上限より 1 つ長い値を再送して `INVALID_VALUE` で拒否される。
- `utf16-exact`: 絵文字（2 単位）を含めて上限ちょうどが通る。
- `utf16-over`: 絵文字を含めて 1 つ超えが拒否される。
- `stored`: 再読み込みした値が最後に通った値と同じ。
- `restore`: 最初の値に戻す。

## How to get to it (user POV)

- 書ける人がサインインして入力欄に長い文字列を入力する。
- 画面が入力を切り詰めても、悪意のある人はリクエストを直接送れます。超えた値は再送で検証します。

## Driving it with atemplate

Preconditions: `atemplate launch --fresh` 済み。`src/db.ts` に `text({ maxLength })` の宣言がある。

```json
{
  "limits": [
    {
      "id": "todo-title",
      "path": "/projects/p1?filter=all&todo=t1",
      "user": "alice",
      "field": "todos.title",
      "write": { "role": "textbox", "name": "タイトル", "action": "fill" },
      "code": "INVALID_VALUE"
    }
  ]
}
```

- `field` は `<テーブル>.<フィールド>` です。上限は `src/db.ts` から読みます。`maxLength` が無い text は 2,000 です。
- 再送は同じ人のクッキーで、値と `operationId` だけを変えます。`operationId` が同じだと `OPERATION_REUSED` で拒否され、上限を検証できないためです。

- 実行: `atemplate verify limits --app <アプリ>` → 4 つの行が `ok` で終了コード 0。

## Gotchas

- Drizzle のスキーマはデータベース側の制約もあります。`src/db.ts` に宣言の無い上限はこの検証では読めません。
- 整数の範囲、行の id、操作の引数の大きさなど、text の長さ以外の上限はまだ検証しません。必要なら同じ再送の形式で追加します。
- 不具合を入れるには展開したパッケージの `src/server/schema.ts` の `value.length > definition.maxLength` を `+ 1` にして再起動します。「1 つ超え」が受け付けられて FAIL になります。フレームワークの不具合にあたるので、実物で起きたら手順付きで報告します。
