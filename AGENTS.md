# astack で作業するエージェントへ

astack は Arkor の reactive-state と Upwind で作るアプリ向けのスキル集です。pstack の上で動きます。設計は docs/design.md にあります。

## 書き方

- スキルと文書は日本語で書きます。コード、コマンド、識別子は原文のままにします。
- 一文は短くします。一文に「、」を入れません。
- 比喩やコピー調の文を書きません。
- 公式ドキュメントを言い換えて写しません。入っている版の raw URL を読ませます。URL は `astack doctor` が出します。
- pstack のスキルは作り直しません。名前で参照します。

## 構成

- `skills/<name>/SKILL.md`: スキルです。frontmatter に `name` と `description` が要ります。
- `skills/<name>/agents/openai.yaml`: Codex 用です。`tools/codex-policy.ts` が書きます。手で直しません。
- `skills/astack-mode/scripts/`: 全スキルが使う CLI `astack` です。Node 24.15 以上で TS をそのまま動かします。
- `tools/`: このリポジトリの検査です。
- `evals/`: 効果の計測です。プラグインには入りません。

## 確かめ方

```sh
node tools/check-skills.ts        # frontmatter とリンクと openai.yaml
cd skills/astack-mode/scripts && npm test
```

検査を足すときは、壊した入力で落ちることをテストで見せます。

## 出典

他人のコードを写すときはライセンスを守ります。ファイルの先頭と THIRD_PARTY.md に出典とライセンスを書きます。
