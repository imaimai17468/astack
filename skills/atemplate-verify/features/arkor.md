# 配布物（.arkor/）

Upwind が書く配布物 `.arkor/` を調べます。`bundle.json` が指す blob がそろってハッシュが合うか、配るファイル全部に秘密やカナリアが無いか、ソースマップを配っていないかを見ます。

## Sub-features

- `integrity`: prerender と静的ファイルの blob が全部あり、中身の sha256 が bundle.json と同じ。
- `no-source-map`: `.map` を配っていない。
- `scan`: 殻と静的ファイル（JS、CSS、JSON、HTML、SVG）にカナリアと秘密と環境変数の値が無い。

## How to get to it (user POV)

- ホストは `.arkor/` をそのまま受け取って配ります。ここにあるものは全部、誰でも取れると考えます。

## Driving it with atemplate

Preconditions: アプリの依存が入っている。Upwind のアダプタでビルドできる。

- 動かす: `atemplate verify arkor --app <アプリ>` → `ok arkor` で終了コード 0。
- ビルド済みのものを調べる: `atemplate verify arkor --app <アプリ> --dir <アプリ>/.arkor`。CI で作った `.arkor/` を配る前に調べるときに使います。

## ローカル・プレビュー・本番で同じ結果か

- 画面の検証（`two-users` `matrix` `limits`）は `--url <base>` で立てていないインスタンスを相手にできます。プレビューや本番の URL を渡し、ローカルと同じ結果になるかを比べます。
- プレビュー（`upwind preview`）とデプロイ（`upwind deploy`、`upwind rollback`）は Upwind の main にしかありません（`U:resources/release-status.md`）。入っている版で使えるかを `atemplate doctor` で確かめます。
- 本番へのデプロイとロールバックは取り消しにくい操作です。オペレーターが手で行い、その後に `--url` で同じ検証を回します。ロールバックの後にも回し、前の版の結果に戻ることを確かめます。

## Gotchas

- `atemplate verify bundle` はソースマップ付きのビルドを別に作ります。`arkor` が調べるのはソースマップを付けない、配るとおりのビルドです。
