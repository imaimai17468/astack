---
name: principle-check-version-before-reading
description: reactive-state や Upwind や Next.js のドキュメントを読む前、記憶でコードを書きそうになったときに使う。入っている版を確かめ、その版のドキュメントを読む。
disable-model-invocation: true
---

# 版を確かめてから読む

reactive-state も Upwind も 1.0 前で、main は入っている版より先に進んでいます。Next.js もエージェントが学んだ版より新しいことがあります。別の版のページや記憶で書くと、入っていない API を使います。

- 作業の前に `pnpm atemplate doctor` を動かし、出た raw URL をドキュメントの根にします。
- reactive-state は atemplate が固定したコミットのページを読みます。
- Upwind 0.4.0 はタグにドキュメントが無いので main を読み、Next release の印が付いた節は使いません。
- Next.js は `node_modules/next/dist/docs/` を読みます（Next.js が AGENTS.md に書く規則）。
- 版を上げたら **Upgrade** のプレイブックで読み直します。
