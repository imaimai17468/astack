### Live sync debug（更新が届かない、戻る、ずれる）

**推測で修正しません。フレームとイベントの流れを記録して原因を突き止めます。** pstack の Bug fix のプレイブックに従い、次を追加します。

1. `R:concepts/live-updates.md` と `R:guides/troubleshooting.md` の「Another tab does not update」「An edit snaps back」を読みます。
2. `pnpm atemplate verify two-users` で再現します。届かないタブ、戻る値、時間を証拠に残します。1 人 1 タブで再現しなければ 2 人 2 タブで検証します。
3. 流れを分けて調べます。書き込みの Server Action の応答（`ok` と `committedRevision`）、イベントの流れ（`/api/reactive-state/events`）の `frame` と `revoked`、フレームの取得、ページの採用です。どこで停止したかを 1 つに絞ります。
4. よくある原因を先に消します。1 ページの root が多く HTTP/1.1 の接続の上限に当たっている（`atemplate/one-root-per-page`）。権限で root が空になっている。フレームの revision が古い。setter が描画中やイベント以外から呼ばれている（コンパイラが拒否するはず）。
5. 原因がフレームワークの側なら、形式検証のモデル（`formal/`）に同じ順番があるかを見ます。修正せずに手順付きで報告します。
6. 修正したら同じ `two-users` が通ることを示し、pstack の **Opening a PR** に進みます。

**Reply:** 再現の手順、停止した箇所、原因、修正内容、前と後の結果。
