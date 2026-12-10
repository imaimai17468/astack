# atemplate の検証マップ

検証ごとに 1 つのファイルがあります。動かす前にここを読み、合うファイルを手順として使います。

## 前提

- アプリを `atemplate launch --fresh` で立てます。seed の状態から始めます。
- `atemplate verify doctor` が通ったインスタンスだけを相手にします。
- 期待は `<アプリ>/.atemplate/verify.json` に書きます。fixture の例は atemplate のリポジトリの `packages/verify/fixture/verify.json` にあります。

## 動かし方の決まり

- 要素はロールと名前で選びます。CSS セレクタや位置は使いません。
- 人ごとに別のブラウザコンテキストを使います。同じ人のタブはクッキーを共有します。
- 書いたものは最後に戻します。証拠は消しません。

## 証拠と飛ばしたときの報告

- 操作の前と後の画面を残します。最後の画面だけでは足りません。
- 届かないことの証拠は画面と、その人が受け取った応答の本文の両方で取ります。
- 届かなかった道筋は、試したコマンドと満たせなかった前提を書きます。別の道筋で通ったことを代わりに報告しません。

## 各ファイルの形

最初に見出しと 1 段落の説明があります。その後に次の 4 つの H2 がこの順で並びます。

1. `Sub-features`
2. `How to get to it (user POV)`
3. `Driving it with atemplate`
4. `Gotchas`

## 検証

- [2 人 × 2 タブ](two-users.md)
- [権限マトリクス](matrix.md)
- [バンドル検査](bundle.md)
- [上限の境界](limits.md)
- [コンパイラの拒否](refusals.md)
- [PPR の殻](ppr.md)
- [配布物](arkor.md)
