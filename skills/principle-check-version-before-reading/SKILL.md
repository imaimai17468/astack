---
name: principle-check-version-before-reading
description: reactive-state や Upwind や Next.js のドキュメントを読む前、記憶でコードを書きそうになったときに使う。インストールされているバージョンを確認し、そのバージョンのドキュメントを読む。
disable-model-invocation: true
---

# バージョンを確認してから読む

reactive-state も Upwind も 1.0 前で、main はインストールされているバージョンより先に進んでいます。Next.js もエージェントが学習したバージョンより新しいことがあります。別のバージョンのページや記憶で書くと、存在しない API を使います。

- 作業の前に `pnpm atemplate doctor` を実行し、出力された raw URL をドキュメントのベース URL にします。
- reactive-state は atemplate が固定したコミットのページを読みます。
- Upwind 0.4.0 はタグにドキュメントが無いので main を読み、Next release の印が付いた節は使いません。
- Next.js は `node_modules/next/dist/docs/` を読みます（Next.js が AGENTS.md に書く規則）。
- バージョンを上げたら **Upgrade** のプレイブックで読み直します。
