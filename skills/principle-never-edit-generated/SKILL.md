---
name: principle-never-edit-generated
description: .reactive/ や生成されたルート、atemplate が生成したルールや vendor を編集したくなったときに使う。生成物には触らず、生成元を修正して再生成する。
disable-model-invocation: true
---

# 生成物には触らない

生成物を手で編集すると、次に再生成したときに消えます。編集内容が生成元に残らないので、誰も理由を追えません。

生成物と生成元は次のとおりです。

| 生成物 | 生成元 | 再生成の方法 |
| -- | -- | -- |
| `.reactive/` と `src/app/api/reactive-state/[...path]/route.ts` | `.reactive.tsx` と読み込むモジュール | `pnpm dev` かビルド |
| `.claude/rules/atemplate-*.md` `.cursor/rules/atemplate-*.mdc` と AGENTS.md の atemplate の段 | `atemplate/rules/*.md` | `pnpm atemplate rules` |
| `atemplate/vendor/` | `atemplate/stack.json` | `pnpm install` |
| 管理ファイル（`atemplate/managed.json`） | atemplate のテンプレート | `pnpm atemplate upgrade` |

- 生成物がおかしいときは生成元を修正するか、生成する側の不具合として報告します。
- 生成物は手で編集せずにコミットします（reactive-state は `.reactive/` のコミットを求めます）。

検出する仕組み: `atemplate verify refusals` と `atemplate doctor` と `pnpm atemplate quick`。
