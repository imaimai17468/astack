### Compiler refusal（コンパイラの拒否）

**拒否を回避しません。コンポーネントを修正します。**

1. 拒否の文面を全部読みます。`pnpm atemplate verify refusals` が拒否ごとに `R:guides/troubleshooting.md` の見出しを出力します。その節と `R:reference/compiler-rules.md` を読みます。
2. 拒否の理由を 1 文で言います。多いのは、権限チェックが state の後ろにある、サーバーの値をブラウザの部分で読んでいる、setter を人の操作でないところから呼んでいる、相対 import です。
3. 公式の修正方法で修正します。キャスト、名前の付け替え、チェックを state の後ろへ移すこと、`.reactive.tsx` を外すこと、コンパイラが追わない書き方は回避策です。使いません。
4. 修正方法が見つからないときは、オペレーターに拒否の文面と試したことを示して作業を中断します。フレームワークの不具合なら手順付きで報告します。
5. `pnpm atemplate verify refusals --base <作業の前のコミット>` で、拒否が無く、回避策も差分に無いことを示します。続けて `pnpm check` と `pnpm atemplate verify` を通します。

**Reply:** 拒否の文面、理由の 1 文、修正内容、refusals の結果の行。
