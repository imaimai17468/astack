# 出典

atemplate は次のプロジェクトを参照しています。コードを写したときはここに書きます。

| プロジェクト | ライセンス | 使い方 |
| -- | -- | -- |
| [pstack](https://github.com/backnotprop/pstack)（[cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) のミラー） | MIT, Copyright (c) 2026 Lauren Tan | 同梱しません。スキルを名前で参照し、形式（create-verification-skill の節立て、worker.md、principle-*、Codex 用の openai.yaml）に合わせています。 |
| [reactive-state](https://github.com/arkorlab/reactive-state) | MIT OR Apache-2.0 | 同梱しません。ドキュメントを raw URL で読ませます。検証と計測では fixture アプリを固定したコミットから取ってきて使います。作ったアプリでは `atemplate/bin/sync.mjs` が固定したコミットの `packages/reactive-state` を `atemplate/vendor/` に取ってきます（LICENSE と NOTICE も一緒に置きます）。 |
| [Upwind](https://github.com/arkorlab/upwind) | MIT OR Apache-2.0 | 同梱しません。ドキュメントを raw URL で読ませます。`template/` は `create-upwind` 0.4.0 の出力（`gitignore` `postcss.config.mjs` `src/app/globals.css` と `next.config.ts` の adapterPath の書き方）を土台にしています。 |
