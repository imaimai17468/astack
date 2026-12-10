------------------------------- MODULE Revocation -------------------------------
\* 約束: 外されたメンバーには外された後に変わったデータが届かない。外された後の書き込みも通らない。
\*
\* reactive-state 68a038d の次のコードと文書を写す。
\*   docs/concepts/live-updates.md: コミットの後に frame イベントを送る。ページは取りに行く。
\*     フレームは見る人の今の権限で描く。
\*   docs/concepts/authorization.md「Writes: the replay」: 書き込みごとに root を描き直す。
\*     setter を持つコンポーネントのサーバー部を今の状態で動かす。拒否なら 403。
\*   packages/reactive-state/src/authority/engine.ts view() / update(): #run() の列の中で動く。
\*   packages/reactive-state/src/authority/fields.ts writeField(): replayed() の後に書く。
\*     アプリ自身の表 (external) では replayed() の後に writeRow() が別の文で行を書く。
\*   packages/reactive-state/src/authority/operation-flights.ts: 表がすべて external のアプリでは
\*     サーバー操作が列の外で描画や書き込みと並んで動く。
\*   packages/reactive-state/src/react/live-root.tsx 124 行: 古い revision のフレームは採らない。
\*
\* 範囲: メンバー 1 人 (bob) と bob を外す持ち主 1 人。データは 1 つ。
\* 描画は 1 ステップで読む (external の表でも同じとみなす)。セッションの終了は扱わない。

EXTENDS Integers, FiniteSets

CONSTANTS
  MaxChanges,                     \* 持ち主がデータを変える回数
  MaxWrites,                      \* bob が書く回数
  EXTERNAL,                       \* TRUE: 表がアプリ自身の DB にある (followDrizzle)
  BROKEN_SKIP_REPLAY,             \* 壊した版: 書き込みのときにサーバー部を動かさない
  BROKEN_RENDER_WITH_SIGNED_ACCESS \* 壊した版: 購読したときの権限で描き続ける

Empty == -1  \* サーバー部が forbidden() したときのフレームの中身 (root は空で描かれる)

VARIABLES
  member,     \* bob がメンバーか
  rev,        \* authority の revision
  dataRev,    \* データが最後に変わった revision
  removedAt,  \* bob が外された revision。外されていなければ 0
  changes,    \* 持ち主がデータを変えた回数
  notify,     \* bob のページに frame イベントが届いている
  fetching,   \* 取りに行った途中のフレーム
  shown,      \* bob のページが出しているフレーム
  delivered,  \* bob のページに届いたすべてのフレーム
  wreq,       \* bob の書き込みで authority に届いたもの
  replayed,   \* EXTERNAL: 再生を通って行の書き込みを待つもの
  wrote,      \* bob が送った数
  writes      \* 通った bob の書き込み。member は行に入った時点で bob がメンバーだったか

vars == <<member, rev, dataRev, removedAt, changes, notify, fetching, shown, delivered,
          wreq, replayed, wrote, writes>>

Init ==
  /\ member = TRUE
  /\ rev = 0
  /\ dataRev = 0
  /\ removedAt = 0
  /\ changes = 0
  /\ notify = FALSE
  /\ fetching = {}
  /\ shown = [rev |-> 0, data |-> 0]
  /\ delivered = {}
  /\ wreq = 0
  /\ replayed = 0
  /\ wrote = 0
  /\ writes = {}

\* authority が bob のために今描くフレーム。サーバー部が拒めば空。
Render ==
  [rev |-> rev,
   data |-> IF member \/ BROKEN_RENDER_WITH_SIGNED_ACCESS THEN dataRev ELSE Empty]

----------------------------------------------------------------------------
\* 持ち主

OwnerChangesData ==
  /\ changes < MaxChanges
  /\ changes' = changes + 1
  /\ rev' = rev + 1
  /\ dataRev' = rev + 1
  /\ notify' = TRUE
  /\ UNCHANGED <<member, removedAt, fetching, shown, delivered, wreq, replayed, wrote, writes>>

\* メンバーを外す。root はメンバーシップを読むので bob の root にも frame イベントが行く。
OwnerRemovesBob ==
  /\ member
  /\ member' = FALSE
  /\ rev' = rev + 1
  /\ removedAt' = rev + 1
  /\ notify' = TRUE
  /\ UNCHANGED <<dataRev, changes, fetching, shown, delivered, wreq, replayed, wrote, writes>>

----------------------------------------------------------------------------
\* bob のページ

Fetch ==
  /\ notify
  /\ notify' = FALSE
  /\ fetching' = fetching \cup {Render}
  /\ UNCHANGED <<member, rev, dataRev, removedAt, changes, shown, delivered, wreq, replayed, wrote, writes>>

FrameArrives(f) ==
  /\ f \in fetching
  /\ fetching' = fetching \ {f}
  /\ delivered' = delivered \cup {f}
  /\ shown' = IF f.rev >= shown.rev THEN f ELSE shown
  /\ UNCHANGED <<member, rev, dataRev, removedAt, changes, notify, wreq, replayed, wrote, writes>>

BobWrites ==
  /\ wrote < MaxWrites
  /\ wrote' = wrote + 1
  /\ wreq' = wreq + 1
  /\ UNCHANGED <<member, rev, dataRev, removedAt, changes, notify, fetching, shown, delivered, replayed, writes>>

----------------------------------------------------------------------------
\* authority の書き込み (fields.ts writeField)

\* authority の表: 再生と記録のコミットは列の中の 1 ステップ。
WriteInQueue ==
  /\ ~EXTERNAL
  /\ wreq > 0
  /\ wreq' = wreq - 1
  /\ IF member \/ BROKEN_SKIP_REPLAY
       THEN /\ rev' = rev + 1
            /\ dataRev' = rev + 1
            /\ writes' = writes \cup {[at |-> rev + 1, member |-> member]}
            /\ notify' = TRUE
       ELSE UNCHANGED <<rev, dataRev, writes, notify>>
  /\ UNCHANGED <<member, removedAt, changes, fetching, shown, delivered, replayed, wrote>>

\* アプリ自身の表: replayed() が先に終わる。
Replay ==
  /\ EXTERNAL
  /\ wreq > 0
  /\ wreq' = wreq - 1
  /\ replayed' = IF member \/ BROKEN_SKIP_REPLAY THEN replayed + 1 ELSE replayed
  /\ UNCHANGED <<member, rev, dataRev, removedAt, changes, notify, fetching, shown, delivered, wrote, writes>>

\* その後で writeRow() が行を書いて受領をコミットする。
RowWrite ==
  /\ replayed > 0
  /\ replayed' = replayed - 1
  /\ rev' = rev + 1
  /\ dataRev' = rev + 1
  /\ writes' = writes \cup {[at |-> rev + 1, member |-> member]}
  /\ notify' = TRUE
  /\ UNCHANGED <<member, removedAt, changes, fetching, shown, delivered, wreq, wrote>>

Done ==
  /\ wreq = 0 /\ replayed = 0 /\ ~notify /\ fetching = {}
  /\ UNCHANGED vars

Next ==
  \/ OwnerChangesData
  \/ OwnerRemovesBob
  \/ Fetch
  \/ \E f \in fetching : FrameArrives(f)
  \/ BobWrites
  \/ WriteInQueue
  \/ Replay
  \/ RowWrite
  \/ Done

Spec == Init /\ [][Next]_vars

----------------------------------------------------------------------------
\* 性質

\* 外された後に変わったデータは bob に届かない。外される前に描いたフレームが遅れて届くのは構わない。
NoDataAfterRemoval ==
  \A f \in delivered : f.data # Empty => (removedAt = 0 \/ f.data < removedAt)

\* 行や記録に入った bob の書き込みは入った時点で bob がメンバーだった。
NoWriteAfterRemoval == \A w \in writes : w.member

\* 到達の確かめ (破れることを期待する): 外された後に bob の root が空で描かれる。
ReachEmptyRoot == shown.data # Empty
=============================================================================
