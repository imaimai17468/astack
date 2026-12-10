---
name: app
description: src/app を触るときの判断。静的な殻と動的な部分、Suspense の境界、'use cache'。
paths:
  - "src/app/**"
---
# src/app を触るとき

## 何を静的な殻にするか

- 誰が見ても同じものは静的な殻に入れます。見出し、ナビゲーション、説明文、レイアウトです。Upwind は殻を CDN から配るので速く出ます。
- セッションやリクエストで変わるものは Suspense の中に入れます。reactive の root はセッションを読むので、いつも Suspense の中です。
- 殻にユーザーごとの値を入れていないかは `pnpm atemplate verify`（PPR の殻とカナリア）が確かめます。

## Suspense の境界をどこに置くか

- ユーザーがひとまとまりで読む単位で 1 つにします。見出しと本文が別々に出てくると読みにくいからです。
- 読み込み中の表示（fallback）は、出てくるものと同じくらいの大きさにします。画面が跳ねないようにするためです。
- 1 ページの reactive の root は 1 つにまとめます（lint が止めます）。

## 'use cache' の範囲とタグ

- 人によらず同じ答えになる読み取りだけを `'use cache'` にします。セッションを読むものは入れません（lint が止めます）。
- キャッシュには消す単位でタグを付けます。書き込みの後に `revalidateTag` で消す単位です。細かすぎると消し忘れ、粗すぎると消しすぎます。
- reactive-state のフィールドは reactive-state が最新に保つので、`'use cache'` に入れません。
