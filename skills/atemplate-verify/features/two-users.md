# 2 人 × 2 タブ

1 人が書いた値が、許された人の全タブに再読み込みなしで届くことを確かめます。拒否された人には画面にも応答にも届かないことも確かめます。

## Sub-features

- `deliver`: 書いた人の別タブと、ほかの許された人の 2 タブに届く。
- `no-reload`: 届いたタブは再読み込みしていない。
- `each-writer`: writers の全員が順に書き、それぞれが届く。
- `denied-screen`: 拒否された人の 2 タブの画面に値が出ない。
- `denied-wire`: 拒否された人のコンテキストが受け取った応答の本文と、新しく取ったページの HTML に値が無い。
- `restore`: 最初の値に戻す。

## How to get to it (user POV)

- サインインのボタンを押してから、`path` のページを 2 つのタブで開く。
- 書く人は 1 つ目のタブで `write` の要素を操作する。

## Driving it with atemplate

Preconditions: `atemplate launch --fresh` 済み。`.atemplate/verify.json` の `users` と `twoUsers` がある。

```json
{
  "users": {
    "alice": { "path": "/", "button": "Alice としてサインイン" },
    "dave": { "storageState": ".atemplate/users/dave.json" }
  },
  "twoUsers": [
    {
      "id": "todo-title",
      "path": "/projects/p1?filter=all&todo=t1",
      "writers": ["alice", "bob"],
      "readers": [],
      "denied": ["carol"],
      "write": { "role": "textbox", "name": "タイトル", "action": "fill", "value": "{value}" },
      "timeoutMs": 15000
    }
  ]
}
```

- 自前のサインインのアプリは `storageState`（Playwright の保存したクッキー）を使います。パスは `.atemplate/` の親からの相対です。
- `{value}` は書くたびに一意の文字列に置き換わります。`action` は `fill` `click` `check` `uncheck` `select` です。
- writers と readers は合わせて 2 人以上にします。1 人では届いたことの証拠になりません。

- 動かす: `atemplate verify two-users --app <アプリ>` → 各タブの行が `ok` で終了コード 0。
- 1 つだけ: `--only todo-title`。
- 機械で読む: `--json`。

## Gotchas

- 最初のページ表示はコンパイルで遅いです。launch が待つので、launch を飛ばして `--url` だけで始めるとタイムアウトしやすくなります。
- 値が数値や真偽値で画面に出ない操作は、届いたかを文字で確かめられません。文字が変わる要素を選びます。
- 拒否された人が公開ページで同じ値を正当に見られることがあります。fixture では公開ボードが todo のタイトルを誰にでも見せます。`path` は権限で守られたページにします。
- fixture で壊した版を作るには `src/permissions.ts` の `if (!owner && membership === undefined) forbidden();` を消します。carol の行が FAIL になります。
