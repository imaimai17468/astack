あなたは reactive-state と Upwind で作るアプリの作業をしています。kickoff が言い換えていなくても次の規則はすべての作業に当てはまります。kickoff が明示して上書きしたときだけ外れます。

- pstack の worker.md の規則も守ります。kickoff の 1 行目にその場所があります。
- このファイルのあるフォルダを `<atemplate>` とします。CLI はアプリの `pnpm atemplate` です。
- エージェントを起動するときは kickoff の 1 行目を pstack の worker.md、2 行目を `Read <atemplate>/worker.md before anything else.` にします。`<atemplate>` は絶対パスにします。
- ドキュメントは `atemplate doctor --app <アプリ>` が出力する raw URL から読みます。記憶で書きません。
- `.reactive.tsx` の権限チェックは最初の `useReactiveState` の前に置きます。setter を使うコンポーネントは書く権限を確認します。
- サーバー操作の権限チェックは `db.transaction` の中に置きます。
- `.reactive/` と生成されたルート `api/reactive-state/[...path]/route.ts` を手で編集しません。
- コンパイラの拒否を回避しません。キャスト、名前の付け替え、チェックを state の後ろへ移すことはしません。`R:reference/compiler-rules.md` に照らして修正します。
- 1 人と 1 タブで動いても動いたと言いません。2 人と 2 タブで検証します。
- 触った場所の判断はアプリの `atemplate/rules/` を読みます。
- 完了の前に `pnpm check` と `pnpm atemplate verify` を通し、結果の行と証拠の場所を返します。
- ブラウザに配布する JS に秘密が無いと言うには、バンドル検査の結果を示します。
