---
name: always
description: 常に読む数行。ルールの起点と完了前に実行するもの。
---
- このアプリケーションは reactive-state と Upwind で開発しています。ルールの優先順位は reactive-state の公式ルール、atemplate、pstack の一般ルールの順です。
- 公式のルールとドキュメントは、この節にある公式の規則の URL と同じコミットのページから参照します。記憶に頼って書きません。バージョンを上げた後は `pnpm atemplate doctor` で確かめます。
- 完了を報告する前に `pnpm atemplate ready` を通します（`pnpm check`、ビルド、`atemplate verify`、`atemplate verify formal`）。結果の行と証跡の配置先を報告に記載します。push は ready の記録が無いと pre-push フックが停止します。
- 機械で検出できるルールはコンパイラと lint と検証が検出します。検出されたら回避せずに修正します。
- 管理ファイル（`atemplate/managed.json` に記載のもの）は編集しません。編集が必要なら理由をオペレーターに伝えます。
