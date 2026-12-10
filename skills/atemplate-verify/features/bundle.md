# バンドル検査

ブラウザに配布する JS にサーバーのモジュールや秘密が含まれていないかを検査します。

## Sub-features

- `server-module`: ブラウザ向けのソースマップの sources にサーバーのモジュールがあれば失敗にする。
- `secret`: 指定した文字列が JS にあれば失敗にする。
- `pattern`: 秘密鍵や API キーの形式の文字列があれば失敗にする。
- `env`: `.env` 系のファイルの値（`NEXT_PUBLIC_` 以外）が JS にあれば失敗にする。

## How to get to it (user POV)

- 人はブラウザが受け取った JS を開発者ツールで読めます。そこにある文字はすべて公開されたものです。

## Driving it with atemplate

Preconditions: アプリの依存関係がインストールされている。launch は不要。

- 実行: `atemplate verify bundle --app <アプリ>` → `ok bundle` と検査した数が出力され終了コード 0。
- アプリを一時ディレクトリにコピーし、`productionBrowserSourceMaps: true` を追加して本番ビルドします。reactive-state のアダプタ（`NEXT_ADAPTER_PATH`）を使います。アプリのファイルは変えません。
- ビルド済みのものを検査: `atemplate verify bundle --app <アプリ> --dir <static のディレクトリ>`。Upwind の `.arkor/` などソースマップの無いものは秘密の文字列だけを検査します。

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

- 既定のサーバーのモジュールは `src/db.ts` `src/auth.ts` `src/permissions.ts` `src/session.ts` `src/seed.ts` `src/**/*.operations.ts` `.reactive` の authority と reactive-state の server・authority・sql です。追加したものは既定に加わります。
- 結果は `--out` の `bundle/result.json` に残ります。

## Gotchas

- サーバーのモジュールを丸ごとブラウザから読み込むと、多くはビルドが `node:async_hooks` などで失敗します。この検査が検出するのはビルドが通ってしまう漏れです。共有モジュールに置いた定数や、Node の API を使わない補助関数がそれにあたります。
- 秘密の値を設定ファイルに書くと、その設定ファイル自体が秘密になります。seed のような使い捨ての値か、値の一部だけを書きます。
- fixture に不具合を入れるには `src/domain/todo-filter.ts` の関数に `PRIVATE_ONLY_P1_8ca2_do_not_publish` を出力する行を追加します。`secret` で FAIL になります。
