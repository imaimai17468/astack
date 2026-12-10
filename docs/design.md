# astack 設計（2026-12-10 オーナーと合意した形）

pstack（https://github.com/backnotprop/pstack）を土台に、Arkor の reactive-state（https://github.com/arkorlab/reactive-state）と Upwind（https://github.com/arkorlab/upwind）で作るアプリを対象にしたスキル集。「動いた」と言える証拠を、検証器と形式検証で機械的に出す。オーナーが個人で作るもので、Arkor の作者とは関係がない。検証器も含めて astack の中で完結させる。

## 前提

- 公式ドキュメントにはエージェント向けのプロンプトと規則がすでにある（reactive-state の docs/ai/agents.md、全ページの Copy prompt、AGENTS.md 用の規則。Upwind の llms.txt と get-started/agents.md）。astack はそれを言い換えず、入っている版の公式ページを raw URL で読ませる。
- pstack の既存スキルは作り直さず、Arkor での使い方だけを決める。
- reactive-state（npm 未公開）も Upwind（npm 0.4.0、deploy などは main のみ）も 1.0 前。版が変わる前提で作る。

## 1. 入口と版の確認

- `/astack-mode`: poteto-mode の上に重ねる入口。プレイブックの選び方と作業の流れは pstack に任せ、各工程で読む公式ページと、完了の前に通す検証を足す。
- `astack doctor`: 最初に Next.js・React・Node・reactive-state・Upwind の版を確かめ、対応していなければ止める（reactive-state は Next.js 16 App Router + Turbopack + Cache Components、React 19.3、Node 24.15 以上）。
- `worker.md`: pstack と同じく、サブエージェントにも規則が届くようにする。

## 2. 検証器

実行できるスクリプトとして作り、pstack の create-verification-skill の形式（Launch / Doctor / Drive / Evidence / Cleanup と feature map）に合わせる。

| 検証 | 内容 |
| -- | -- |
| 複数ユーザー・複数タブ | 2 人 × 2 タブで、許された人にだけ更新が届くことを確かめる |
| 権限マトリクス | コンポーネントごとに誰が読めて誰が書けるかの期待表を先に書き、全組み合わせを実際に試す |
| バンドル検査 | ブラウザに配る JS に、サーバーのモジュールや秘密が入っていないか調べる |
| 上限の境界 | docs/reference/limits.md の上限ちょうどと 1 つ超えで、決められたエラーコードで拒否されるか確かめる |
| 配布物と本番 | `.arkor/` を検査し、ローカル・プレビュー・本番で同じ結果か比べる。ロールバックも試す |
| コンパイラの拒否 | 拒否を docs/reference/compiler-rules.md に照らして直させ、回避策（キャスト、名前の付け替え、チェックを state の後ろへ移す）は差し戻す |

## 3. 形式検証

pstack の create-formal-verification-skill / maintain-formal-verification-skill / statechart に沿う。複数の人が同じ値を同時に書く仕組みなので、順番のバグを TLA+ で調べる。

| 対象 | 検証する約束 |
| -- | -- |
| 楽観的更新 | 同時に書いても、最後は全タブがサーバーと同じ値になる |
| 権限の取り消し | 外された人には、それ以降データが届かず、書き込みも通らない |
| 行の競合の再試行（ROW_CHANGED、3 回） | 試し直しても、二重に反映されることも黙って失われることもない |
| デプロイとロールバック | 新旧の版の部品が 1 つのリクエストに混ざらない |
| コンパイラ | サーバーの値に依存する式がブラウザ側に残らない（生成したコンポーネントで実コードを試す） |

- アプリ用の生成器: `.reactive.tsx` の権限チェックからアプリ固有のモデルを作り、「外されたメンバーは書けない」のような約束も検証する。
- pstack の規則: 検証は壊した版で落ちることを見せる。破れた性質は弱めずにバグとして報告する（フレームワーク側なら手順付きのバグ報告）。範囲と前提を明記する。結果は /statechart で読む。

## 4. 間違えられなくする（pstack の /correct の考え方）

- コンパイラが拒否しない規則違反を lint にする（サーバー操作の権限チェックを `db.transaction` の外に置く、生成物 `.reactive/` や生成ルートを手で直す、など）。
- エラーには直し方を書き、実際のミスで落ちることを確かめる。

## 5. プレイブック

| 名前 | 内容 |
| -- | -- |
| adopt-screen | 既存アプリの画面を 1 つ移す |
| reactive-feature | 権限マトリクスを先に書いてから実装する |
| authz-change | 権限を変える前後で全マトリクスを比べる |
| live-sync-debug | フレームとイベントの流れを追って原因を突き止める |
| compiler-refusal | 拒否を回避せず、コンポーネントを直す |
| data-model | テーブルや Drizzle、D1 を変え、制約と上限を確かめる |
| ship | build・preview・deploy の各段で同じ検証を通す |
| upgrade | 版を上げ、変更履歴を読み、検証を全部やり直す |
| perf | 描画と動的サイトの上限に対して計測する |

## 6. 原則（pstack と同じく principle-* の 1 つずつのスキル）

- 読む権限 ＝ 書く権限: 権限チェックは最初の `useReactiveState` の前に置く。
- ブラウザに渡るものは公開情報: 漏れていないと言うにはバンドル検査の証拠が要る。
- 2 人で証明する: 1 人・1 タブで動いても、動いたとは言わない。
- 生成物には触らない。
- 版を確かめてから読む。

## 7. pstack の既存スキルの使い方

| スキル | Arkor での使い方 |
| -- | -- |
| architect | テーブル、state、権限マトリクスを先に決める |
| arena | 複数の案を、権限と検証の通り方で比べる |
| interrogate | 漏らす、権限を越える、順番を崩す攻撃を試させる |
| blast-radius | 権限の補助関数を変えたら、使う全コンポーネントを検証し直す |
| swarm | コンポーネントごとの検証を並列で回す |
| eval / hillclimb | 効果を測りながら改善する |

## 8. 効果の計測

- 公式の fixture アプリ（reactive-state の fixtures/next-project-todo）に典型的なバグを仕込んだ課題セットを作る（権限チェックが state の後ろ、サーバー値の漏れ、setter を onLoad から呼ぶ、トランザクション内で権限を確かめない、デプロイが壊れる）。
- 素のエージェント、pstack だけ、astack の 3 つで正解率と見逃しを比べ、点数が上がる変更だけを残す。
