# atemplate

Arkor の [reactive-state](https://github.com/arkorlab/reactive-state) と [Upwind](https://github.com/arkorlab/upwind) で作るアプリのためのスタックです。
エージェントが書いた変更を実際にアプリを動かした結果で確かめさせます。テストが通っただけでは終わりにしません。
確かめ方は次の 3 つです。

- 立てたアプリを 2 人 × 2 タブで操作する検証（更新の届き方と権限）
- 権限の判断への法則のテストとミューテーションテスト
- 同時に書き込む順番のバグを TLA+ で探すモデル検査

エージェントの作業の進め方は [pstack](https://github.com/backnotprop/pstack) のスキルに任せます。Arkor の公式のものではありません。設計は [docs/design.md](docs/design.md) にあります。

## 中身

| 置き場所 | 中身 |
| -- | -- |
| `packages/create-atemplate` | アプリ一式を書き出す CLI |
| `packages/cli` | `atemplate doctor` `verify` `upgrade` `rules` `quick` |
| `packages/verify` | 検証器（2 人 × 2 タブ、権限マトリクス、バンドル、上限、コンパイラの拒否、PPR の殻、`.arkor/`） |
| `packages/oxlint-plugin` | atemplate 独自の lint のルール |
| `template/` | アプリの雛形（FVSA、管理ファイル込み） |
| `formal/` | TLA+ のモデルと形式検証 |
| `skills/` | Claude Code・Cursor・Codex 向けのスキル（`/atemplate-mode` ほか） |
| `evals/` | 仕込んだバグの課題で効果を測る計測 |

## アプリを作る

npm にはまだ出していません。atemplate のリポジトリから動かします。

```sh
git clone https://github.com/imaimai17468/atemplate.git
node atemplate/packages/create-atemplate/index.mjs my-app
cd my-app
pnpm atemplate doctor     # 版、pstack、管理ファイルを確かめる
pnpm dev                  # reactive dev
pnpm check                # 型、lint、テスト、fallow、ミューテーション、oracles
pnpm atemplate verify     # 検証を全部回す
```

- 要るもの: Node 24.15 以上、pnpm 10、画面の検証用の Chromium（`node node_modules/playwright-core/cli.js install chromium`）
- 固定した版: Next.js 16.4.5、React 19.3.1、Upwind 0.4.0、`atemplate/stack.json` に書いた reactive-state と pstack のコミット
- `pnpm install` の前に取ってくるもの: reactive-state と pstack。置き場所は `atemplate/vendor/`。中身のハッシュの照合つき
- pstack のスキルの置き場所: `.claude/skills/` と `.agents/skills/`。git の対象外
- `pnpm atemplate upgrade` の対象: `atemplate/managed.json` に並べた管理ファイルだけ。3-way マージ。`src/` などは対象外

## スキルを入れる

atemplate のスキルはプラグインとして入れます。pstack はアプリに入っているので要りません。

| ハーネス | 入れ方 |
| -- | -- |
| Claude Code | `/plugin marketplace add imaimai17468/atemplate` → `/plugin install atemplate@atemplate` |
| Cursor | このリポジトリをプラグインとして入れる（`.cursor-plugin/plugin.json`） |
| Codex ほか | `npx skills add imaimai17468/atemplate` |

入口は `/atemplate-mode` です（Claude Code では `/atemplate:atemplate-mode`）。

## 開発

```sh
pnpm install
pnpm typecheck && pnpm test
pnpm check                         # スキルの形と Codex 用の openai.yaml
node formal/run.ts                 # 形式検証（Java と TLC を最初に入れる）
node evals/src/run.ts --calibrate  # 計測の採点の較正
```

リポジトリでの書き方と決まりは [AGENTS.md](AGENTS.md) にあります。出典は [THIRD_PARTY.md](THIRD_PARTY.md) にあります。

## ライセンス

MIT
