// atemplate:managed oracle-gaps 用。oracles の穴（法則が持ち主の関数を試していない）を探す。
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { include: ["src/**/*.oracle.test.ts"] },
});
