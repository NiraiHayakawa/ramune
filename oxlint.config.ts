import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import vitestPreset from "ultracite/oxlint/vitest";

export default defineConfig({
  extends: [core, vitestPreset],
  jsPlugins: [{ name: "anti-slop", specifier: "./tools/oxlint/anti-slop/index.ts" }],
  plugins: ["vitest"],
  options: {
    typeAware: true,
  },
  rules: {
    "anti-slop/no-chained-type-assertions": "error",
    "anti-slop/no-conditional-empty-object-spread": "error",
    "anti-slop/no-known-value-widening": "error",
    "anti-slop/no-module-mocking": "error",
    "anti-slop/no-object-parameters": "error",
    "anti-slop/no-reflect-apply": "error",
    "anti-slop/no-reflect-get": "error",
    "anti-slop/no-runtime-typeof": "error",
    "anti-slop/no-shape-in-symbol-names": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/no-unknown-returns": "error",
    "anti-slop/no-unknown-type-aliases": "error",
    "anti-slop/no-unsafe-dictionary-type": "error",
    "anti-slop/no-widen-then-assert": "error",
    "anti-slop/require-safety-comment-for-type-assertion": "error",
    "eslint/sort-keys": "off",
    "eslint/func-style": ["error", "declaration", { allowArrowFunctions: true }],
    "eslint/require-await": "off",
    "import/consistent-type-specifier-style": "off",
    "eslint/no-magic-numbers": ["error", { ignore: [-1, 0, 1, 2] }],
    "import/no-nodejs-modules": "error",
    "node/no-sync": "error",
    "eslint/no-console": "error",
    "eslint/max-classes-per-file": "error",
    "eslint/max-depth": "error",
    "eslint/max-lines": "error",
    "eslint/max-lines-per-function": "error",
    "eslint/max-params": "error",
    "eslint/max-statements": "error",
  },
  overrides: [
    {
      files: ["**/*.config.ts", "**/*.config.mts"],
      rules: {
        "import/no-default-export": "off",
      },
    },
    {
      files: [
        "tests/policy/**",
        "packages/graph/test/**",
        "packages/mcp-server/test/**",
        "packages/hooks/**",
        "packages/git/**",
        "packages/cli/scripts/**",
        "packages/cli/test/**",
      ],
      rules: {
        "import/no-nodejs-modules": "off",
        "node/no-sync": "off",
        "eslint/no-console": "off",
        "jsdoc/require-param-description": "off",
        "jsdoc/require-returns-description": "off",
      },
    },
    {
      files: ["**/*.{test,spec}.{ts,tsx,js,jsx}", "**/__tests__/**/*.{ts,tsx,js,jsx}"],
      rules: {
        "vitest/no-standalone-expect": "off",
        "vitest/consistent-test-filename": "off",
        "vitest/prefer-strict-boolean-matchers": "error",
        "vitest/prefer-to-be-truthy": "off",
        "vitest/prefer-to-be-falsy": "off",
      },
    },
  ],
  ignorePatterns: ["tools/oxlint/anti-slop/**", "dist", "packages/*/dist/**", "build", "coverage"],
});
