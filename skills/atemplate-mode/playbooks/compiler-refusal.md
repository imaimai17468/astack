### Compiler refusal（コンパイラの拒否）

**拒否を回避しません。コンポーネントを直します。**

1. 拒否の文面を全部読みます。`pnpm atemplate verify refusals` が拒否ごとに `R:guides/troubleshooting.md` の見出しを出します。その節と `R:reference/compiler-rules.md` を読みます。
2. 拒否の理由を 1 文で言います。多いのは、権限チェックが state の後ろにある、サーバーの値をブラウザの部分で読んでいる、setter を人の操作でないところから呼んでいる、相対 import です。
3. 公式の直し方で直します。キャスト、名前の付け替え、チェックを state の後ろへ移すこと、`.reactive.tsx` を外すこと、コンパイラが追わない書き方は回避策です。使いません。
4. 直し方が見つからないときは、オペレーターに拒否の文面と試したことを見せて止まります。フレームワークの不具合なら手順付きで報告します。
5. `pnpm atemplate verify refusals --base <作業の前のコミット>` で、拒否が無く、回避策も差分に無いことを見せます。続けて `pnpm check` と `pnpm atemplate verify` を通します。

**Reply:** 拒否の文面、理由の 1 文、直したこと、refusals の結果の行。
