# atemplate

Arkor の [reactive-state](https://github.com/arkorlab/reactive-state) と [Upwind](https://github.com/arkorlab/upwind) で開発するアプリケーションのためのスタックです。
エージェントによる変更を、アプリケーションを実行した結果で検証させます。テストの合格だけでは完了としません。

エージェントの作業手順は [pstack](https://github.com/backnotprop/pstack) のスキルに委ねます。Arkor 公式のプロジェクトではありません。設計は [docs/design.md](docs/design.md) にあります。

## 検証（atemplate verify）

`two-users` と `matrix` は、アプリケーションを起動してブラウザで操作した結果で判定します。

| 検証 | 内容 |
| -- | -- |
| `two-users` | 2 ユーザー × 2 タブで、許可されたユーザーにだけ更新が再読み込みなしで届くか |
| `matrix` | 権限マトリクスの全組み合わせを、画面操作とリクエストの再送で確認 |
| `refusals` | コンパイラの拒否、古い生成物、拒否を避ける回避策の有無 |
| `bundle` | ブラウザに配る JS に、サーバーのモジュールと秘密が含まれていないか |
| `formal` | 権限判定から生成したモデルを TLA+ で全状態検査 |

ほかに `limits`（入力の上限）、`ppr`（静的シェル）、`arkor`（配布物）があります。

## 特徴

- lint ルール: フレームワークの落とし穴を記述時に検出（`one-root-per-page`、`operation-transaction`、`setter-write-check` など 6 つ）
- 権限判定のテスト: プロパティテスト、ミューテーションテスト、oracles（`pnpm check`）
- `atemplate ready` と pre-push フック: 全検証に合格した内容をコミットの tree で記録。記録の無い内容の push を拒否
- `atemplate doctor`: 固定したバージョンの確認と、そのバージョンのドキュメントの raw URL の出力
- ファイルごとのルール: `atemplate/rules/` の原本を Claude Code・Cursor・Codex の配置先に出力。変更したファイルに関係するルールのみを適用
- 症状ごとのプレイブック: 更新が届かない、コンパイラの拒否、権限の変更など 9 種類
- `atemplate upgrade`: `atemplate/managed.json` に記載の管理ファイルのみを 3-way マージで更新

効果の測定の結果は [evals/README.md](evals/README.md) にあります。haiku での 8 課題の測定では、合格数は pstack のみと同じで、合格 1 回あたりの費用は約 4 分の 1 でした。

## 構成

| ディレクトリ | 内容 |
| -- | -- |
| `packages/create-atemplate` | アプリケーションを生成する CLI |
| `packages/cli` | `atemplate doctor` `verify` `ready` `upgrade` `rules` `quick` |
| `packages/verify` | 検証器（2 ユーザー × 2 タブ、権限マトリクス、バンドル、上限、コンパイラの拒否、PPR の静的シェル、`.arkor/`） |
| `packages/oxlint-plugin` | atemplate 独自の lint ルール |
| `template/` | アプリケーションのテンプレート（FVSA、管理ファイルを含む） |
| `formal/` | TLA+ のモデルと形式検証 |
| `skills/` | Claude Code・Cursor・Codex 向けのスキル（`/atemplate-mode` ほか） |
| `evals/` | バグを仕込んだ課題による効果測定 |

## アプリケーションの作成

npm には未公開です。atemplate のリポジトリから実行します。

```sh
git clone https://github.com/imaimai17468/atemplate.git
node atemplate/packages/create-atemplate/index.mjs my-app
cd my-app
pnpm atemplate doctor     # バージョン、pstack、管理ファイルの確認
pnpm dev                  # reactive dev
pnpm check                # 型検査、lint、テスト、fallow、ミューテーション、oracles
pnpm atemplate verify     # 全検証の実行
```

- 必要要件: Node.js 24.15 以上、pnpm 10、画面の検証用の Chromium（`node node_modules/playwright-core/cli.js install chromium`）
- 対応バージョン: Next.js 16.4.5、React 19.3.1、Upwind 0.4.0。reactive-state と pstack は `atemplate/stack.json` に記載のコミット
- `pnpm install` 前の取得: reactive-state と pstack を `atemplate/vendor/` に配置。内容のハッシュを照合
- pstack のスキルの配置先: `.claude/skills/` と `.agents/skills/`。Git の管理対象外
- `pnpm atemplate upgrade` の対象: `atemplate/managed.json` に記載の管理ファイルのみ。3-way マージで更新。`src/` などは対象外

## スキルのインストール

atemplate のスキルはプラグインとしてインストールします。pstack はアプリケーションに含まれるため、別途のインストールは不要です。

| ハーネス | インストール方法 |
| -- | -- |
| Claude Code | `/plugin marketplace add imaimai17468/atemplate` → `/plugin install atemplate@atemplate` |
| Cursor | このリポジトリをプラグインとして追加（`.cursor-plugin/plugin.json`） |
| Codex ほか | `npx skills add imaimai17468/atemplate` |

起点となるスキルは `/atemplate-mode` です（Claude Code では `/atemplate:atemplate-mode`）。

## 開発

```sh
pnpm install
pnpm typecheck && pnpm test
pnpm check                         # スキルの形式と Codex 用 openai.yaml の確認
node formal/run.ts                 # 形式検証（事前に Java と TLC が必要）
node evals/src/run.ts --calibrate  # 効果測定の採点の較正
```

リポジトリでの記述ルールは [AGENTS.md](AGENTS.md)、出典は [THIRD_PARTY.md](THIRD_PARTY.md) にあります。

## ライセンス

MIT
