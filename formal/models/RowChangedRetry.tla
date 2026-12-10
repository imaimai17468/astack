---------------------------- MODULE RowChangedRetry ----------------------------
\* 約束: アプリ自身の DB の行に書く apply（setter に関数を渡す更新）は再試行しても二重に反映されない。
\*       黙って失われることもない。ほかの書き手の変更も消さない。
\*
\* reactive-state 68a038d の次のコードを写す。
\*   packages/reactive-state/src/authority/row-writes.ts
\*     applied(): 読む -> 計算する -> 読んだ値を条件に書く (row.write(field, value, current))。
\*                'absent' なら読み直す。ATTEMPTS.apply = 3 回で ROW_CHANGED (409)。
\*     writeRow(): 全体を Call の時間 (core.timeoutMs) の中で行う。
\*   packages/reactive-state/src/sql/postgres-rows.ts write(): UPDATE ... WHERE <id> AND <col>::text = held。
\*   packages/reactive-state/src/authority/fields.ts writeField():
\*     core.db.operation(session, operationId) で受領を探す (再送の重複排除)。
\*     行を書いた後に committed() が受領を authority の DB に入れる。行と受領は同じトランザクションではない。
\*   packages/reactive-state/src/authority/engine.ts #run(): authority の書き込みは 1 本の列で順に動く。
\*   packages/reactive-state/src/runtime/store.ts #send() / #unknown():
\*     答えが無いか 4xx 以外なら同じ operation id で送り直す。MAX_ATTEMPTS = 3。
\*     4xx (408 と 429 を除く) は確定した拒否として扱う (store-answers.ts isDefinitive)。
\*
\* 範囲: 1 つのページの 1 つの apply (+1) とほかの書き手の +10 だけを見る。行の削除は扱わない。
\* 送信は 3 回まで。ほかの書き手の変更は MaxExt 回まで。

EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
  MaxSends,                   \* ページが同じ operation id で送る回数の上限 (store.ts MAX_ATTEMPTS)
  MaxExt,                     \* ほかの書き手が行を変える回数の上限
  Attempts,                   \* row-writes.ts ATTEMPTS.apply
  FAULTS,                     \* TRUE: 呼び出しの時間切れと authority の停止を起こす
  BROKEN_NO_DEDUPE,           \* 壊した版: fields.ts の受領の確認を外す
  BROKEN_BLIND_WRITE,         \* 壊した版: 読んだ値を条件にせずに書く (held を渡さない)
  BROKEN_SWALLOW_ROW_CHANGED  \* 壊した版: 3 回失敗しても受領を返す

Base == 0

VARIABLES
  row,       \* アプリの DB の行の値
  extDone,   \* ほかの書き手が足した回数 (+10 ずつ)
  applied,   \* このページの apply が行に入った回数
  receipt,   \* authority の DB に受領 (operation の記録) があるか
  queue,     \* authority に届いて列で待つ送信の番号
  auth,      \* authority が今処理している送信
  late,      \* 時間切れの後も DB で生きている UPDATE 文 (held の値)。無ければ -1
  answers,   \* ページへ向かう答え: [send, kind]
  sends,     \* ページが送った回数
  waiting,   \* ページが今の送信の答えを待っているか
  page       \* ページが知る結果: pending / ok / refused / uncertain

vars == <<row, extDone, applied, receipt, queue, auth, late, answers, sends, waiting, page>>

Idle == [pc |-> "idle", send |-> 0, attempt |-> 0, cur |-> 0]

Init ==
  /\ row = Base
  /\ extDone = 0
  /\ applied = 0
  /\ receipt = FALSE
  /\ queue = <<>>
  /\ auth = Idle
  /\ late = -1
  /\ answers = {}
  /\ sends = 0
  /\ waiting = FALSE
  /\ page = "pending"

----------------------------------------------------------------------------
\* ページ (runtime/store.ts)

\* #send(): 今の operation を送る。
PageSends ==
  /\ page = "pending"
  /\ ~waiting
  /\ sends < MaxSends
  /\ sends' = sends + 1
  /\ waiting' = TRUE
  /\ queue' = Append(queue, sends + 1)
  /\ UNCHANGED <<row, extDone, applied, receipt, auth, late, answers, page>>

\* 送信が届かないか答えが来ない。fetch が失敗し #unknown() に入る。
PageGetsNoAnswer ==
  /\ waiting
  /\ waiting' = FALSE
  /\ page' = IF sends >= MaxSends THEN "uncertain" ELSE page
  /\ UNCHANGED <<row, extDone, applied, receipt, queue, auth, late, answers, sends>>

\* 今の送信への答えを受け取る。古い送信への答えは fetch が終わっているので捨てる。
PageReads(a) ==
  /\ a \in answers
  /\ answers' = answers \ {a}
  /\ IF waiting /\ a.send = sends
       THEN /\ waiting' = FALSE
            /\ page' = CASE a.kind = "receipt" -> "ok"
                         [] a.kind = "rowchanged" -> "refused"
                         [] OTHER -> IF sends >= MaxSends THEN "uncertain" ELSE page
       ELSE UNCHANGED <<waiting, page>>
  /\ UNCHANGED <<row, extDone, applied, receipt, queue, auth, late, sends>>

\* 受領のある operation をフレームが名指しする (store.ts #settle)。
FrameNamesOperation ==
  /\ receipt
  /\ page = "pending"
  /\ page' = "ok"
  /\ waiting' = FALSE
  /\ UNCHANGED <<row, extDone, applied, receipt, queue, auth, late, answers, sends>>

\* 届いた答えが失われる。
AnswerLost(a) ==
  /\ a \in answers
  /\ answers' = answers \ {a}
  /\ UNCHANGED <<row, extDone, applied, receipt, queue, auth, late, sends, waiting, page>>

----------------------------------------------------------------------------
\* authority (fields.ts writeField と row-writes.ts applied)

Answer(kind) == answers' = answers \cup {[send |-> auth.send, kind |-> kind]}

\* 列の先頭の送信を取る (engine.ts #run)。
TakeSend ==
  /\ auth.pc = "idle"
  /\ queue # <<>>
  /\ auth' = [Idle EXCEPT !.pc = "check", !.send = Head(queue)]
  /\ queue' = Tail(queue)
  /\ UNCHANGED <<row, extDone, applied, receipt, late, answers, sends, waiting, page>>

\* fields.ts: core.db.operation(...) が受領を返せば書かずに答える。
CheckReceipt ==
  /\ auth.pc = "check"
  /\ IF receipt /\ ~BROKEN_NO_DEDUPE
       THEN /\ Answer("receipt")
            /\ auth' = Idle
       ELSE /\ auth' = [auth EXCEPT !.pc = "read", !.attempt = 1]
            /\ UNCHANGED answers
  /\ UNCHANGED <<row, extDone, applied, receipt, queue, late, sends, waiting, page>>

\* row-writes.ts: row.read([field])。
ReadRow ==
  /\ auth.pc = "read"
  /\ auth' = [auth EXCEPT !.pc = "write", !.cur = row]
  /\ UNCHANGED <<row, extDone, applied, receipt, queue, late, answers, sends, waiting, page>>

\* row-writes.ts: row.write(field, compute(current), current)。条件が外れたら 'absent'。
WriteRow ==
  /\ auth.pc = "write"
  /\ IF row = auth.cur \/ BROKEN_BLIND_WRITE
       THEN /\ row' = auth.cur + 1
            /\ applied' = applied + 1
            /\ auth' = [auth EXCEPT !.pc = "commit"]
            /\ UNCHANGED answers
       ELSE /\ UNCHANGED <<row, applied>>
            /\ IF auth.attempt < Attempts
                 THEN /\ auth' = [auth EXCEPT !.pc = "read", !.attempt = auth.attempt + 1]
                      /\ UNCHANGED answers
                 ELSE /\ auth' = Idle
                      /\ IF BROKEN_SWALLOW_ROW_CHANGED THEN Answer("receipt") ELSE Answer("rowchanged")
  /\ UNCHANGED <<extDone, receipt, queue, late, sends, waiting, page>>

\* fields.ts committed(): 受領を入れて答える。
CommitReceipt ==
  /\ auth.pc = "commit"
  /\ receipt' = TRUE
  /\ Answer("receipt")
  /\ auth' = Idle
  /\ UNCHANGED <<row, extDone, applied, queue, late, sends, waiting, page>>

----------------------------------------------------------------------------
\* 障害 (FAULTS = TRUE のときだけ)

\* evaluation.ts Call: UPDATE 文が timeoutMs を過ぎる。呼び出しは時間切れで終わる (500)。
\* 文は DB の中で生きている。受領は入らない。
WriteTimesOut ==
  /\ FAULTS
  /\ auth.pc = "write"
  /\ late = -1
  /\ late' = auth.cur
  /\ Answer("error")
  /\ auth' = Idle
  /\ UNCHANGED <<row, extDone, applied, receipt, queue, sends, waiting, page>>

\* 生きていた UPDATE 文が後から終わる。条件 (held) は同じく効く。
LateStatementLands ==
  /\ late # -1
  /\ IF row = late
       THEN /\ row' = late + 1
            /\ applied' = applied + 1
       ELSE UNCHANGED <<row, applied>>
  /\ late' = -1
  /\ UNCHANGED <<extDone, receipt, queue, auth, answers, sends, waiting, page>>

\* 行を書いた後で受領を入れる前に authority が止まる。答えは返らない。
CrashBeforeReceipt ==
  /\ FAULTS
  /\ auth.pc = "commit"
  /\ auth' = Idle
  /\ UNCHANGED <<row, extDone, applied, receipt, queue, late, answers, sends, waiting, page>>

----------------------------------------------------------------------------
\* ほかの書き手 (アプリ自身のサーバー操作など)。UPDATE ... SET n = n + 10 を 1 文で行う。
OtherWriterAdds ==
  /\ extDone < MaxExt
  /\ row' = row + 10
  /\ extDone' = extDone + 1
  /\ UNCHANGED <<applied, receipt, queue, auth, late, answers, sends, waiting, page>>

\* 終わった状態に留まる。
Done ==
  /\ page # "pending"
  /\ queue = <<>>
  /\ auth.pc = "idle"
  /\ UNCHANGED vars

Next ==
  \/ PageSends
  \/ PageGetsNoAnswer
  \/ \E a \in answers : PageReads(a) \/ AnswerLost(a)
  \/ FrameNamesOperation
  \/ TakeSend
  \/ CheckReceipt
  \/ ReadRow
  \/ WriteRow
  \/ CommitReceipt
  \/ WriteTimesOut
  \/ LateStatementLands
  \/ CrashBeforeReceipt
  \/ OtherWriterAdds
  \/ Done

Spec == Init /\ [][Next]_vars

----------------------------------------------------------------------------
\* 性質

\* 二重に反映されない。
NoDoubleApply == applied <= 1

\* ページが保存されたと知るときは行に入っている。
NoSilentLoss == page = "ok" => applied >= 1

\* ほかの書き手の変更を消さない。行の値はすべての書き込みの和になる。
NoLostUpdate == row = Base + 10 * extDone + applied

TypeOK ==
  /\ applied \in 0..MaxSends
  /\ page \in {"pending", "ok", "refused", "uncertain"}

\* 到達の確かめ (破れることを期待する): 3 回の試しが尽きて ROW_CHANGED がページに届く経路がある。
ReachRowChanged == page # "refused"
=============================================================================
