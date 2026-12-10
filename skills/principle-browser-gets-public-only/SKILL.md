---
name: principle-browser-gets-public-only
description: ブラウザに渡る値やコードを決めるとき、漏れていないと言う前に使う。ブラウザに届くもの（JS、静的な殻、フレーム）は誰でも読める公開情報とみなし、漏れていないと言うには検査の証拠を出す。
disable-model-invocation: true
---

# ブラウザに渡るものは公開情報

ブラウザが受け取った JS、静的な殻の HTML、フレームの中身は、開発者ツールで誰でも読めます。届いたものは全部公開されたと考えます。

- `'use client'` のファイルからサーバーのモジュールを読みません（`atemplate/client-imports-server`）。
- 権限ヘルパーはブラウザに要る値だけを返します。ユーザーやセッションの丸ごとを返しません。
- 静的な殻にユーザーごとの値を入れません。殻は CDN から誰にでも同じものが届きます。
- seed の非公開の値にカナリアの文字列を入れておき、検査で探します。

漏れていないと言うときは次の結果の行を貼ります。

- `atemplate verify bundle`: ブラウザに配る JS のサーバーのモジュールと秘密
- `atemplate verify ppr` と `atemplate verify arkor`: 静的な殻と配布物のカナリア
- `atemplate verify two-users` と `matrix`: 拒否された人の画面と応答

「たぶん漏れていない」は言いません。検査をしていなければ、していないと言います。
