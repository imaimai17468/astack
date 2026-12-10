// astack:managed astack upgrade が更新する。直すと astack doctor が知らせる。
// 権限の判断は生き残りのミュータントを 0 にする（設計 3 章）。
import { defineConfig } from "mootant";

export default defineConfig({
  run: { paths: ["src/domain/authz.ts"], threshold: 100 },
});
