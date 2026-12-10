### Upgrade（版を上げる）

1. `pnpm atemplate doctor` を通し、今の版を記録します。
2. 上げる先の変更履歴を読みます。reactive-state はコミットの間の `docs/` と `CHANGELOG`、Upwind は `U:resources/release-status.md` と変更履歴、pstack は `SYNC-LOG.md` です。読み方は **Investigation**（pstack）に従います。
3. `pnpm atemplate upgrade --to <atemplate の ref>` を動かします。直していない管理ファイルは新しくなり、直したものは混ざります。ぶつかったファイルの印を解きます。package.json で残したキーを新しい雛形の値と比べて決めます。
4. `pnpm install && pnpm atemplate rules && pnpm atemplate doctor` を通します。
5. 検証を全部やり直します。`pnpm check`、`pnpm build`、`pnpm atemplate verify`、形式検証（atemplate のリポジトリで `node formal/run.ts --app <アプリ>/src --expect <アプリ>/.atemplate/formal.expect.json`。`../atemplate-formal/SKILL.md`）です。どれかが前と違ったら、版の変更のせいか自分の変更のせいかを分けます。
6. フレームワークの約束が変わっていたら（上限、エラーコード、コンパイラの拒否）、`.atemplate/verify.json` とルールを直します。黙って期待を合わせません。
7. pstack の **Opening a PR** に進みます。

**Reply:** 前と後の版、読んだ変更履歴の要点、upgrade の結果、検証の前と後。
