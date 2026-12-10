---
name: always
description: いつも読む数行。規則の入口と完了の前に回すもの。
---
- このアプリは reactive-state と Upwind で作っています。規則は reactive-state の公式の規則が最優先です。次に atemplate、次に pstack の一般規則です。
- 公式の規則とドキュメントは `pnpm atemplate doctor` が出す URL から読みます。記憶で書きません。
- 完了と言う前に `pnpm check` と `pnpm atemplate verify` を通します。結果の行と証拠の場所を返事に貼ります。
- 機械で止められる規則はコンパイラと lint と検証が止めます。止まったら回避せずに直します。
- 管理ファイル（`atemplate/managed.json` に並んだもの）は直しません。直すなら理由をオペレーターに伝えます。
