# PPR の静的シェル

ルートごとに「静的シェルのみか、静的シェルと動的な部分か、動的か」の期待を書き、ビルド結果と比べます。意図せず動的になったルートを失敗にします。静的シェル（Upwind が CDN から配布するもの）にカナリアや秘密が含まれていないかも検査します。

## Sub-features

- `route-kind`: `.arkor/bundle.json` の prerenders から各ルートの種類を決め、期待と比べる。
- `shell-canary`: 静的シェルの HTML と続きの blob にカナリアと秘密と環境変数の値が無い。

## How to get to it (user POV)

- 人がページを開くと、まず CDN から静的シェルが届き、そのあと動的な部分が届く。静的シェルは誰にでも同じものが届く。

## Driving it with atemplate

Preconditions: アプリの依存関係がインストールされている。Upwind のアダプタでビルドできる。launch は不要。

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

- `static`: 静的シェルのみ。`partial`: 静的シェルと動的な部分（Cache Components の PPR）。`dynamic`: 静的シェルが無い。
- カナリアは seed の非公開の値などに入れておく文字列です。`bundle.secrets` も検査します。
- 実行: `atemplate verify ppr --app <アプリ>` → ルートの種類が出力され `ok ppr` で終了コード 0。
- アプリを一時ディレクトリにコピーしてビルドします。ビルド済みの `.arkor/` を検査するには `--dir <アプリ>/.arkor` を渡します。

## Gotchas

- `/_global-error` や `/_not-found` のように Next.js が追加するルートは期待に書かなくてよいです。書いたルートだけを比べます。
- 1 つの `atemplate verify` ではビルドを 1 度だけにします。`ppr` と `arkor` は同じビルドを検査します。
- 不具合を入れるには `/` のページで `await connection()` を読むコンポーネントを追加します。`期待 static、実際 partial` で失敗します。
