---
name: principle-read-access-is-write-access
description: reactive-state の .reactive.tsx で権限を書くときに使う。サーバー部の権限チェックは読む権限であり書く権限でもある。書く人だけに許すものは書く権限で確かめ、最初の useReactiveState の前に置く。
disable-model-invocation: true
---

# 読む権限 ＝ 書く権限

`.reactive.tsx` のサーバー部（最初の `useReactiveState` の前）は、描画のたびに走り、書き込みのたびにもう一度走ります。書き込みを守るのはその setter を持つコンポーネントのサーバー部です。読む権限しか確かめないコンポーネントが setter を持つと、読める人が皆書けます。

- 権限チェックは最初の `useReactiveState` の前に置きます。後ろに置くとブラウザでしか走りません（コンパイラが拒否します）。
- setter を使うコンポーネントは書く権限を確かめます（`atemplate/setter-write-check`）。
- 読む人と書く人で画面を分けるときは、親で権限を 1 回読み、読み取り用と編集用のコンポーネントを選びます。
- 権限の判断そのものは `src/domain/` の純粋関数にし、同じ関数を画面とサーバー操作と検証の期待で使います。

証拠は `atemplate verify matrix` です。書けないはずの人が画面からも送り直しからも書けないことを見せます。

出典: `R:concepts/authorization.md` の Writes: the replay。
