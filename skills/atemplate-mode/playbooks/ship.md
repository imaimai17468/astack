### Ship（build・preview・deploy の各段で同じ検証を通す）

**デプロイとロールバックは取り消しにくいので、オペレーターが行います。** エージェントは各段の検証を用意して回します。

1. `R:guides/deployment.md` と `U:deploy/preview.md` と `U:deploy/deployments.md` を読みます。デモのサインインを自分のセッションに替えたかを確かめます。
2. ローカル: `pnpm check` と `pnpm build` と `pnpm atemplate verify` を通します。`ppr` と `arkor` で、意図せず動的になったルートや配るものの秘密が無いことを見ます。
3. CI で作った `.arkor/` を配るなら、それに `atemplate verify arkor --dir <.arkor>` と `atemplate verify ppr --dir <.arkor>` をかけます。
4. プレビュー: オペレーターが `upwind preview` か配る先のプレビューを立てたら、`atemplate verify two-users --url <URL>` と `matrix` と `limits` を回し、ローカルと同じ結果か比べます。
5. 本番: オペレーターがデプロイしたら、同じ検証を `--url <本番>` で回します。書き込みを伴う検証は本番のデータに書くので、オペレーターに確かめてから回します。
6. ロールバック: オペレーターが前の版に戻したら、もう一度回して前の版の結果に戻ることを見ます。
7. 各段の結果の行と証拠の場所を PR かリリースの記録に貼ります。

**Reply:** 段ごとの結果、違った所、オペレーターに頼んだ操作。
