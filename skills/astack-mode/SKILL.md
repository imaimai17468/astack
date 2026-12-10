---
name: astack-mode
description: reactive-state と Upwind で作るアプリの作業を pstack の poteto-mode の上で進める入口。/astack-mode と呼ばれたとき、または .reactive.tsx や Upwind を使うアプリで厳密な作業を頼まれたときに使う。
disable-model-invocation: true
---

# astack mode

このファイルのあるフォルダを `<astack>` と書きます。astack のほかのスキルは `<astack>/../<name>/SKILL.md` にあります。CLI はアプリの `pnpm exec astack` です。create-astack で作っていないアプリでは astack のリポジトリで `pnpm astack <command> --app <アプリ>` を動かします。

astack-mode は pstack の poteto-mode に足すものだけを書いています。プレイブックの選び方と作業の流れとサブエージェントの決まりは poteto-mode に従います。

## 始める前に

1. `pnpm exec astack doctor` を動かします。FAIL があれば直します。直せないものはオペレーターに伝えて止まります。
2. doctor が見つけた poteto-mode の SKILL.md を全部読みます。以降はその規則で進めます。
3. doctor が出した raw URL をドキュメントの根にします。記憶や別の版のページで書きません。

## 規則

poteto-mode の Non-negotiables に次を足します。

- **公式ページを先に読む。** 工程ごとに [references/official-docs.md](references/official-docs.md) のページを読みます。公式のプロンプトと規則を言い換えません。
- **サブエージェントにも届ける。** kickoff の 1 行目は poteto-mode の規則どおり pstack の worker.md を読ませます。2 行目は `Read <astack>/worker.md before anything else.` です。`<astack>` は絶対パスにします。
- **完了の前に検証を通す。** 下の表の検証を通すまで完了と言いません。通らなかった検証は弱めずに報告します。
- **原則を読む。** 判断に使った原則の SKILL.md を読み、返事で名前を挙げます。原則は [原則](#原則) にあります。

## 完了の前に通す検証

検証の動かし方は `../astack-verify/SKILL.md` にあります。

| 変えたもの | 通す検証 |
| -- | -- |
| どれでも | `astack doctor` |
| state、setter、表示するもの | `astack verify two-users` |
| 権限の補助関数、サーバー部、サーバー操作 | `astack verify matrix` |
| ブラウザで動くモジュール、環境変数、共有モジュール | `astack verify bundle` |
| テーブルの宣言、Drizzle のスキーマ | `astack verify limits` |
| `.reactive.tsx`、hooks、共有モジュール | `astack verify refusals --base <作業の前のコミット>` |

## 原則

原則は 1 つずつ別のスキルです。

## pstack の既存スキルの使い方

| スキル | reactive-state と Upwind での使い方 |
| -- | -- |
| architect | テーブルと state と権限マトリクスを先に決めます。 |
| arena | 複数の案を権限と検証の通り方で比べます。 |
| interrogate | 漏らす攻撃と権限を越える攻撃と順番を崩す攻撃を試させます。 |
| blast-radius | 権限の補助関数を変えたら使う全コンポーネントを検証し直します。 |
| swarm | コンポーネントごとの検証を並列で回します。 |
| eval / hillclimb | 効果を測りながら改善します。 |
