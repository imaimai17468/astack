---
name: atemplate-doctor
description: reactive-state と Upwind のアプリの版と構成を確かめ、入っている版に合う公式ドキュメントの raw URL を出す。/atemplate-doctor と呼ばれたとき、作業を始める前、版を上げた後に使う。
disable-model-invocation: true
---

# atemplate doctor

```sh
pnpm atemplate doctor
pnpm atemplate doctor --json
```

CLI は create-atemplate で作ったアプリに入っています。ほかのアプリでは atemplate のリポジトリで `pnpm atemplate doctor --app <アプリ>` を動かします。

## 確かめること

| 項目 | 止める条件 |
| -- | -- |
| Node.js | 24.15 より古い |
| Next.js | 16 でない。16.4.5 以外は警告 |
| React | 19.3 でない |
| reactive-state | 入っているコミットがわからなければ警告し main を読む |
| Upwind | パッケージの版がそろっていない。0.4.0 のアダプタで Next.js 16.5 以上 |
| 構成 | App Router でない。pages がある。pageExtensions を変えている。cacheComponents が false。webpack で動かす |
| pstack | `.claude/skills` か `.agents/skills` の pstack が `atemplate/stack.json` のコミットでない。アプリの外に版の違う pstack があれば警告。`stack.json` に pstack が無い古いアプリでは、見つからなければ止め、0.15.51 以外は警告 |
| 管理ファイル | 無ければ止める。直されていれば警告（`atemplate/manifest.json` のハッシュと比べる） |
| vendor | `atemplate/vendor/reactive-state` が `atemplate/stack.json` のコミットでなければ止める |
| ルール | `atemplate/rules` の書き出しが古ければ警告 |

対応する版の表は atemplate のリポジトリの `packages/verify/src/support.ts` にあります。版を上げるときはここを直してテストを足します。

## 結果の使い方

- FAIL が 1 つでもあれば終了コード 1 です。直すまで先へ進みません。
- 「読むドキュメント」の URL をドキュメントの根にします。
- reactive-state は npm に出るまで版のタグがありません。アプリの `.atemplate/config.json` に `{"reactiveStateRef": "<コミット>"}` を書くとそのコミットのページを読みます。
- Upwind 0.4.0 のタグにはドキュメントがありません。main を読み、Next release の印が付いた節は使いません。
