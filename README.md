# atemplate

Arkor の [reactive-state](https://github.com/arkorlab/reactive-state) と [Upwind](https://github.com/arkorlab/upwind) で作るアプリのためのスタックです。
[pstack](https://github.com/backnotprop/pstack) を土台にしています。

オーナーが個人で作っています。Arkor の作者とは関係がありません。

「動いた」と言える証拠を、検証器と形式検証で機械的に出すことを目的にしています。設計は [docs/design.md](docs/design.md) にあります。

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
| `evals/` | 仕込んだバグの課題で 3 者を比べる計測 |

## アプリを作る

npm にはまだ出していません。atemplate のリポジトリから動かします。Node 24.15 以上と pnpm 10 が要ります。

```sh
git clone https://github.com/imaimai17468/atemplate.git
node atemplate/packages/create-atemplate/index.mjs my-app
cd my-app
pnpm atemplate doctor     # 版、pstack、管理ファイルを確かめる
pnpm dev                  # reactive dev
pnpm check                # 型、lint、テスト、fallow、ミューテーション、oracles
pnpm atemplate verify     # 検証を全部回す
```

- Next.js 16.4.5、React 19.3.1、Upwind 0.4.0、reactive-state（固定したコミット）を確かめた版で固定しています。
- reactive-state は npm に無いので、`atemplate/stack.json` に書いたコミットを `pnpm install` の前に `atemplate/vendor/` へ取ってきます。中身のハッシュも確かめます。
- pstack も同じ形で入ります。スキルは `.claude/skills/` と `.agents/skills/` に置き、アプリの git には入れません。
- 書き出したもの（`src/` など）はアプリのものです。管理ファイル（`atemplate/managed.json`）だけを `pnpm atemplate upgrade` が 3-way マージで追従させます。
- Chromium が無いと画面の検証は止まります。`node node_modules/playwright-core/cli.js install chromium` で入れます。

## スキルを入れる

作ったアプリには pstack が入っています。別に入れる必要はありません。atemplate のスキルはプラグインとして入れます。アプリの外でも pstack を使うときは、次の pstack の列で入れます。

| ハーネス | pstack | atemplate |
| -- | -- | -- |
| Claude Code | `/plugin marketplace add cursor/plugins` → `/plugin install pstack@cursor-plugins` | `/plugin marketplace add imaimai17468/atemplate` → `/plugin install atemplate@atemplate` |
| Cursor | `/add-plugin pstack` | このリポジトリをプラグインとして入れる（`.cursor-plugin/plugin.json`） |
| Codex ほか | `npx skills add backnotprop/pstack` | `npx skills add imaimai17468/atemplate` |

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
