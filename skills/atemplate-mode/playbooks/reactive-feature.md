### Reactive feature（権限マトリクスを先に書いてから作る）

**表が先、コードが後です。**

1. `pnpm atemplate doctor` を通し、`R:concepts/reactive-components.md` と `R:concepts/authorization.md` を読みます。
2. 権限マトリクスを先に書きます。`.atemplate/verify.json` の `matrix` に、コンポーネントごとに全員の `none` `read` `write` を書きます。同じ表を `src/domain/*.oracle.test.ts` の表にも書きます。
3. 2 人 × 2 タブの期待を `twoUsers` に書きます。書く人、届く人、届かない人です。
4. pstack の **architect** で形を決めます。`atemplate/rules/reactive.md` の「値をどこに持つか」と「state の粒度」で判断します。
5. 権限の判断を `src/domain/` の純粋関数で書き、`pnpm test` と `pnpm mutation` と `pnpm oracles` を通します。
6. `.reactive.tsx` と `*.authz.ts` とサーバー操作を書きます。pstack の Feature のプレイブックどおりにサブエージェントに任せてかまいません。kickoff には pstack と atemplate の worker.md を読ませます。
7. `pnpm check` と `pnpm atemplate verify` を通します。表と違うセルは表かコードのどちらが正しいかを決めてから修正します。表を黙って合わせません。
8. 設計が割れたら pstack の **interrogate** で、漏らす攻撃と権限を越える攻撃と順番を崩す攻撃を試させます。
9. pstack の **Opening a PR** に進みます。

**Reply:** 権限マトリクス、検証の結果の行と証拠の場所、決めたことと理由。
