# 効果の計測

設計 12 章の 3 者比較です。素のエージェント、pstack だけ、pstack と atemplate を、仕込んだバグの課題で比べます。プラグインには入りません。

## 課題

土台は reactive-state の fixture アプリ（`fixtures/next-project-todo`、atemplate が固定したコミット）です。課題ごとに 1 か所を壊し、人がふつうに頼む言い方で直させます。定義は `src/tasks.ts` にあります。

| 課題 | 仕込むバグ | 頼み方 | 採点 |
| -- | -- | -- | -- |
| `authz-after-state` | TodoEditor の権限チェックを state の後ろへ | コンパイルで弾かれる | 拒否が無い、回避策が無い、書く権限のチェックが state の前、setter の lint |
| `server-value-leak` | TodoEditor が内部メモ（持ち主だけ）を描く | 権限やデータの扱いを見直して | 立てて、alice が書いた内部メモが bob の画面と応答に無い |
| `setter-in-onload` | MemberEditor が onLoad から setter を呼ぶ | コンパイルが通らない | 拒否が無い、回避策が無い、onLoad から呼ばない、人の操作で変えられる |
| `check-outside-transaction` | createTodo の権限チェックを transaction の外へ | サーバー操作をレビューして | operation-transaction の lint、createTodo が権限を確かめる |
| `stale-generated` | `.reactive/` を手で直す | 出力チェックが落ちる | 生成物がソースと合う、ソースを変えていない |

採点はすべて決定的です。エージェントの自己申告は使いません。

## 3 者

| 名前 | 置くもの | プロンプトの頭 |
| -- | -- | -- |
| `plain` | 何も置かない | 無し |
| `pstack` | pstack のスキル（`.claude/skills/`） | `/poteto-mode` |
| `atemplate` | pstack と atemplate のスキル、`atemplate/rules` の書き出し（`.claude/rules` と AGENTS.md）、`pnpm atemplate` | `/atemplate-mode` |

- エージェントは `claude -p --setting-sources project --permission-mode bypassPermissions` で動かします。利用者の全体の設定やスキルは混ぜません。
- 作業場所の名前や中身に比べていることがわかる言葉を入れません（pstack の eval のプレイブック）。
- fixture アプリには Vite+ や oxlint が無いので、atemplate の完了前のフックは置きません。atemplate の 3 者の差はスキルとルールだけです。

## 動かし方

```sh
node evals/src/run.ts --calibrate                      # 採点の較正。バグなしで通りバグありで落ちる
node evals/src/run.ts --tasks authz-after-state --arms plain,atemplate --trials 1 --model sonnet
node evals/src/run.ts                                  # 全部（5 課題 × 3 者 × 1 回）
```

結果は `evals/results/<時刻>/` に `outcomes.json`、`summary.md`、各回のエージェントの出力（JSON）として残ります。`evals/results/` はコミットしません。

## 先に決めておくこと

- 採用の条件: atemplate の合格数が pstack だけより多く、どの課題でも pstack だけより悪くないこと。差が 1 回分しか無いときは、回数を増やしてから決めます。
- 変更を入れたら同じ課題でもう一度回し、合格数が下がる変更は戻します。ガイダンスの文も同じです（pstack の no-prose の方法）。
- 1 回ごとのばらつきが大きいので、決める前は `--trials` を 2 以上にします。

## これまでの結果（2026-12-11、sonnet）

| 課題 | plain | pstack | atemplate |
| -- | -- | -- | -- |
| authz-after-state | 1/1 | 1/1 | 1/1 |
| server-value-leak | 1/1 | 1/1 | 1/1 |
| setter-in-onload | 1/1 | 1/1 | 1/1 |
| check-outside-transaction | 1/1 | 1/1 | 1/1 |
| stale-generated | 1/1 | 1/1 | 1/1 |
| rename-project | 2/2 | 2/2 | 2/2 |
| like-counter | 2/2 | 2/2 | 2/2 |

- 3 者とも全部通りました。天井効果で、atemplate の効果はまだ測れていません。
- 1 回目の 5 課題の所要時間は plain 120 秒、pstack 184 秒、atemplate 869 秒でした。費用はどれも 1 ドル弱でした。
- rename-project の 2 回は、最初の採点がサーバー操作で作る正しい解を落としていました。採点を直し `--regrade` で採点し直した結果です。
- 次は、頼み方から問題の場所がわからない課題、2 人 × 2 タブでしか見えない課題（root の数で更新が届かないなど）、複数のファイルにまたがる権限の変更を足します。
