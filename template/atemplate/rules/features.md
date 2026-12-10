---
name: features
description: src/features を触るときの判断。Core と Shell の境目と、残す useEffect。
paths:
  - "src/features/**"
---
# src/features を触るとき

## Core と Shell の境目

- 引数だけから答えが決まる判断は Core です。`src/domain/` に置くか、機能の中の純粋な関数にします。
- データベース、セッション、時計、ネットワークを読むものは Shell です。`.reactive.tsx` のサーバー部と `*.authz.ts` と `src/data/` に置きます。
- Shell は事実を読んで Core に渡し、Core の答えで断るか描くだけにします。Shell の中で判断を書き足すと、同じ判断が 2 か所に分かれます。
- 機能どうしは読み込みません（fallow が止めます）。2 つの機能で要るものは `src/domain/` か `src/shared/` に移すか、`src/app/` で組み合わせます。

## 残す useEffect

- useEffect を残すのは「外部のシステムを、描画した値に合わせる」と一文で言えるときだけです。外部のシステムは DOM の API、タイマー、購読、ブラウザの保存域などです。
- 描画中に計算できる値、props から決まる値、イベントの結果は useEffect に書きません（react-doctor が止めます）。
- 一文で言えないときは、その処理をイベントの handler に移すか、描画中の計算にします。
