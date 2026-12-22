import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const CLI_ENTRY = path.resolve(import.meta.dirname, "../dist/cli.mjs");

function createRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-cli-muse-"));
  const init = spawnSync("git", ["init", "-b", "main"], { cwd: dir, encoding: "utf-8" });
  if (init.status !== 0) {
    throw new Error(`git init failed: ${init.stderr}`);
  }
  return dir;
}

function invoke(args: readonly string[], cwd: string, input?: string) {
  return spawnSync("node", [CLI_ENTRY, ...args], { cwd, input, encoding: "utf-8" });
}

describe("ramune CLI: Muse Code scaffolding and hook", () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = createRepo();
  });

  afterEach(() => {
    fs.rmSync(repoDir, { recursive: true, force: true });
  });

  it("preserves existing .muse/hooks.json entries and writes Muse agents", () => {
    expect.hasAssertions();
    fs.mkdirSync(path.join(repoDir, ".muse"), { recursive: true });
    fs.writeFileSync(
      path.join(repoDir, ".muse/hooks.json"),
      JSON.stringify({
        hooks: {
          PreToolUse: [{ matcher: "custom_tool", hooks: [{ type: "command", command: "true" }] }],
        },
      }),
    );
    expect(invoke(["init", "--verify", "pnpm test"], repoDir).status).toBe(0);
    const museHooks = fs.readFileSync(path.join(repoDir, ".muse/hooks.json"), "utf-8");
    expect(museHooks).toContain('"command": "ramune hook muse"');
    expect(museHooks).toContain('"matcher": "custom_tool"');
    expect(fs.readFileSync(path.join(repoDir, ".agents/agents/worker.md"), "utf-8")).toContain(
      "- apply_patch",
    );
  });

  it("allows Muse hook invocations while inactive", () => {
    expect.hasAssertions();
    const res = invoke(
      ["hook", "muse"],
      repoDir,
      JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "write_file", cwd: repoDir }),
    );
    expect(res.status).toBe(0);
    expect(res.stdout).toBe("");
  });
});
