---
name: atemplate-verify
description: reactive-state と Upwind のアプリを人が使う道筋で動かし、2 人 × 2 タブ、権限マトリクス、バンドル、上限、配布物、コンパイラの拒否を検証して証拠を残す。/atemplate-verify と呼ばれたとき、または完了と言う前に使う。
disable-model-invocation: true
---

# atemplate verify

pstack の create-verification-skill の形に合わせた検証です。アプリごとの期待はアプリの `.atemplate/verify.json` に書きます。各検証の手順は [features/README.md](features/README.md) にあります。

CLI はアプリの `pnpm atemplate` です。以下では `atemplate` と書きます。Chromium が無ければ入れ方を出して止まります。

## Launch

```sh
atemplate launch --app <アプリ> --port 3100 --fresh
```

- `reactive dev` を `--hostname 127.0.0.1 --port <port>` で立てます。authority は `<port>+1000` です。
- 使える状態は「ログに `authority http://` が出て GET / が 200」です。最初のコンパイルは数十秒かかります。
- `--fresh` は `.data/authority` を消して seed からやり直します。
- 状態は `<アプリ>/.atemplate/run/launch.json` にあります。同じアプリで 2 つは立てません。並べたいときはアプリを別の場所に写します。

全部をまとめて回すときは次の 1 行です。立てたインスタンスが無ければ立てて、最後に止めます。

```sh
atemplate verify
```

試しに使うアプリが無いときは create-atemplate で雛形を作ります。reactive-state の fixture でも試せます。

```sh
node <atemplate のリポジトリ>/packages/create-atemplate/index.mjs <空の場所>
atemplate fixture <空の場所>
```

## Doctor

```sh
atemplate doctor --app <アプリ>          # 版と構成
atemplate verify doctor --app <アプリ>   # 立てたインスタンスが生きているか
```

様子がおかしいときは最初にこの 2 つを動かします。

## Drive

```sh
atemplate verify <検証> --app <アプリ> [--only <シナリオ id>] [--url <base>] [--out <dir>]
```

| 検証 | 確かめること | 手順 |
| -- | -- | -- |
| `two-users` | 2 人 × 2 タブで許された人にだけ更新が届く | [two-users](features/two-users.md) |
| `matrix` | 権限の期待表を全員について画面と送り直しで試す | [matrix](features/matrix.md) |
| `bundle` | ブラウザに配る JS にサーバーのモジュールと秘密が無い | [bundle](features/bundle.md) |
| `limits` | 上限ちょうどは通り 1 つ超えは決められたエラーコードで断られる | [limits](features/limits.md) |
| `refusals` | コンパイラの拒否と古い生成物と回避策が無い | [refusals](features/refusals.md) |
| `ppr` | ルートごとの静的か動的かが期待どおりで、静的な殻にカナリアが無い | [ppr](features/ppr.md) |
| `arkor` | `.arkor/` の blob がそろい、配るものに秘密とソースマップが無い | [arkor](features/arkor.md) |

`--url` を渡すと launch していないインスタンス（プレビューや本番）を相手にします。

## Evidence

- 証拠は `--out` に残ります。既定は `<アプリ>/.atemplate/evidence/<時刻>/<検証>/<シナリオ>/` です。
- 各シナリオに `result.json` と前後のスクリーンショットと ARIA スナップショットが残ります。
- 人が使う道筋で動かします。サインインはボタンを押します。値は画面の入力欄に入れます。内部の setter やテスト用の口は使いません。
- 書いたものは最後に元の値へ戻します。戻せなかったときは `restored: false` を報告します。
- 検証が通ったと言うときは結果の行と証拠の場所を返事に貼ります。

## Cleanup

```sh
atemplate cleanup --app <アプリ>
```

launch が立てたプロセスのグループだけを止めます。名前では止めません。証拠は消しません。

## 検証を足すとき

- まず `.atemplate/verify.json` に期待を書きます。形は各 feature のファイルにあります。
- 足した期待は壊した版で落ちることを一度見せます。fixture なら権限の 1 行を消すと落ちます。
- 通らない検証を弱めません。落ちた理由は feature のファイルの Gotchas に書きます。
