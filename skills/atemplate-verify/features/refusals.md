# コンパイラの拒否

コンパイラの拒否を回避せずに直したかを確かめます。拒否と手で直された生成物が無いこと、基準からの差分に回避策が無いことを見ます。

## Sub-features

- `refusal`: コンパイラを `--check` で動かし、拒否があれば落とす。拒否ごとに公式の troubleshooting の見出しを示す。
- `stale`: `.reactive/` と生成されたルートがソースから作り直したものと違えば落とす。手で直したときもここで落ちる。
- `cast`: 追加した行の `as any` `as unknown as` を落とす。
- `ts-ignore`: `@ts-ignore` `@ts-expect-error` `@ts-nocheck` を落とす。
- `lint-disable`: lint を止める注釈を落とす。
- `hidden-name`: `globalThis[...]`、`Reflect.get` の別名、文字列をつないだ名前、`eval`、`new Function` を落とす。コンパイラが追わない書き方（reactive-state の AGENTS.md の Known limits）です。
- `unreactive`: `.reactive.tsx` を別の拡張子に付け替えたものを落とす。

## How to get to it (user POV)

- 開発者がコンポーネントを書き、`reactive dev` やビルドがコンパイラの拒否を出す。
- 直した変更をレビューに出す前に動かす。

## Driving it with atemplate

Preconditions: アプリの依存が入っている。回避策を調べるには git の基準がある。

- 動かす: `atemplate verify refusals --app <アプリ> --base <基準のコミット>` → `ok refusals` で終了コード 0。
- `--base` を渡さなければ拒否と生成物だけを調べます。
- コンパイラの選択肢（`session` `database` `prefetch` `share: false` など）は `next.config.*` から読みます。

## Gotchas

- 拒否があるとコンパイラは生成物を比べずに止まることがあります。拒否を直してからもう一度動かします。
- `reactive dev` が動いていると、ソースを変えたときに生成物を書き直します。手で直した生成物はソースを変えるまで残ります。
- 回避策の検出は追加した行の文字で見ます。読み違えたときは差し戻さずに、その行と理由をオペレーターに見せます。
- 拒否の直し方は `R:reference/compiler-rules.md` と `R:guides/troubleshooting.md` に従います。atemplate は直し方を写していません。
