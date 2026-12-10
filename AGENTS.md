# atemplate で作業するエージェントへ

atemplate は Arkor の reactive-state と Upwind で開発するアプリケーション向けのスタックです。pstack を前提とします。設計は docs/design.md にあります。

## 記述ルール

- スキルと文書は日本語で書きます。コード、コマンド、識別子は原文のままにします。
- 書き言葉と一般的な技術用語を使います。和語に言い換えません。使わない語と代わりの語は `tools/check-terms.ts` にあり、CI が検査します。
- 一文は短くします。一文に「、」を入れません。
- 箇条書きは体言止めにします。
- 比喩やコピー調の文を書きません。
- 公式ドキュメントを言い換えて複製しません。インストール済みのバージョンの raw URL を参照させます。URL は `atemplate doctor` が出力します。
- pstack のスキルは再実装しません。名前で参照します。生成したアプリケーションには `atemplate/stack.json` に記載のコミットの pstack が含まれます。

## 構成

- `skills/<name>/SKILL.md`: スキル。frontmatter に `name` と `description` が必要
- `skills/<name>/agents/openai.yaml`: Codex 用の設定。`tools/codex-policy.ts` が生成するため手動で編集しない
- `packages/cli`: CLI `atemplate`（doctor・verify・upgrade）
- `packages/verify`: 検証器。`packages/cli` とともに Node.js 24.15 以上で TypeScript を直接実行する。Node.js は node_modules 配下の TypeScript を実行しないため、アプリケーションでは `atemplate/vendor/` に配置して `link:` で参照する
- `packages/oxlint-plugin`: atemplate 独自の oxlint ルール
- `packages/create-atemplate`: アプリケーションを生成する CLI。依存パッケージの無い JavaScript
- `template/`: アプリケーションのテンプレート。管理ファイルは `template/atemplate/managed.json` に記載
- `formal/`: TLA+ のモデルと形式検証
- `tools/`: このリポジトリの検査。テストは `node --test 'tools/*.test.ts'`
- `evals/`: 効果測定。プラグインには含めない

## 確認方法

```sh
node tools/check-skills.ts        # frontmatter、リンク、openai.yaml
node tools/check-terms.ts         # 文書とスキルの用語
pnpm install
pnpm typecheck && pnpm test
pnpm atemplate <command> --app <アプリケーション>   # リポジトリから CLI を実行
```

検査を追加するときは、不正な入力で失敗することをテストで示します。

## 出典

他者のコードを複製するときはライセンスに従います。ファイルの先頭と THIRD_PARTY.md に出典とライセンスを記載します。
