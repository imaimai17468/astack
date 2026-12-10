### Perf（描画と動的サイトの上限に対して計測する）

pstack の Perf issue のプレイブックに従い、次を追加します。

1. `R:reference/limits.md` の Renders と Dynamic sites（`VIEW_LIMITS`）を読みます。上限に近いものから測ります。
2. 測るもの: 最初の 1 バイトまでの時間、静的シェルが届くまでの時間、動的な部分が届くまでの時間、書き込みから他のタブに届くまでの時間（`two-users` の証拠に残る）、1 回の描画のコンポーネントの数、動的サイトの `items` と `steps` です。
3. 静的シェルに含められるものが動的になっていないかを `atemplate verify ppr` で見ます。動的なものを静的シェルに移すのが最も安い改善です。
4. 一覧は行ごとのコンポーネントにして、変わった行だけが再描画されるようにします（`atemplate/rules/reactive.md`）。
5. 数字は pstack の **benchmark-checklist** で確認してから使います。

**Reply:** 前の数字、後の数字、差、証拠の場所。
