### Adopt a screen（既存アプリの画面を 1 つ移す）

**画面 1 つだけを移します。ほかの画面は触りません。**

1. `pnpm atemplate doctor` で既存アプリの構成を確かめます。`R:guides/adopt-in-existing-app.md` を読み、その Copy prompt の規則も守ります。
2. 移す画面の今の振る舞いを先に記録します。誰が何を読めて何を書けるかを `.atemplate/verify.json` の `matrix` に書き、今のアプリで `atemplate verify matrix --url <今のアプリ>` を通します。これが移した後と比べる基準です。
3. pstack の **architect** で形を決めます。テーブル、フィールド、権限の判断（`src/domain/` の純粋関数）、読み取り用と編集用のコンポーネントの分け方です。
4. 権限の判断を `src/domain/` に書き、oracles の表とテストを追加します。`pnpm mutation` の生き残りを 0 にします。
5. `.reactive.tsx` を書きます。ページの root は 1 つにします。コンパイラが拒否したら **Compiler refusal** に進みます。
6. `pnpm check` と `pnpm atemplate verify` を通します。2 の基準と同じ表が通ることを見ます。
7. pstack の **Opening a PR** に進みます。

**Reply:** 移した画面、2 の基準と移した後の結果、残した画面。
