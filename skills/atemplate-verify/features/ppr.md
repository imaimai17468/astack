# PPR の殻

ルートごとに「静的な殻か、殻と動的な部分か、動的か」の期待を書き、ビルド結果と比べます。意図せず動的になったルートを落とします。静的な殻（Upwind が CDN から配るもの）にカナリアや秘密が入っていないかも調べます。

## Sub-features

- `route-kind`: `.arkor/bundle.json` の prerenders から各ルートの種類を決め、期待と比べる。
- `shell-canary`: 殻の HTML と続きの blob にカナリアと秘密と環境変数の値が無い。

## How to get to it (user POV)

- 人がページを開くと、まず CDN から静的な殻が届き、そのあと動的な部分が届く。殻は誰にでも同じものが届く。

## Driving it with atemplate

Preconditions: アプリの依存が入っている。Upwind のアダプタでビルドできる。launch は要らない。

```json
{
  "routes": {
    "/": "static",
    "/projects/[projectId]": "partial",
    "/api/reactive-state/[...path]": "dynamic"
  },
  "canaries": ["ATEMPLATE_CANARY_"]
}
```

- `static`: 殻だけで終わる。`partial`: 殻と動的な部分（Cache Components の PPR）。`dynamic`: 殻が無い。
- カナリアは seed の非公開の値などに入れておく文字列です。`bundle.secrets` も調べます。
- 動かす: `atemplate verify ppr --app <アプリ>` → ルートの種類が並び `ok ppr` で終了コード 0。
- アプリを一時ディレクトリに写してビルドします。ビルド済みの `.arkor/` を調べるには `--dir <アプリ>/.arkor` を渡します。

## Gotchas

- `/_global-error` や `/_not-found` のように Next.js が足すルートは期待に書かなくてよいです。書いたルートだけを比べます。
- 1 つの `atemplate verify` ではビルドを 1 度だけにします。`ppr` と `arkor` は同じビルドを調べます。
- 壊した版を作るには `/` のページで `await connection()` を読むコンポーネントを足します。`期待 static、実際 partial` で落ちます。
