// astack:managed astack upgrade が更新する。直すと astack doctor が知らせる。
// lint の土台は Ultracite。react-doctor と Tailwind と astack 独自のルールを重ねる。
// oxlint は extends の settings を引き継がないので settings はここに書く。
import { defineConfig } from "oxlint";
import tailwind from "oxlint-tailwindcss/config";
import core from "ultracite/oxlint/core";
import { jsPluginSettings, selectJsPlugins } from "ultracite/oxlint/js-plugins";
import next from "ultracite/oxlint/next";
import nextJsPlugins from "ultracite/oxlint/next/js-plugins";
import react from "ultracite/oxlint/react";
import vitest from "ultracite/oxlint/vitest";

const reactDoctor = selectJsPlugins(["react-doctor"]);

export default defineConfig({
  env: core.env,
  extends: [core, react, next, vitest, reactDoctor, nextJsPlugins, tailwind()],
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    ".next/**",
    ".reactive/**",
    "astack/**",
    "src/app/api/reactive-state/**",
  ],
  jsPlugins: [
    ...(reactDoctor.jsPlugins ?? []),
    { name: "astack", specifier: "@astack/oxlint-plugin" },
  ],
  settings: {
    ...jsPluginSettings,
    tailwindcss: { entryPoint: "src/app/globals.css" },
  },
  rules: {
    // reactive-state のコンパイラはコンポーネントに export default function を要る。書き方を 1 つにそろえる。
    "func-style": "off",
    "astack/core-no-io": "error",
    "astack/operation-transaction": "error",
    "astack/setter-write-check": "error",
    "astack/client-imports-server": "error",
    "astack/no-session-in-use-cache": "error",
    "astack/one-root-per-page": "error",
  },
  overrides: [
    {
      // useReactiveState は async のコンポーネントで呼ぶ。reactive-state のコンパイラが書き換える。
      files: ["**/*.reactive.tsx"],
      rules: { "react-hooks/rules-of-hooks": "off" },
    },
  ],
});
