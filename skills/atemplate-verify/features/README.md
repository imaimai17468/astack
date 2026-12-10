# atemplate の検証マップ

検証ごとに 1 つのファイルがあります。実行する前にここを読み、合うファイルを手順として使います。

## 前提

- アプリを `atemplate launch --fresh` で起動します。seed の状態から始めます。
- `atemplate verify doctor` が通ったインスタンスだけを相手にします。
- 期待は `<アプリ>/.atemplate/verify.json` に書きます。fixture の例は atemplate のリポジトリの `packages/verify/fixture/verify.json` にあります。

## 実行時の決まり

- 要素はロールと名前で選びます。CSS セレクタや位置は使いません。
- 人ごとに別のブラウザコンテキストを使います。同じ人のタブはクッキーを共有します。
- 書いた値は最後に元に戻します。証拠は消しません。

## 証拠とスキップしたときの報告

- 操作の前と後の画面を残します。最後の画面だけでは足りません。
- 届かないことの証拠は画面と、その人が受け取った応答の本文の両方で取ります。
- 実行できなかった手順は、試したコマンドと満たせなかった前提を書きます。別の手順で通ったことを代わりに報告しません。

## 各ファイルの形式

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
- [PPR の静的シェル](ppr.md)
- [配布物](arkor.md)
