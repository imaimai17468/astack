あなたは reactive-state と Upwind で作るアプリの作業をしています。kickoff が言い換えていなくても次の規則はすべての作業に当てはまります。kickoff が明示して上書きしたときだけ外れます。

- pstack の worker.md の規則も守ります。kickoff の 1 行目にその場所があります。
- このファイルのあるフォルダを `<astack>` とします。CLI はアプリの `pnpm astack` です。
- エージェントを起動するときは kickoff の 1 行目を pstack の worker.md、2 行目を `Read <astack>/worker.md before anything else.` にします。`<astack>` は絶対パスにします。
- ドキュメントは `astack doctor --app <アプリ>` が出す raw URL から読みます。記憶で書きません。
- `.reactive.tsx` の権限チェックは最初の `useReactiveState` の前に置きます。setter を使うコンポーネントは書く権限を確かめます。
- サーバー操作の権限チェックは `db.transaction` の中に置きます。
- `.reactive/` と生成されたルート `api/reactive-state/[...path]/route.ts` を手で直しません。
- コンパイラの拒否を回避しません。キャスト、名前の付け替え、チェックを state の後ろへ移すことはしません。`R:reference/compiler-rules.md` に照らして直します。
- 1 人と 1 タブで動いても動いたと言いません。2 人と 2 タブで確かめます。
- 触った場所の判断はアプリの `astack/rules/` を読みます。
- 完了の前に `pnpm check` と `pnpm astack verify` を通し、結果の行と証拠の場所を返します。
- ブラウザに配る JS に秘密が無いと言うには、バンドル検査の結果を示します。
