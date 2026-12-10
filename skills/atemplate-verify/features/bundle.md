# バンドル検査

ブラウザに配る JS にサーバーのモジュールや秘密が入っていないかを調べます。

## Sub-features

- `server-module`: ブラウザ向けのソースマップの sources にサーバーのモジュールがあれば落とす。
- `secret`: 決めた文字列が JS にあれば落とす。
- `pattern`: 秘密鍵や API キーの形の文字列があれば落とす。
- `env`: `.env` 系のファイルの値（`NEXT_PUBLIC_` 以外）が JS にあれば落とす。

## How to get to it (user POV)

- 人はブラウザが受け取った JS を開発者ツールで読めます。そこにある文字はすべて公開されたものです。

## Driving it with atemplate

Preconditions: アプリの依存が入っている。launch は要らない。

- 動かす: `atemplate verify bundle --app <アプリ>` → `ok bundle` と調べた数が出て終了コード 0。
- アプリを一時ディレクトリに写し、`productionBrowserSourceMaps: true` を足して本番ビルドします。reactive-state のアダプタ（`NEXT_ADAPTER_PATH`）を使います。アプリのファイルは変えません。
- ビルド済みのものを調べる: `atemplate verify bundle --app <アプリ> --dir <static のディレクトリ>`。Upwind の `.arkor/` などソースマップの無いものは秘密の文字列だけを調べます。

```json
{
  "bundle": {
    "serverModules": ["src/billing/**"],
    "secrets": ["PRIVATE_ONLY_P1_8ca2"],
    "patterns": ["xoxb-[0-9A-Za-z-]+"],
    "envFiles": [".env.staging"]
  }
}
```

- 既定のサーバーのモジュールは `src/db.ts` `src/auth.ts` `src/permissions.ts` `src/session.ts` `src/seed.ts` `src/**/*.operations.ts` `.reactive` の authority と reactive-state の server・authority・sql です。足したものは既定に加わります。
- 結果は `--out` の `bundle/result.json` に残ります。

## Gotchas

- サーバーのモジュールを丸ごとブラウザから読み込むと、多くはビルドが `node:async_hooks` などで止まります。この検査が拾うのはビルドが通ってしまう漏れです。共有モジュールに置いた定数や、Node の API を使わない補助関数がそれにあたります。
- 秘密の値を設定ファイルに書くと、その設定ファイル自体が秘密になります。seed のような使い捨ての値か、値の一部だけを書きます。
- fixture で壊した版を作るには `src/domain/todo-filter.ts` の関数に `PRIVATE_ONLY_P1_8ca2_do_not_publish` を出す行を足します。`secret` で FAIL になります。
