# atemplate 設計（2026-12-10 オーナーと合意した形、同日に改訂）

pstack（本家は https://github.com/cursor/plugins/tree/main/pstack 、https://github.com/backnotprop/pstack はその写し）を土台に、Arkor の reactive-state（https://github.com/arkorlab/reactive-state）と Upwind（https://github.com/arkorlab/upwind）で作るアプリのためのスタック。「動いた」と言える証拠を、検証器と形式検証で機械的に出す。オーナーが個人で作るもので、Arkor の作者とは関係がない。検証器も含めて atemplate の中で完結させる。

## 前提

- 公式ドキュメントにはエージェント向けのプロンプトと規則がすでにある（reactive-state の docs/ai/agents.md、全ページの Copy prompt、AGENTS.md 用の規則。Upwind の llms.txt と get-started/agents.md）。atemplate はそれを言い換えず、入っている版の公式ページを raw URL で読ませる。
- pstack の既存スキルは作り直さない。Arkor での使い方だけを決める。pstack は固定したコミットのものをアプリに置き、名前で呼ぶ（2026-12-11 に変更。下の「実装で決めたこと」）。
- reactive-state（npm 未公開）も Upwind（npm 0.4.0、deploy などは main のみ）も 1.0 前。版が変わる前提で作る。

## 1. 配り方: プラグインだけでなくスタックとして配る

Next.js・Upwind・reactive-state を確かめた版で固定したアプリ一式に、検証器・形式検証・lint・スキルを配線済みで載せる。作った直後に `atemplate verify` が通る状態で渡す。

- `pnpm create atemplate`: アプリ一式を書き出す。土台は `pnpm create upwind` の出力に reactive-state と以下を足したもの。
- `atemplate doctor`: 版、アプリに置いた pstack が固定したコミットのものか、管理ファイルが改変されていないか。
- `atemplate verify`: 検証を全部（部分ごとにも）回す。
- `atemplate upgrade`: 対応表に沿って版を上げ、管理ファイルを 3-way マージで更新する（shadcn や create-t3-app と同じく、書き出したものは各自のもの、管理ファイルだけ追従できる）。
- 管理ファイルはアプリの `atemplate/` に置いて印を付ける。アプリのコード（`src/`）には atemplate は触らない。
- reactive-state は npm 未公開なので GitHub のコミット指定で入れ、出たら切り替える。
- スキルは Claude Code・Cursor・Codex のプラグインとしても配る（`skills/`）。

リポジトリ構成:

```
packages/create-atemplate  作る CLI
packages/cli            doctor・verify・upgrade
packages/verify         検証器
packages/oxlint-plugin  atemplate 独自ルール
template/               アプリの雛形（管理ファイル込み）
formal/                 TLA+ モデル
skills/                 スキルとルールの元
evals/                  仕込んだバグの課題セット
```

## 2. アプリのアーキテクチャ: FVSA

オーナーの記事 https://zenn.dev/imaimai17468/articles/c786a7991bc272 の Functional Vertical Slice Architecture にする。配置は Colocation、依存は Layering、振る舞いは Functional Core / Imperative Shell。

| 層 | 中身 | Core / Shell |
| -- | -- | -- |
| app | ルーティングと機能の合成 | Shell |
| features/<機能> | `.reactive.tsx`、純粋な判断、`*.authz.ts`、テスト | 境界を明確に |
| domain | 型、不変条件、権限の規則（純粋関数） | Core |
| data | reactive-state のテーブル宣言、Drizzle、サーバー操作 | Shell |
| shared | 共通 UI と基盤 | Core / Shell |

- `.reactive.tsx` のサーバー部分（`requireUser` と権限チェック）が Shell。そこから呼ぶ権限の判断（例 `canEditTodo(user, todo)`）は domain の純粋関数（Core）にする。この同じ関数を、権限マトリクスの期待、oracles の法則、mootant の対象、形式検証のモデルの元に使う。
- 依存の向き（Feature 同士は禁止、Domain から Data は禁止、Core から Shell は禁止）は fallow の境界ルールで強制する。
- Effect（effect-ts）は入れない。

## 3. 道具立て

| 用途 | 道具 |
| -- | -- |
| lint | oxlint（Ultracite を土台に、oxlint-plugin-react-doctor、oxlint-tailwindcss、atemplate 独自ルール） |
| 整形 | oxfmt |
| 型検査 | tsgo |
| テスト | Vitest |
| タスクとキャッシュ | Vite+（vp） |
| アプリの dev と build | Next.js の Turbopack（reactive-state の前提） |
| 品質 | fallow（使われないコード、重複、境界、循環、複雑さ、弱いテスト） |
| 法則とモデル | fast-check、@tanstack/oracles（生成した履歴を独立したモデルと比べる） |
| ミューテーション | mootant（権限の判断は生き残り 0 を合格条件） |
| 設計段階のモデル検査 | TLA+（コンテナの TLC、結果は pstack の /statechart） |

先に確かめること: React Compiler と reactive-state のコンパイラの同居（だめなら `.reactive.tsx` を React Compiler の対象から外す）、Vite+ の lint・テスト・タスクが Next.js のプロジェクトで動くか（だめなら oxlint と Vitest を直接）、Ultracite に react-doctor と独自プラグインを重ねられるか（だめなら設定を自前で持つ）。

## 4. PPR（Cache Components）とフックの誤用を防ぐ

- React Compiler を有効にし、手書きの useMemo / useCallback を不要にする。
- ルートごとに「静的な殻か動的か」の期待を宣言し、ビルド結果と比べる。意図せず動的になったルートを落とす。
- 静的な殻（Upwind が CDN から配る）に、ユーザー固有の値やカナリア文字列が入っていないか検査する。

## 5. ルールの組み方（守らせる力が強い順。下の段は上で守れないものだけ）

1. 書けなくする: reactive-state のコンパイラ、React Compiler、TypeScript の厳格設定、fallow の境界ルール。
2. lint で止める（エラー文に直し方を書く）: oxlint + Ultracite、react-doctor、Tailwind、atemplate 独自ルール。独自ルールの例: Core のファイルに React や入出力を書かない。useEffect の中で set する値が描画中に計算できるならエラー。共有データを useState で持たない。動的な API を Suspense の外で読まない。'use cache' の中でセッションを読まない。サーバー操作の権限チェックを db.transaction の外に置かない。生成物（.reactive/ と生成ルート）を手で直さない。
3. 検証で止める: atemplate verify（2 人 × 2 タブ、権限マトリクス、カナリア、上限、PPR の殻、.arkor/）、oracles、mootant。
4. 終わり方で止める: 完了と言う前に、変更したファイルに関わる lint・テスト・検証の速い分を自動で回す（フックはここにだけ使う）。
5. 触ったときだけ読むガイダンス（機械で判定できない判断だけ）:
   - `*.reactive.tsx`: どの値を reactive-state / useState / URL に持つか、reactive state の粒度。
   - `app/**`: 何を静的な殻にし何を動的にするか、Suspense の境界をどこに置くか（ユーザーがひとまとまりで読む単位）、'use cache' の範囲とタグ。
   - `features/**`: Core と Shell の境目、残った useEffect が「外部システムを描画した値に同期する」と一文で言えるか。
   - `domain/**`: 不変条件と権限の規則をどう型と純粋関数にするか。
   - テスト: 振る舞いを試す、oracles の法則に何を書くか。
6. 常に読む AGENTS.md: 数行だけ。上の段の入口、atemplate verify の回し方、公式規則の URL。

- 元は `atemplate/rules` の 1 か所に書き、Claude Code・Cursor・Codex の場所指定の仕組み（paths / globs）で書き出す。独自のフックで差し込まない。
- 公式の reactive-state の規則と pstack のスキル（no-comments、unslop、typescript-best-practices、no-prose）は写さず、読ませるか呼ぶ。
- ぶつかったときの優先: reactive-state の公式規則 > atemplate > pstack の一般規則。
- 中身の良いものは出どころを問わず残すが、写さずに atemplate の言葉で書く。
- ガイダンスは pstack の no-prose の方法（ガイダンスあり・なしを仕込んだバグの課題で比べる）で効果を測り、差が出ないものは削る。

## 6. 入口

- `/atemplate-mode`: poteto-mode の上に重ねる入口。プレイブックの選び方と作業の流れは pstack に任せ、各工程で読む公式ページと、完了の前に通す検証を足す。
- `atemplate doctor`: 最初に Next.js・React・Node・reactive-state・Upwind の版を確かめ、対応していなければ止める（reactive-state は Next.js 16 App Router + Turbopack + Cache Components、React 19.3、Node 24.15 以上）。アプリに置いた pstack と管理ファイルの改変も見る。
- `worker.md`: pstack と同じく、サブエージェントにも規則が届くようにする。

## 7. 検証器（packages/verify）

実行できるスクリプトとして作り、pstack の create-verification-skill の形式（Launch / Doctor / Drive / Evidence / Cleanup と feature map）に合わせる。

| 検証 | 内容 |
| -- | -- |
| 複数ユーザー・複数タブ | 2 人 × 2 タブで、許された人にだけ更新が届くことを確かめる |
| 権限マトリクス | コンポーネントごとに誰が読めて誰が書けるかの期待表を先に書き、全組み合わせを実際に試す。期待は domain の権限の純粋関数から作る |
| バンドル検査とカナリア | ブラウザに配る JS と静的な殻に、サーバーのモジュールや秘密やカナリア文字列が入っていないか調べる |
| 上限の境界 | docs/reference/limits.md の上限ちょうどと 1 つ超えで、決められたエラーコードで拒否されるか確かめる |
| PPR の殻 | ルートごとの静的か動的かの期待をビルド結果と比べる |
| 配布物と本番 | `.arkor/` を検査し、ローカル・プレビュー・本番で同じ結果か比べる。ロールバックも試す |
| コンパイラの拒否 | 拒否を docs/reference/compiler-rules.md に照らして直させ、回避策（キャスト、名前の付け替え、チェックを state の後ろへ移す）は差し戻す |

## 8. 形式検証（formal/）

pstack の create-formal-verification-skill / maintain-formal-verification-skill / statechart に沿う。複数の人が同じ値を同時に書く仕組みなので、順番のバグを TLA+ で調べる。

| 対象 | 検証する約束 |
| -- | -- |
| 楽観的更新 | 同時に書いても、最後は全タブがサーバーと同じ値になる |
| 権限の取り消し | 外された人には、それ以降データが届かず、書き込みも通らない |
| 行の競合の再試行（ROW_CHANGED、3 回） | 試し直しても、二重に反映されることも黙って失われることもない |
| デプロイとロールバック | 新旧の版の部品が 1 つのリクエストに混ざらない |
| コンパイラ | サーバーの値に依存する式がブラウザ側に残らない（生成したコンポーネントで実コードを試す） |

- アプリ用の生成器: domain の権限の純粋関数と `.reactive.tsx` の権限チェックからアプリ固有のモデルを作り、「外されたメンバーは書けない」のような約束も検証する。
- pstack の規則: 検証は壊した版で落ちることを見せる。破れた性質は弱めずにバグとして報告する（フレームワーク側なら手順付きのバグ報告）。範囲と前提を明記する。結果は /statechart で読む。

## 9. プレイブック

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

## 10. 原則（pstack と同じく principle-* の 1 つずつのスキル）

- 読む権限 ＝ 書く権限: 権限チェックは最初の `useReactiveState` の前に置く。
- ブラウザに渡るものは公開情報: 漏れていないと言うにはバンドル検査の証拠が要る。
- 2 人で証明する: 1 人・1 タブで動いても、動いたとは言わない。
- 生成物には触らない。
- 版を確かめてから読む。

## 11. pstack の既存スキルの使い方

| スキル | Arkor での使い方 |
| -- | -- |
| architect | テーブル、state、権限マトリクスを先に決める |
| arena | 複数の案を、権限と検証の通り方で比べる |
| interrogate | 漏らす、権限を越える、順番を崩す攻撃を試させる |
| blast-radius | 権限の補助関数を変えたら、使う全コンポーネントを検証し直す |
| swarm | コンポーネントごとの検証を並列で回す |
| eval / hillclimb | 効果を測りながら改善する |

## 12. 効果の計測と上流追従

- 公式の fixture アプリ（reactive-state の fixtures/next-project-todo）と atemplate の雛形に典型的なバグを仕込んだ課題セットを作る（権限チェックが state の後ろ、サーバー値の漏れ、setter を onLoad から呼ぶ、トランザクション内で権限を確かめない、デプロイが壊れる）。
- 素のエージェント、pstack だけ、atemplate の 3 つで正解率と見逃しを比べ、点数が上がる変更だけを残す。
- 毎晩の CI で reactive-state・Upwind・pstack の上流を追い、雛形と検証が通るかを確かめる。

## 変わらないもの（2026-12-10 の改訂で）

/atemplate-mode、9 つのプレイブック、原則（principle-* の 1 つずつのスキル）、worker.md、検証器の中身、形式検証の対象とアプリ用モデルの生成器、毎晩の上流追従 CI、evals での 3 者比較。

## 実装で決めたこと（2026-12-11）

作りながら試して決めたことです。どれも理由を試した結果から書いています。

- **reactive-state の入れ方**: GitHub のコミット指定では入りません。モノレポの package.json が `catalog:` を使い、pnpm が外から解決できないためです。さらに Node は node_modules の下の .ts を動かしません。そこで `atemplate/stack.json` に固定したコミットと中身のハッシュを書き、`preinstall` が `atemplate/vendor/` に取ってきて `link:` でつなぎます。vendor はアプリの git に入れません。atemplate の実行部（cli、verify、oxlint-plugin）も同じ形で入ります。
- **pstack の入れ方**: 初めはプラグインとして隣に入れてもらう形でした。これをアプリに置く形に変えました。pstack が無い環境では doctor が止まり、版も利用者ごとに違ったためです。reactive-state と同じく `atemplate/stack.json` にコミットと中身のハッシュを書きます。`preinstall` が `atemplate/vendor/pstack` に取ってきます。スキルは `.claude/skills/`（Claude Code）と `.agents/skills/`（Codex ほか）にも置きます。置いたスキルには `*` だけの `.gitignore` を書き、アプリの git には入れません。利用者が置いた同じ名前のスキルには触れません。アプリの外に版の違う pstack があれば doctor が警告します。Cursor が両方の場所を読むかはまだ確かめていません。
- **Upwind とのつなぎ方**: `next.config.ts` の `adapterPath` に reactive-state のアダプタを書き、`REACTIVE_STATE_PLATFORM_ADAPTER` に Upwind のアダプタを渡します。ビルドは reactive-state、Upwind の順に通り、`.arkor/` が書かれます。dev は authority が要るので `upwind dev` でなく `reactive dev` です。
- **1 ページの root は 1 つ**: root ごとにイベントの流れを 1 本開くので、root が 3 つのページを同じ人が 2 タブで開くと HTTP/1.1 の接続の上限（6）に当たり、更新が届きませんでした。2 人 × 2 タブの検証で見つけ、`atemplate/one-root-per-page` で止めます。
- **React Compiler**: `.reactive.tsx` から外しません。生成されたクライアントのコンポーネントにかかっても、2 人 × 2 タブの検証は通りました。
- **lint の設定**: reactive-state のコンパイラがコンポーネントに `export default function` を要るので `func-style` を切りました。`useReactiveState` は async のコンポーネントで呼ぶので、`.reactive.tsx` だけ `react-hooks/rules-of-hooks` を切りました。
- **Vite+**: lint・整形・テスト・タスクに使います。アプリの dev と build は Turbopack のままです。
- **@tanstack/oracles**: `oracle-gaps` は穴があっても終了コード 0 なので、ログの「0 gaps」を確かめます。
- **Codex**: 場所ごとの読み分けが無いので、`src/` に AGENTS.md を置かず、ルートの AGENTS.md に触った場所ごとに読むファイルを並べます。
- **本番のデプロイとロールバック**: 取り消しにくいのでオペレーターが行います。atemplate は各段で `--url` を付けて同じ検証を回す手順を持ちます。
- **形式検証の見つけたもの**: アプリ自身のデータベースの行への更新が二重に反映されうること、Drizzle で書き込みの途中に外されたメンバーがまだ書けうること。どちらもモデル上の反例で、`formal/` に finding として残しています。動くコードでの再現はまだです。
