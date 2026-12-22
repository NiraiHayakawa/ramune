import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCanonicalRepo, v2GraphJson, writeGraphFile } from "../support/fake-repo.ts";
import { buildMuseInput, resolveAdapterEntrypoint, runHookSubprocess } from "./support/runner.ts";

const ACTIVE_MUSE = v2GraphJson({ state: "active", runId: "run-e2e-t1-muse", epoch: 0 });
const INACTIVE_MUSE = v2GraphJson({ state: "inactive" });
const hasMuse = fs.existsSync(resolveAdapterEntrypoint("muse"));

interface MuseMatrixCase {
  readonly label: string;
  readonly tool: string;
  readonly agentType?: string;
  readonly expected: "allow" | "deny";
}

const ACTIVE_MATRIX: readonly MuseMatrixCase[] = [
  { label: "orchestrator reads graph", tool: "mcp__ramune__ramune_read_graph", expected: "allow" },
  {
    label: "orchestrator claims ready",
    tool: "mcp__ramune__ramune_claim_ready",
    expected: "allow",
  },
  { label: "orchestrator blocked from edit_file", tool: "edit_file", expected: "deny" },
  { label: "orchestrator blocked from apply_patch", tool: "apply_patch", expected: "deny" },
  {
    label: "planner applies ops",
    tool: "mcp__ramune__ramune_apply_ops",
    agentType: "ramune/planner",
    expected: "allow",
  },
  {
    label: "planner blocked from write_file",
    tool: "write_file",
    agentType: "planner",
    expected: "deny",
  },
  {
    label: "worker mutates with apply_patch",
    tool: "apply_patch",
    agentType: "ramune/worker",
    expected: "allow",
  },
  {
    label: "worker mutates with edit_file",
    tool: "edit_file",
    agentType: "worker",
    expected: "allow",
  },
  {
    label: "worker blocked from apply_ops",
    tool: "mcp__ramune__ramune_apply_ops",
    agentType: "ramune/worker",
    expected: "deny",
  },
  {
    label: "integrator records outcome",
    tool: "mcp__ramune__ramune_record_integration_outcome",
    agentType: "ramune/integrator",
    expected: "allow",
  },
  {
    label: "integrator blocked from write_file",
    tool: "write_file",
    agentType: "integrator",
    expected: "deny",
  },
];

describe("Tier 1 Muse: PreToolUse subprocess matrix", () => {
  let parentDir: string;
  let repoRoot: string;

  beforeEach(() => {
    parentDir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-t1-muse-"));
    repoRoot = createCanonicalRepo(parentDir);
  });

  afterEach(() => {
    fs.rmSync(parentDir, { recursive: true, force: true });
  });

  it.runIf(hasMuse).each(ACTIVE_MATRIX)(
    "active session: $label",
    ({ tool, agentType, expected }) => {
      writeGraphFile(repoRoot, ACTIVE_MUSE);
      const res = runHookSubprocess(
        "muse",
        buildMuseInput({ toolName: tool, agentType }),
        repoRoot,
      );
      expect(res.exitCode).toBe(0);
      expect(res.decision).toBe(expected);
    },
  );

  it.runIf(hasMuse)("inactive session permits file mutation", () => {
    writeGraphFile(repoRoot, INACTIVE_MUSE);
    const res = runHookSubprocess("muse", buildMuseInput({ toolName: "edit_file" }), repoRoot);
    expect(res.exitCode).toBe(0);
    expect(res.decision).toBe("allow");
  });
});
