// oxlint-disable-next-line import/no-nodejs-modules -- build script
import fs from "node:fs/promises";
// oxlint-disable-next-line import/no-nodejs-modules -- build script
import path from "node:path";
import { type Plugin, build } from "esbuild";

const CLI_ROOT = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(CLI_ROOT, "dist");
const VIEWER_DIST_DIR = path.resolve(CLI_ROOT, "../viewer/dist");
const EXECUTABLE_MODE = 0o755;

const CREATE_REQUIRE_BANNER =
  'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);';

const EXTERNAL_SIBLING_BUNDLES_PLUGIN: Plugin = {
  name: "external-sibling-bundles",
  setup(buildApi) {
    // oxlint-disable-next-line eslint/require-unicode-regexp -- esbuild compiles onResolve filters as Go RE2 which rejects the u flag
    buildApi.onResolve({ filter: /^\.\/(?:hook|app)\.ts$/ }, (args) => ({
      path: args.path.replace(/\.ts$/u, ".mjs"),
      external: true,
    }));
  },
};

async function main(): Promise<void> {
  await fs.rm(DIST_DIR, { recursive: true, force: true });
  await fs.mkdir(DIST_DIR, { recursive: true });

  await Promise.all([
    build({
      entryPoints: [path.join(CLI_ROOT, "src/cli.ts")],
      outfile: path.join(DIST_DIR, "cli.mjs"),
      bundle: true,
      platform: "node",
      format: "esm",
      plugins: [EXTERNAL_SIBLING_BUNDLES_PLUGIN],
      banner: { js: "#!/usr/bin/env node" },
    }),
    build({
      entryPoints: [path.join(CLI_ROOT, "src/hook.ts")],
      outfile: path.join(DIST_DIR, "hook.mjs"),
      bundle: true,
      platform: "node",
      format: "esm",
    }),
    build({
      entryPoints: [path.join(CLI_ROOT, "src/app.ts")],
      outfile: path.join(DIST_DIR, "app.mjs"),
      bundle: true,
      platform: "node",
      format: "esm",
      banner: { js: CREATE_REQUIRE_BANNER },
    }),
    fs.cp(VIEWER_DIST_DIR, path.join(DIST_DIR, "viewer"), { recursive: true }),
  ]);

  await fs.chmod(path.join(DIST_DIR, "cli.mjs"), EXECUTABLE_MODE);
}

await main();
