# コンパイラの拒否

コンパイラの拒否を回避せずに修正したかを確認します。拒否と手で編集された生成物が無いこと、基準からの差分に回避策が無いことを見ます。

## Sub-features

- `refusal`: コンパイラを `--check` で実行し、拒否があれば失敗にする。拒否ごとに公式の troubleshooting の見出しを示す。
- `stale`: `.reactive/` と生成されたルートがソースから再生成したものと異なれば失敗にする。手で編集したときもここで失敗する。
- `cast`: 追加した行の `as any` `as unknown as` を失敗にする。
- `ts-ignore`: `@ts-ignore` `@ts-expect-error` `@ts-nocheck` を失敗にする。
- `lint-disable`: lint を無効化する注釈を失敗にする。
- `hidden-name`: `globalThis[...]`、`Reflect.get` の別名、文字列をつないだ名前、`eval`、`new Function` を失敗にする。コンパイラが追わない書き方（reactive-state の AGENTS.md の Known limits）です。
- `unreactive`: `.reactive.tsx` を別の拡張子に付け替えたものを失敗にする。

## How to get to it (user POV)

- 開発者がコンポーネントを書き、`reactive dev` やビルドがコンパイラの拒否を出す。
- 修正した変更をレビューに出す前に実行する。

## Driving it with atemplate

Preconditions: アプリの依存関係がインストールされている。回避策を検査するには git の基準がある。

- 実行: `atemplate verify refusals --app <アプリ> --base <基準のコミット>` → `ok refusals` で終了コード 0。
- `--base` を渡さなければ拒否と生成物だけを検査します。
- コンパイラの選択肢（`session` `database` `prefetch` `share: false` など）は `next.config.*` から読みます。

## Gotchas

- 拒否があるとコンパイラは生成物を比べずに停止することがあります。拒否を修正してからもう一度実行します。
- `reactive dev` が実行中だと、ソースを変えたときに生成物を再生成します。手で編集した生成物はソースを変えるまで残ります。
- 回避策の検出は追加した行の文字で見ます。読み違えたときは差し戻さずに、その行と理由をオペレーターに示します。
- 拒否の修正方法は `R:reference/compiler-rules.md` と `R:guides/troubleshooting.md` に従います。atemplate は修正方法を転載していません。
