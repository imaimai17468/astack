---
name: principle-never-edit-generated
description: .reactive/ や生成されたルート、astack の書き出したルールや vendor を直したくなったときに使う。生成物には触らず、元を直して作り直す。
disable-model-invocation: true
---

# 生成物には触らない

生成物を手で直すと、次に作り直したときに消えます。直したことが元に残らないので、誰も理由を追えません。

生成物と、その元は次のとおりです。

| 生成物 | 元 | 作り直し方 |
| -- | -- | -- |
| `.reactive/` と `src/app/api/reactive-state/[...path]/route.ts` | `.reactive.tsx` と読み込むモジュール | `pnpm dev` かビルド |
| `.claude/rules/astack-*.md` `.cursor/rules/astack-*.mdc` と AGENTS.md の astack の段 | `astack/rules/*.md` | `pnpm astack rules` |
| `astack/vendor/` | `astack/stack.json` | `pnpm install` |
| 管理ファイル（`astack/managed.json`） | astack の雛形 | `pnpm astack upgrade` |

- 生成物がおかしいときは元を直すか、生成する側の不具合として報告します。
- 生成物は手で直さずにコミットします（reactive-state は `.reactive/` のコミットを求めます）。

止めるもの: `astack verify refusals` と `astack doctor` と `pnpm astack quick`。
