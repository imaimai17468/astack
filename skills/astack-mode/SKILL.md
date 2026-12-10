---
name: astack-mode
description: reactive-state と Upwind で作るアプリの作業を pstack の poteto-mode の上で進める入口。/astack-mode と呼ばれたとき、または .reactive.tsx や Upwind を使うアプリで厳密な作業を頼まれたときに使う。
disable-model-invocation: true
---

# astack mode

このファイルのあるフォルダを `<astack>` と書きます。astack のほかのスキルは `<astack>/../<name>/SKILL.md` にあります。CLI はアプリの `pnpm astack` です。create-astack で作っていないアプリでは astack のリポジトリで `pnpm astack <command> --app <アプリ>` を動かします。

astack-mode は pstack の poteto-mode に足すものだけを書いています。プレイブックの選び方と作業の流れとサブエージェントの決まりは poteto-mode に従います。規則がぶつかったら reactive-state の公式の規則、astack、pstack の一般規則の順に従います。

## 始める前に

1. `pnpm astack doctor` を動かします。FAIL があれば直します。直せないものはオペレーターに伝えて止まります。
2. doctor が見つけた poteto-mode の SKILL.md を全部読みます。以降はその規則で進めます。
3. doctor が出した raw URL をドキュメントの根にします。以下の `R:` は reactive-state の根、`U:` は Upwind の根です。記憶や別の版のページで書きません。

## 規則

poteto-mode の Non-negotiables に次を足します。

- **公式ページを先に読む。** 工程ごとに [references/official-docs.md](references/official-docs.md) のページを読みます。公式のプロンプトと規則を言い換えません。
- **サブエージェントにも届ける。** kickoff の 1 行目は poteto-mode の規則どおり pstack の worker.md を読ませます。2 行目は `Read <astack>/worker.md before anything else.` です。`<astack>` は絶対パスにします。
- **触った場所のガイダンスを読む。** アプリの `astack/rules/` にあります。Claude Code と Cursor は自動で読みます。ほかのハーネスでは AGENTS.md の案内に従います。
- **完了の前に検証を通す。** 下の表の検証を通すまで完了と言いません。通らなかった検証は弱めずに報告します。完了前のフック（`pnpm astack quick`）が止めたら直してから終えます。
- **原則を読む。** 判断に使った原則の SKILL.md を読み、返事で名前を挙げます。

## 完了の前に通す検証

検証の動かし方は `../astack-verify/SKILL.md`、lint は `../astack-lint/SKILL.md`、形式検証は `../astack-formal/SKILL.md` にあります。

| 変えたもの | 通す検証 |
| -- | -- |
| どれでも | `pnpm astack doctor`、`pnpm check`、`pnpm astack verify` |
| state、setter、表示するもの | `astack verify two-users` |
| 権限の判断、サーバー部、サーバー操作 | `astack verify matrix`、`pnpm mutation`、`pnpm oracles`、形式検証 |
| ブラウザで動くモジュール、環境変数、共有モジュール | `astack verify bundle` |
| ページ、レイアウト、Suspense、`'use cache'` | `astack verify ppr` |
| ビルドと配るもの | `astack verify arkor` |
| テーブルの宣言、Drizzle のスキーマ | `astack verify limits` |
| `.reactive.tsx`、hooks、共有モジュール | `astack verify refusals --base <作業の前のコミット>` |

返事には各検証の結果の行と証拠の場所を貼ります。

## プレイブック

作業に合う astack のプレイブックがあればそれを使います。無ければ pstack のプレイブックを使います。どちらも最後は pstack の Opening a PR です。

| 名前 | 使うとき |
| -- | -- |
| [adopt-screen](playbooks/adopt-screen.md) | 既存アプリの画面を 1 つ移す |
| [reactive-feature](playbooks/reactive-feature.md) | 権限マトリクスを先に書いてから機能を作る |
| [authz-change](playbooks/authz-change.md) | 権限を変える前後で全マトリクスを比べる |
| [live-sync-debug](playbooks/live-sync-debug.md) | 更新が届かない、戻る、ずれる |
| [compiler-refusal](playbooks/compiler-refusal.md) | コンパイラが拒否した |
| [data-model](playbooks/data-model.md) | テーブルや Drizzle や D1 を変える |
| [ship](playbooks/ship.md) | build・preview・deploy の各段で同じ検証を通す |
| [upgrade](playbooks/upgrade.md) | 版を上げる |
| [perf](playbooks/perf.md) | 描画と動的サイトの上限に対して計測する |

## 原則

原則は 1 つずつ別のスキルです。当てはまるときに読みます。

| 原則 | 当てはまるとき |
| -- | -- |
| `../principle-read-access-is-write-access/SKILL.md` | `.reactive.tsx` で権限を書く |
| `../principle-browser-gets-public-only/SKILL.md` | ブラウザに渡る値やコードを決める。漏れていないと言う |
| `../principle-prove-with-two-users/SKILL.md` | 動いたと言う |
| `../principle-never-edit-generated/SKILL.md` | 生成物を直したくなる |
| `../principle-check-version-before-reading/SKILL.md` | ドキュメントを読む。記憶で書きそうになる |

## pstack の既存スキルの使い方

| スキル | reactive-state と Upwind での使い方 |
| -- | -- |
| architect | テーブルと state と権限マトリクスを先に決めます。 |
| arena | 複数の案を権限と検証の通り方で比べます。 |
| interrogate | 漏らす攻撃と権限を越える攻撃と順番を崩す攻撃を試させます。 |
| blast-radius | 権限の補助関数を変えたら使う全コンポーネントを検証し直します。 |
| swarm | コンポーネントごとの検証を並列で回します。 |
| eval / hillclimb | 効果を測りながら改善します。astack の計測は astack のリポジトリの `evals/` にあります。 |
