### Authz change（権限を変える）

**変える前と後で全マトリクスを比べます。**

1. 変える前のアプリで `pnpm atemplate verify matrix --json > before.json` を出力します。
2. 変えたい規則を文で書き、`.atemplate/verify.json` の `matrix` と `src/domain/*.oracle.test.ts` の表を先に修正します。表の変わったセルが、この変更でわざと変える所です。
3. pstack の **blast-radius** で、変える権限の関数を使う全コンポーネントとサーバー操作を洗い出します。
4. `src/domain/` の関数を修正し、`pnpm test` と `pnpm mutation` と `pnpm oracles` を通します。
5. `pnpm atemplate verify matrix --json > after.json` を出力し、`before.json` と比べます。変わったセルが 2 の表の変更と同じであることを確認します。ほかのセルが変わっていたら作業を中断します。
6. 外された人に以降届かないことを `two-users` の `denied` と形式検証（atemplate のリポジトリで `node formal/run.ts --app <アプリ>/src --expect <アプリ>/.atemplate/formal.expect.json`。`../atemplate-formal/SKILL.md`）で確認します。
7. pstack の **Opening a PR** に進み、変わったセルの表を PR に貼ります。

**Reply:** 変えた規則、変わったセルの表（前と後）、blast-radius で見た範囲。
