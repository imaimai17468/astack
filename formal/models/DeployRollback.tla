----------------------------- MODULE DeployRollback -----------------------------
\* 約束: デプロイとロールバックの途中でも 1 つのリクエストに新旧の版の部品が混ざらない。
\*
\* Upwind 504cd97 の次のコードを写す (パスは packages/ から)。
\*   upwind/src/deploy/edge-version.ts bindingsOf(): edge の版ごとに POINTER を固定で持たせる。
\*   edge/src/standalone/pointer.ts pinnedPointer(): env.POINTER を 1 度だけ読む。
\*   edge/src/route.ts serveFromPointer(): 同じ pointer でマニフェストとシェルと関数を選ぶ。
\*   edge/src/strategies/continuation-resume.ts: シェルの続きも同じ pointer の app 関数へ送る。
\*   deploy/src/manifest.ts: キャッシュの scope は deploymentId と同じ。
\*   upwind/src/deploy/names.ts functionScriptName(): 関数の Worker はデプロイごとに別の名前。
\*   upwind/src/deploy/activate.ts activate(): 新しい版を 0% で置く。確かめてから 1 回の更新で 100% にする。
\*   upwind/src/deploy/rollback.ts: 古いデプロイの関数を指す新しい edge の版を作る。同じ activate() を通す。
\*   upwind/src/deploy/retention.ts: keep を超えた古いデプロイの関数を消す。
\* reactive-state 68a038d:
\*   packages/reactive-state/src/authority/bindings.ts verifyBinding() / verifySubscription():
\*     ページの build と authority の build が違えば BUILD_MISMATCH (409)。
\*   packages/reactive-state/src/cloudflare/object.ts: authority は 1 つの Durable Object で 1 つの build を動かす。
\*
\* 範囲と前提:
\*   Cloudflare は 1 つのリクエストを 1 つの edge の版の中で動かす (検証しない)。
\*   reactive-state の呼び出しで数える部品はページの build と authority の build。
\*   間の app 関数は運ぶだけとみなす。Next.js 自身の版ずれの扱い (RSC と Server Action) は範囲外。
\*   Upwind はまだ authority を配らない。authority の build はデプロイと別にいつでも変わりうるとする。
\*   リクエストは MaxReq 本。計画は Plan の順 (既定は B をデプロイしてから A へ戻す)。

EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
  First,                  \* 最初に生きているデプロイ
  Plan,                   \* デプロイかロールバックの行き先の列
  Keep,                   \* deploy.keep
  MaxReq,                 \* リクエストの数
  BROKEN_REREAD_POINTER,  \* 壊した版: 段ごとに今生きている pointer を読み直す
  BROKEN_NO_BUILD_CHECK   \* 壊した版: authority が build を比べない

\* 既定の計画: B をデプロイしてから A へロールバックする。cfg では Plan <- DeployThenRollback と書く。
DeployThenRollback == <<"B", "A">>

Deployments == {First} \cup {Plan[i] : i \in 1..Len(Plan)}
DocSteps == <<"manifest", "middleware", "shell", "continuation", "cache">>

VARIABLES
  versions,   \* edge の版 -> その版に固定された deployment
  traffic,    \* トラフィックを受ける edge の版
  functions,  \* 関数の Worker が残っている deployment
  history,    \* 生きていたことのある deployment (古いページの build)
  step,       \* 計画のどこまで進んだか
  phase,      \* idle / waiting (0% で確かめ中)
  authBuild,  \* authority が動かす build
  reqs        \* リクエスト

vars == <<versions, traffic, functions, history, step, phase, authBuild, reqs>>

NoReq == [kind |-> "none", ver |-> 0, at |-> 0, client |-> First, parts |-> {}, status |-> "none"]

Init ==
  /\ versions = <<First>>
  /\ traffic = {1}
  /\ functions = {First}
  /\ history = {First}
  /\ step = 0
  /\ phase = "idle"
  /\ authBuild = First
  /\ reqs = [r \in 1..MaxReq |-> NoReq]

LiveDeployments == {versions[v] : v \in traffic}

----------------------------------------------------------------------------
\* デプロイとロールバック (activate.ts, rollback.ts, retention.ts)

\* 新しい edge の版を 0% で置く。デプロイなら関数も上げる。ロールバックは関数が残っているときだけ。
Upload ==
  /\ phase = "idle"
  /\ step < Len(Plan)
  /\ LET target == Plan[step + 1] IN
       /\ target \in functions \/ target \notin history
       /\ versions' = Append(versions, target)
       /\ functions' = functions \cup {target}
  /\ phase' = "waiting"
  /\ UNCHANGED <<traffic, history, step, authBuild, reqs>>

\* 確かめに失敗したら何も切り替えない。
ChecksFail ==
  /\ phase = "waiting"
  /\ phase' = "idle"
  /\ step' = step + 1
  /\ UNCHANGED <<versions, traffic, functions, history, authBuild, reqs>>

\* 1 回の更新で新しい版に 100% を渡す。keep を超えた関数を消す。
Switch ==
  /\ phase = "waiting"
  /\ LET new == Len(versions)
         target == versions[new]
         \* retention.ts: 新しいものと生きているものと keep 個のほかを残す。Keep は 0 か 1 で使う。
         kept == IF Keep = 0 THEN {target} ELSE {target} \cup LiveDeployments
     IN /\ traffic' = {new}
        /\ functions' = functions \cap kept
        /\ history' = history \cup {target}
  /\ phase' = "idle"
  /\ step' = step + 1
  /\ UNCHANGED <<versions, authBuild, reqs>>

\* authority の build はデプロイと別に変わる。
AuthorityMoves(d) ==
  /\ d \in history \cup {versions[Len(versions)]}
  /\ d # authBuild
  /\ authBuild' = d
  /\ UNCHANGED <<versions, traffic, functions, history, step, phase, reqs>>

----------------------------------------------------------------------------
\* リクエスト

\* 部品を選ぶときに使う deployment。正しい版は edge の版の pointer だけを見る。
PartFrom(r, d) == IF BROKEN_REREAD_POINTER THEN d ELSE versions[reqs[r].ver]

\* ページを開くナビゲーション。
StartDocument(r, v) ==
  /\ reqs[r].status = "none"
  /\ v \in traffic
  /\ reqs' = [reqs EXCEPT ![r] = [NoReq EXCEPT !.kind = "document", !.ver = v, !.at = 1, !.status = "running"]]
  /\ UNCHANGED <<versions, traffic, functions, history, step, phase, authBuild>>

\* 前に開いたページ (build c) が reactive-state を呼ぶ。edge は今の版で受ける。
StartReactive(r, v, c) ==
  /\ reqs[r].status = "none"
  /\ v \in traffic
  /\ c \in history
  /\ reqs' = [reqs EXCEPT ![r] = [NoReq EXCEPT !.kind = "reactive", !.ver = v, !.at = 1,
                                    !.client = c, !.status = "running"]]
  /\ UNCHANGED <<versions, traffic, functions, history, step, phase, authBuild>>

\* ナビゲーションの 1 段。関数を呼ぶ段はその関数が消えていれば 502 で終わる。
DocumentStep(r, d) ==
  /\ reqs[r].kind = "document"
  /\ reqs[r].status = "running"
  /\ d \in LiveDeployments
  /\ LET part == PartFrom(r, d)
         name == DocSteps[reqs[r].at]
         callsFunction == name \in {"middleware", "continuation"}
     IN IF callsFunction /\ part \notin functions
          THEN reqs' = [reqs EXCEPT ![r].status = "failed"]
          ELSE reqs' = [reqs EXCEPT ![r].parts = @ \cup {part},
                                    ![r].at = @ + 1,
                                    ![r].status = IF reqs[r].at = Len(DocSteps) THEN "done" ELSE "running"]
  /\ UNCHANGED <<versions, traffic, functions, history, step, phase, authBuild>>

\* reactive-state の呼び出し: app 関数を通って authority に届く。
ReactiveStep(r) ==
  /\ reqs[r].kind = "reactive"
  /\ reqs[r].status = "running"
  /\ IF versions[reqs[r].ver] \notin functions
       THEN reqs' = [reqs EXCEPT ![r].status = "failed"]
       ELSE IF reqs[r].client = authBuild \/ BROKEN_NO_BUILD_CHECK
              THEN reqs' = [reqs EXCEPT ![r].parts = {reqs[r].client, authBuild}, ![r].status = "done"]
              ELSE reqs' = [reqs EXCEPT ![r].status = "refused"]
  /\ UNCHANGED <<versions, traffic, functions, history, step, phase, authBuild>>

Finished ==
  /\ step = Len(Plan)
  /\ phase = "idle"
  /\ \A r \in 1..MaxReq : reqs[r].status \in {"done", "failed", "refused"}
  /\ UNCHANGED vars

Next ==
  \/ Upload
  \/ ChecksFail
  \/ Switch
  \/ \E d \in Deployments : AuthorityMoves(d)
  \/ \E r \in 1..MaxReq :
       \/ \E v \in DOMAIN versions : StartDocument(r, v)
       \/ \E v \in DOMAIN versions, c \in Deployments : StartReactive(r, v, c)
       \/ \E d \in Deployments : DocumentStep(r, d)
       \/ ReactiveStep(r)
  \/ Finished

Spec == Init /\ [][Next]_vars

----------------------------------------------------------------------------
\* 性質

\* 答えたリクエストは 1 つの deployment の部品だけでできている。
OneDeploymentPerRequest ==
  \A r \in 1..MaxReq : reqs[r].status = "done" => Cardinality(reqs[r].parts) = 1

\* 到達の確かめ (破れることを期待する): ロールバックが済んで A の新しい版が 100% を受ける。
ReachRollback == ~(step = Len(Plan) /\ versions[Len(versions)] = First /\ traffic = {Len(versions)})

\* 到達の確かめ (破れることを期待する): 古いページの呼び出しが BUILD_MISMATCH で拒まれる。
ReachBuildMismatch == \A r \in 1..MaxReq : reqs[r].status # "refused"
=============================================================================
