---
name: atemplate-lint
description: reactive-state と Upwind のアプリで、コンパイラが拒否しない規則違反を oxlint（Ultracite と react-doctor と Tailwind と atemplate 独自のルール）と fallow で修正方法付きのエラーにする。/atemplate-lint と呼ばれたとき、コミットの前、ルールを追加するときに使う。
disable-model-invocation: true
---

# atemplate lint

create-atemplate で作成したアプリでは次のコマンドです。

```sh
pnpm lint     # oxlint: Ultracite + react-doctor + Tailwind + atemplate
pnpm fallow   # 依存の向き（FVSA）と使われないコード
pnpm check    # 型、lint、テスト、fallow、ミューテーション、oracles をまとめて
```

atemplate 独自のルールは atemplate のリポジトリの `packages/oxlint-plugin` にあります。アプリには `atemplate/vendor/atemplate/oxlint-plugin` として配置され、`oxlint.config.ts` が読み込みます。

pstack の `/correct` の考え方で作っています。同じミスを文書で注意するのでなく、失敗する検査にします。エラー文には修正方法と公式ページを書きます。

## 守らせる力の強い順と、それを強制するもの

設計 5 章の段に合わせています。上の段で守れるものは下の段に書きません。

| 規則 | 強制するもの |
| -- | -- |
| 権限チェックを最初の `useReactiveState` の前に置く。サーバーの値をブラウザの部分で読まない | reactive-state のコンパイラ |
| 動的な API を Suspense の外で読まない | Next.js のビルド（Cache Components） |
| 手書きの useMemo / useCallback を使わない | React Compiler と react-doctor の `react-compiler-no-manual-memoization` |
| 描画中に計算できる値を useEffect で set しない。props をコピーした state を持たない | react-doctor の `no-derived-state-effect` `no-derived-useState` ほか |
| 機能どうしを読み込まない。domain から data を読まない | fallow の境界ルール（`.fallowrc.json`） |
| domain に React・Next.js・Node・reactive-state・時計・乱数を持ち込まない | `atemplate/core-no-io` |
| サーバー操作の権限チェックと書き込みを `db.transaction` の中に置く | `atemplate/operation-transaction` |
| フィールドの setter を使うコンポーネントはサーバー部で書く権限を確認する | `atemplate/setter-write-check` と `atemplate verify matrix` |
| `'use client'` のファイルからサーバーのモジュールを読まない | `atemplate/client-imports-server` と `atemplate verify bundle` |
| `'use cache'` の中でセッションやリクエストを読まない | `atemplate/no-session-in-use-cache` |
| ページとレイアウトの reactive の root は 1 つ | `atemplate/one-root-per-page` と `atemplate verify two-users` |
| 生成物（`.reactive/` と生成されたルート）を手で編集しない | `atemplate verify refusals` と `atemplate doctor` |
| 権限の判断を試さないテスト | mootant（生き残り 0）と oracles（穴 0） |

書く権限のチェックとみなす関数の名前は既定で `assertCan(Edit|Write|Manage|Update|Delete|Change)*` `assertOwns*` `assertAdmin*` `require(Edit|Write|Owner|Admin)*` です。`if (!access.canEdit) forbidden()` の形もみなします。名前の付け方が違うときは `oxlint.config.ts` に書きます。

```ts
'atemplate/setter-write-check': ['error', { writeGuards: '^(mustEdit\\w*)$' }],
'atemplate/client-imports-server': ['error', { serverModules: ['@/billing/server'] }],
```

## 例外

oxlint の無効化の注釈は理由と期限と承認者を同じ行に書きます。追加した差分は `atemplate verify refusals --base <ref>` がオペレーターに示します。

## ルールを追加するとき

1. オペレーターに同じことを 2 回修正されたら規則にします。
2. まずアーキテクチャか型で起きなくできないかを考えます。できなければ lint にします。
3. 実際のミスで失敗することをテストで示します。テストは atemplate のリポジトリの `packages/oxlint-plugin/test/rules.test.ts` にあり、oxlint 本体を実行して確認します。
4. この表に行を追加します。
