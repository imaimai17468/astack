------------------------- MODULE OptimisticConvergence -------------------------
\* 約束: 複数のタブが同じフィールドに同時に書いても静まった後は全タブがサーバーと同じ値を出す。
\*
\* reactive-state 68a038d の次のコードを写す。
\*   packages/reactive-state/src/runtime/store.ts PageStore
\*     #drain() / #next(): 未確定の operation を 1 つずつ作った順に送る。
\*     #send() / #unknown(): 答えが無ければ同じ operation id で送り直す。
\*     #acknowledged(): 受領の committedRevision を覚えて #settle() する。
\*     #settle(): フレームが反映した operation を外す。名指しされた operation は committedRevision を得る。
\*   packages/reactive-state/src/runtime/operations.ts
\*     reflects(): frame が id を名指しするか committedRevision <= frame.revision。
\*     displayValue(): フレームの値に反映されていない operation を作った順に重ねる。
\*   packages/reactive-state/src/react/live-root.tsx 124 行と 233 行:
\*     frame.revision < shown.frame.revision のフレームは採らない。
\*   packages/reactive-state/src/authority/fields.ts writeField(): 受領があれば書かずに答える。
\*     無ければ値を計算する。記録と受領を 1 つのコミットで入れる (authority の表)。
\*   docs/concepts/live-updates.md: コミットの後に frame イベントを送る。ページはフレームを取りに行く。
\*
\* 範囲: authority が持つ表の 1 つのフィールド。タブごとに別のセッション。
\* 書き込みは set (値 5 にする) と apply (+1)。送信と答えの消失は Losses 回まで。
\* 送り直しを諦める経路 (UNCERTAIN) とオフラインは扱わない。

EXTENDS Integers, Sequences, FiniteSets, TLC

CONSTANTS
  Tabs,                    \* タブ (それぞれ別のセッション)
  MaxOps,                  \* 1 つのタブが作る書き込みの数
  Losses,                  \* 失われる送信と答えの数
  None,                    \* 「無い」を表すモデル値
  BROKEN_ADOPT_OLDER_FRAME, \* 壊した版: live-root.tsx の revision の比べを外す
  BROKEN_SKIP_WRITER       \* 壊した版: コミットした書き手のタブに frame イベントを送らない

Kinds == {"set", "inc"}
SetValue == 5

VARIABLES
  value,     \* authority のフィールドの値
  rev,       \* authority の revision
  receipts,  \* operation id -> コミットした revision (authority の operation の記録)
  ops,       \* タブ -> 未確定の operation の列 [id, kind, committed (0 は未確定)]
  made,      \* タブ -> 作った operation の数
  inflight,  \* タブ -> 送っていて答えを待つ operation id
  req,       \* authority へ向かう送信
  resp,      \* タブへ向かう答え
  notify,    \* タブ -> frame イベントが届いていてまだフレームを取りに行っていない
  fetching,  \* タブ -> 取りに行った途中のフレーム (到着順は決まらない)
  shown,     \* タブ -> 出しているフレーム [rev, value, named]
  lost       \* 失われた数

vars == <<value, rev, receipts, ops, made, inflight, req, resp, notify, fetching, shown, lost>>

\* そのタブのセッションの operation のうち rev までにコミットしたもの。
NamedFor(t, r) == {id \in DOMAIN receipts : id[1] = t /\ receipts[id] <= r}

FrameFor(t) == [rev |-> rev, value |-> value, named |-> NamedFor(t, rev)]

Init ==
  /\ value = 0
  /\ rev = 0
  /\ receipts = [id \in {} |-> 0]
  /\ ops = [t \in Tabs |-> <<>>]
  /\ made = [t \in Tabs |-> 0]
  /\ inflight = [t \in Tabs |-> None]
  /\ req = {}
  /\ resp = {}
  /\ notify = [t \in Tabs |-> FALSE]
  /\ fetching = [t \in Tabs |-> {}]
  /\ shown = [t \in Tabs |-> [rev |-> 0, value |-> 0, named |-> {}]]
  /\ lost = 0

\* operations.ts reflects()
Reflects(f, op) == op.id \in f.named \/ (op.committed # 0 /\ op.committed <= f.rev)

\* operations.ts displayValue()
RECURSIVE Fold(_, _, _)
Fold(f, seq, v) ==
  IF seq = <<>> THEN v
  ELSE LET op == Head(seq)
           next == IF Reflects(f, op) THEN v
                   ELSE IF op.kind = "set" THEN SetValue ELSE v + 1
       IN Fold(f, Tail(seq), next)

Display(t) == Fold(shown[t], ops[t], shown[t].value)

\* store.ts #settle(): 名指しされたものに committed を付ける。反映されたものを外す。
Settled(f, seq) ==
  LET marked == [i \in 1..Len(seq) |->
                   IF seq[i].id \in f.named /\ (seq[i].committed = 0 \/ seq[i].committed > f.rev)
                     THEN [seq[i] EXCEPT !.committed = f.rev] ELSE seq[i]]
  IN SelectSeq(marked, LAMBDA op : ~(op.committed # 0 /\ Reflects(f, op)))

----------------------------------------------------------------------------
\* タブ

\* store.ts set() / apply(): 書き込みを作る。値はすぐ画面に出る。
Write(t, k) ==
  /\ made[t] < MaxOps
  /\ made' = [made EXCEPT ![t] = @ + 1]
  /\ ops' = [ops EXCEPT ![t] = Append(@, [id |-> <<t, made[t] + 1>>, kind |-> k, committed |-> 0])]
  /\ UNCHANGED <<value, rev, receipts, inflight, req, resp, notify, fetching, shown, lost>>

\* store.ts #next() / #send(): 1 つずつ送る。
Send(t) ==
  /\ inflight[t] = None
  /\ \E i \in 1..Len(ops[t]) :
       /\ ops[t][i].committed = 0
       /\ \A j \in 1..(i - 1) : ops[t][j].committed # 0
       /\ inflight' = [inflight EXCEPT ![t] = ops[t][i].id]
       /\ req' = req \cup {[id |-> ops[t][i].id, kind |-> ops[t][i].kind]}
  /\ UNCHANGED <<value, rev, receipts, ops, made, resp, notify, fetching, shown, lost>>

\* 送信も答えも道に無いまま待つ: fetch が失敗し #unknown() で同じ id を送り直す。
NoAnswer(t) ==
  /\ inflight[t] # None
  /\ \A r \in req : r.id # inflight[t]
  /\ \A a \in resp : a.id # inflight[t]
  /\ inflight' = [inflight EXCEPT ![t] = None]
  /\ UNCHANGED <<value, rev, receipts, ops, made, req, resp, notify, fetching, shown, lost>>

\* store.ts #acknowledged(): 受領を受け取る。
Receive(a) ==
  /\ a \in resp
  /\ resp' = resp \ {a}
  /\ LET t == a.id[1] IN
       /\ ops' = [ops EXCEPT ![t] =
                    Settled(shown[t],
                      [i \in 1..Len(@) |-> IF @[i].id = a.id THEN [@[i] EXCEPT !.committed = a.rev] ELSE @[i]])]
       /\ inflight' = IF inflight[t] = a.id THEN [inflight EXCEPT ![t] = None] ELSE inflight
  /\ UNCHANGED <<value, rev, receipts, made, req, notify, fetching, shown, lost>>

\* frame イベントを受けてフレームを取りに行く。authority はその時点で描き直す。
Fetch(t) ==
  /\ notify[t]
  /\ notify' = [notify EXCEPT ![t] = FALSE]
  /\ fetching' = [fetching EXCEPT ![t] = @ \cup {FrameFor(t)}]
  /\ UNCHANGED <<value, rev, receipts, ops, made, inflight, req, resp, shown, lost>>

\* 取りに行ったフレームが届く。live-root.tsx は古い revision のフレームを採らない。
FrameArrives(t, f) ==
  /\ f \in fetching[t]
  /\ fetching' = [fetching EXCEPT ![t] = @ \ {f}]
  /\ IF f.rev >= shown[t].rev \/ BROKEN_ADOPT_OLDER_FRAME
       THEN /\ shown' = [shown EXCEPT ![t] = f]
            /\ ops' = [ops EXCEPT ![t] = Settled(f, @)]
            \* store.ts #settle(): 答えより先に名指しされたら次の送信へ進む。
            /\ inflight' = IF inflight[t] \in f.named THEN [inflight EXCEPT ![t] = None] ELSE inflight
       ELSE UNCHANGED <<shown, ops, inflight>>
  /\ UNCHANGED <<value, rev, receipts, made, req, resp, notify, lost>>

----------------------------------------------------------------------------
\* authority: engine.ts #run() の列の中で 1 つずつ処理する。

Process(r) ==
  /\ r \in req
  /\ req' = req \ {r}
  /\ IF r.id \in DOMAIN receipts
       THEN /\ resp' = resp \cup {[id |-> r.id, rev |-> receipts[r.id]]}
            /\ UNCHANGED <<value, rev, receipts, notify>>
       ELSE /\ value' = IF r.kind = "set" THEN SetValue ELSE value + 1
            /\ rev' = rev + 1
            /\ receipts' = [id \in DOMAIN receipts \cup {r.id} |->
                              IF id = r.id THEN rev + 1 ELSE receipts[id]]
            /\ resp' = resp \cup {[id |-> r.id, rev |-> rev + 1]}
            /\ notify' = [t \in Tabs |-> IF BROKEN_SKIP_WRITER /\ t = r.id[1] THEN notify[t] ELSE TRUE]
  /\ UNCHANGED <<ops, made, inflight, fetching, shown, lost>>

----------------------------------------------------------------------------
\* ネットワーク

LoseRequest(r) ==
  /\ lost < Losses
  /\ r \in req
  /\ req' = req \ {r}
  /\ lost' = lost + 1
  /\ UNCHANGED <<value, rev, receipts, ops, made, inflight, resp, notify, fetching, shown>>

LoseAnswer(a) ==
  /\ lost < Losses
  /\ a \in resp
  /\ resp' = resp \ {a}
  /\ lost' = lost + 1
  /\ UNCHANGED <<value, rev, receipts, ops, made, inflight, req, notify, fetching, shown>>

Quiet ==
  /\ req = {}
  /\ resp = {}
  /\ \A t \in Tabs :
       /\ inflight[t] = None
       /\ ~notify[t]
       /\ fetching[t] = {}
       /\ \A i \in 1..Len(ops[t]) : ops[t][i].committed # 0

Done == Quiet /\ \A t \in Tabs : made[t] = MaxOps /\ UNCHANGED vars

Next ==
  \/ \E t \in Tabs :
       \/ \E k \in Kinds : Write(t, k)
       \/ Send(t)
       \/ NoAnswer(t)
       \/ Fetch(t)
       \/ \E f \in fetching[t] : FrameArrives(t, f)
  \/ \E a \in resp : Receive(a) \/ LoseAnswer(a)
  \/ \E r \in req : Process(r) \/ LoseRequest(r)
  \/ Done

Spec == Init /\ [][Next]_vars

\* タブは入れ替えても同じ (TLC の SYMMETRY に使う)。
TabSymmetry == Permutations(Tabs)

----------------------------------------------------------------------------
\* 性質

\* 静まった後は全タブがサーバーと同じ値を出す。静まったとは送信も答えもフレームも道に無く未送信の書き込みも無いこと。
Converged == Quiet => \A t \in Tabs : Display(t) = value

\* 静まった後は画面に重ねる書き込みが残らない。
NothingLeftPending == Quiet => \A t \in Tabs : ops[t] = <<>>

\* 到達の確かめ (破れることを期待する): 全タブが書き終えて静まる状態に届く。
ReachAllSettled == ~(Quiet /\ \A t \in Tabs : made[t] = MaxOps)
=============================================================================
