---
name: features
description: src/features を変更するときの判断。Core と Shell の境界と、残す useEffect。
paths:
  - "src/features/**"
---
# src/features を変更するとき

## Core と Shell の境界

- 引数だけで結果が決まる判定は Core です。`src/domain/` に置くか、機能内の純粋関数にします。
- データベース、セッション、時計、ネットワークを読む処理は Shell です。`.reactive.tsx` のサーバー部分と `*.authz.ts` と `src/data/` に置きます。
- Shell は事実を読んで Core に渡し、Core の結果に従って拒否または描画するだけにします。Shell の中に判定を追加すると、同じ判定が 2 か所に分散します。
- 機能間で import しません（fallow が検出します）。2 つの機能で必要なものは `src/domain/` か `src/shared/` に移すか、`src/app/` で組み合わせます。

## 残す useEffect

- useEffect を残すのは「外部システムを、描画した値に同期する」と一文で説明できる場合だけです。外部システムは DOM の API、タイマー、購読、ブラウザのストレージなどです。
- 描画中に計算できる値、props から決まる値、イベントの結果は useEffect に書きません（react-doctor が検出します）。
- 一文で説明できない場合は、その処理をイベントハンドラに移すか、描画中の計算にします。
