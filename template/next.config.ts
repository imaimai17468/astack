// atemplate:managed atemplate upgrade が更新する。直すと atemplate doctor が知らせる。
import { createRequire } from "node:module";

import { withReactiveState } from "@arkorlab/reactive-state/next/config";
import type { NextConfig } from "next";

const require = createRequire(import.meta.url);

// ビルドは reactive-state のアダプタを通る。その後ろで Upwind のアダプタが .arkor/ を書く。
process.env["REACTIVE_STATE_PLATFORM_ADAPTER"] ??=
  require.resolve("@stayingupwind/adapter");

const config: NextConfig = {
  adapterPath: require.resolve("@arkorlab/reactive-state/next/adapter"),
  // reactive-state は文字どおり書いた true を要る。
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
};

export default withReactiveState(config, { database: "@/data/db#db" });
