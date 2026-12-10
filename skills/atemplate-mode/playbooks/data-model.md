### Data model（テーブル、Drizzle、D1 を変える）

1. `R:guides/database.md` を読みます。Drizzle なら `R:guides/drizzle.md`、Upwind の D1 なら `U:storage/database.md` も読みます。
2. 変える前に、制約（`maxLength` `min` `max` `unique`）と上限（`R:reference/limits.md`）を表に書きます。
3. テーブルの宣言（`src/data/db.ts`）か Drizzle のスキーマを変えます。マイグレーションと seed の扱いは `R:guides/deployment.md` の Plan your migrations に従います。
4. `.atemplate/verify.json` の `limits` に変えたフィールドを追加し、`pnpm atemplate verify limits` で上限ちょうどが通り 1 つ超えが決められたコードで断られることを見ます。
5. 権限の判断に必要な事実が変わったら `src/data/access.ts` と `src/domain/` を修正し、**Authz change** に進みます。
6. `pnpm check` と `pnpm atemplate verify` を通し、pstack の **Opening a PR** に進みます。

**Reply:** 変えたテーブルと制約の表、limits の結果、マイグレーションの扱い。
