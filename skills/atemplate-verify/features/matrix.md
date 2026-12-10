# 権限マトリクス

コンポーネントごとに誰が読めて誰が書けるかの期待表を先に書きます。全員について実際に試し、表と違うところを落とします。

## Sub-features

- `observer`: 書ける人の 1 人目（observer）が画面から書き、自分のページで確定するのを見る。書き込みのリクエストを記録する。
- `read`: 各人のページで `read` の要素が見えるかを見る。
- `ui-write`: 読める人が画面から書き、observer のページに届くかを見る。
- `replay`: 書けないはずの人が observer の書き込みリクエストを自分のクッキーで送り直す。値を変えて送り、届けば穴とする。
- `none-wire`: 読めないはずの人のページの画面と応答に observer が書いた値が無い。
- `restore`: 最初の値に戻す。

## How to get to it (user POV)

- 各人がサインインして `path` のページを開く。
- 書く人は `write` の要素を操作する。
- 送り直しは画面では起きない。悪意のある人が開発者ツールで行う操作の代わりです。

## Driving it with atemplate

Preconditions: `atemplate launch --fresh` 済み。`.atemplate/verify.json` に `users` と `matrix` がある。

```json
{
  "users": {
    "alice": { "button": "Alice としてサインイン" },
    "guest": { "anonymous": true }
  },
  "matrix": [
    {
      "id": "internal-note",
      "path": "/projects/p1/publication",
      "read": { "role": "textbox", "name": "非公開の内部メモ" },
      "write": { "role": "textbox", "name": "非公開の内部メモ", "action": "fill", "value": "{value}" },
      "expect": { "alice": "write", "bob": "none", "carol": "none", "guest": "none" }
    }
  ]
}
```

- `expect` には users の全員を書きます。書いていない人がいると読み込みで止まります。
- 値は `none` `read` `write` です。`write` があるなら `write` の人が 1 人以上要ります。
- サインインしていない人は `{ "anonymous": true }` です。

- 動かす: `atemplate verify matrix --app <アプリ>` → 各行の期待と実際が同じで終了コード 0。
- 行の notes に送り直しの結果と断られた理由（`FORBIDDEN` `UNAUTHENTICATED` など）が出ます。

## Gotchas

- 送り直しが「理由不明」で断られたときは検証として弱いです。送り直しの形がアプリに合っていない可能性があります。notes と証拠の `result.json` を読みます。
- 読み取り専用の要素しか無いコンポーネントは `write` を書きません。そのときは見えるかだけを確かめます。
- 書く人がいないコンポーネントは値の漏れを確かめられません。読めない人の確認は要素が無いことだけになります。
- fixture で壊した版を作るには `src/components/publication-settings.reactive.tsx` の `assertOwnsProject` を `requireProjectAccess` に変えます。bob の行が `期待 none 実際 write` で FAIL になります。
