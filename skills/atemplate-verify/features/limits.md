# 上限の境界

`R:reference/limits.md` の上限ちょうどは通り、1 つ超えは決められたエラーコードで断られることを確かめます。今は text の長さ（UTF-16 の単位）を試します。

## Sub-features

- `exact`: 上限ちょうどの値を画面から書いて通る。
- `over`: 上限より 1 つ長い値を送り直して `INVALID_VALUE` で断られる。
- `utf16-exact`: 絵文字（2 単位）を含めて上限ちょうどが通る。
- `utf16-over`: 絵文字を含めて 1 つ超えが断られる。
- `stored`: 読み込み直した値が最後に通った値と同じ。
- `restore`: 最初の値に戻す。

## How to get to it (user POV)

- 書ける人がサインインして入力欄に長い文字を入れる。
- 画面が入力を切り詰めても、悪意のある人はリクエストを直接送れます。超えた値は送り直しで試します。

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
- 送り直しは同じ人のクッキーで、値と `operationId` だけを変えます。`operationId` が同じだと `OPERATION_REUSED` で断られて上限を試せないからです。

- 動かす: `atemplate verify limits --app <アプリ>` → 4 つの行が `ok` で終了コード 0。

## Gotchas

- Drizzle のスキーマはデータベース側の制約もあります。`src/db.ts` に宣言の無い上限はこの検証では読めません。
- 整数の範囲、行の id、操作の引数の大きさなど、text の長さ以外の上限はまだ試しません。必要なら同じ送り直しの形で足します。
- 壊した版を作るには展開したパッケージの `src/server/schema.ts` の `value.length > definition.maxLength` を `+ 1` にして立て直します。「1 つ超え」が受け付けられて FAIL になります。フレームワークの不具合にあたるので、実物で起きたら手順付きで報告します。
