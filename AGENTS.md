# atemplate で作業するエージェントへ

atemplate は Arkor の reactive-state と Upwind で作るアプリ向けのスキル集です。pstack の上で動きます。設計は docs/design.md にあります。

## 書き方

- スキルと文書は日本語で書きます。コード、コマンド、識別子は原文のままにします。
- 一文は短くします。一文に「、」を入れません。
- 比喩やコピー調の文を書きません。
- 公式ドキュメントを言い換えて写しません。入っている版の raw URL を読ませます。URL は `atemplate doctor` が出します。
- pstack のスキルは作り直しません。名前で参照します。作ったアプリには `atemplate/stack.json` で固定したコミットのものが入ります。

## 構成

- `skills/<name>/SKILL.md`: スキルです。frontmatter に `name` と `description` が要ります。
- `skills/<name>/agents/openai.yaml`: Codex 用です。`tools/codex-policy.ts` が書きます。手で直しません。
- `packages/cli`: CLI `atemplate`（doctor・verify・upgrade）です。`packages/verify`: 検証器です。どちらも Node 24.15 以上で TS をそのまま動かします。node_modules の下では Node が TS を動かさないので、アプリには `atemplate/vendor/` に置いて `link:` でつなぎます。
- `packages/oxlint-plugin`: atemplate 独自の oxlint のルールです。`packages/create-atemplate`: アプリを書き出す CLI です。依存の無い JS です。
- `template/`: アプリの雛形です。管理ファイルは `template/atemplate/managed.json` に並べます。
- `formal/`: TLA+ のモデルと形式検証です。
- `tools/`: このリポジトリの検査です。
- `evals/`: 効果の計測です。プラグインには入りません。

## 確かめ方

```sh
node tools/check-skills.ts        # frontmatter とリンクと openai.yaml
pnpm install
pnpm typecheck && pnpm test
pnpm atemplate <command> --app <アプリ>   # リポジトリから CLI を動かす
```

検査を足すときは、壊した入力で落ちることをテストで見せます。

## 出典

他人のコードを写すときはライセンスを守ります。ファイルの先頭と THIRD_PARTY.md に出典とライセンスを書きます。
