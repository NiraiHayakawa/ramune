import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  MuseInputParseError,
  formatMuseAllow,
  formatMuseDecision,
  formatMuseDeny,
  mapMuseToolToAction,
  parseMuseInput,
  resolveMuseRole,
  runMuseHook,
} from "../../src/adapters/muse/index.ts";
import { UnknownActionError } from "../../src/core/policy.ts";
import { createCanonicalRepo, v2GraphJson, writeGraphFile } from "../support/fake-repo.ts";

const ACTIVE = v2GraphJson({ state: "active", runId: "run-muse-unit", epoch: 0 });
const INACTIVE = v2GraphJson({ state: "inactive" });

const MUSE_ROLE_CASES = [
  [undefined, undefined, "orchestrator"],
  [undefined, "worker", "worker"],
  ["orchestrator", undefined, "orchestrator"],
  ["main", undefined, "orchestrator"],
  ["planner", undefined, "planner"],
  ["ramune/planner", undefined, "planner"],
  ["worker", undefined, "worker"],
  ["ramune/worker", undefined, "worker"],
  ["integrator", undefined, "integrator"],
  ["ramune/integrator", undefined, "integrator"],
] as const;

const MUSE_TOOL_CASES = [
  ["ramune_read_graph", "READ_GRAPH"],
  ["mcp__ramune__ramune_read_graph", "READ_GRAPH"],
  ["mcp_ramune_ramune_read_graph", "READ_GRAPH"],
  ["ramune_claim_ready", "CLAIM_READY"],
  ["mcp__ramune__ramune_claim_ready", "CLAIM_READY"],
  ["mcp_ramune_ramune_claim_ready", "CLAIM_READY"],
  ["ramune_claim_integration", "CLAIM_INTEGRATION"],
  ["mcp__ramune__ramune_claim_integration", "CLAIM_INTEGRATION"],
  ["mcp_ramune_ramune_claim_integration", "CLAIM_INTEGRATION"],
  ["ramune_abandon_assignment", "ABANDON_ASSIGNMENT"],
  ["mcp__ramune__ramune_abandon_assignment", "ABANDON_ASSIGNMENT"],
  ["mcp_ramune_ramune_abandon_assignment", "ABANDON_ASSIGNMENT"],
  ["ramune_resume", "RESUME"],
  ["mcp__ramune__ramune_resume", "RESUME"],
  ["mcp_ramune_ramune_resume", "RESUME"],
  ["ramune_start", "START_SESSION"],
  ["mcp__ramune__ramune_start", "START_SESSION"],
  ["mcp_ramune_ramune_start", "START_SESSION"],
  ["ramune_end", "END_SESSION"],
  ["mcp__ramune__ramune_end", "END_SESSION"],
  ["mcp_ramune_ramune_end", "END_SESSION"],
  ["ramune_apply_ops", "APPLY_OPS"],
  ["mcp__ramune__ramune_apply_ops", "APPLY_OPS"],
  ["mcp_ramune_ramune_apply_ops", "APPLY_OPS"],
  ["ramune_record_result", "RECORD_RESULT"],
  ["mcp__ramune__ramune_record_result", "RECORD_RESULT"],
  ["mcp_ramune_ramune_record_result", "RECORD_RESULT"],
  ["ramune_submit_candidate", "SUBMIT_CANDIDATE"],
  ["mcp__ramune__ramune_submit_candidate", "SUBMIT_CANDIDATE"],
  ["mcp_ramune_ramune_submit_candidate", "SUBMIT_CANDIDATE"],
  ["ramune_request_replan", "REQUEST_REPLAN"],
  ["mcp__ramune__ramune_request_replan", "REQUEST_REPLAN"],
  ["mcp_ramune_ramune_request_replan", "REQUEST_REPLAN"],
  ["ramune_advance_integration", "ADVANCE_INTEGRATION"],
  ["mcp__ramune__ramune_advance_integration", "ADVANCE_INTEGRATION"],
  ["mcp_ramune_ramune_advance_integration", "ADVANCE_INTEGRATION"],
  ["ramune_record_integration_outcome", "RECORD_INTEGRATION_OUTCOME"],
  ["mcp__ramune__ramune_record_integration_outcome", "RECORD_INTEGRATION_OUTCOME"],
  ["mcp_ramune_ramune_record_integration_outcome", "RECORD_INTEGRATION_OUTCOME"],
  ["write_file", "FILE_MUTATION"],
  ["edit_file", "FILE_MUTATION"],
  ["apply_patch", "FILE_MUTATION"],
] as const;

describe("Muse adapter: parseMuseInput", () => {
  it("parses PreToolUse payload with subagent identity", () => {
    const parsed = parseMuseInput(
      JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "edit_file",
        agent_type: "ramune/worker",
        agent_id: "sub-42",
        session_id: "sess-99",
        tool_input: { path: "src/a.ts" },
      }),
    );
    expect(parsed).toStrictEqual({
      toolName: "edit_file",
      agentType: "ramune/worker",
      agentId: "sub-42",
      sessionId: "sess-99",
      hookEventName: "PreToolUse",
    });
  });

  it.each([
    ["bad json", "{oops"],
    ["non-object root", "[]"],
    ["wrong event", JSON.stringify({ hook_event_name: "PostToolUse", tool_name: "edit_file" })],
    ["missing tool_name", JSON.stringify({ hook_event_name: "PreToolUse" })],
    ["empty tool_name", JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "" })],
    [
      "non-string agent_type",
      JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "write_file", agent_type: 7 }),
    ],
    [
      "non-string agent_id",
      JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "write_file", agent_id: true }),
    ],
    [
      "non-string session_id",
      JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "write_file", session_id: 1 }),
    ],
  ] as const)("rejects %s", (_label, raw) => {
    expect(() => parseMuseInput(raw)).toThrow(MuseInputParseError);
  });
});

describe("Muse adapter: resolveMuseRole", () => {
  const originalRoleEnv = process.env["RAMUNE_ROLE"];

  afterEach(() => {
    if (originalRoleEnv === undefined) {
      delete process.env["RAMUNE_ROLE"];
    } else {
      process.env["RAMUNE_ROLE"] = originalRoleEnv;
    }
  });

  it.each(MUSE_ROLE_CASES)("agentType=%s env=%s -> %s", (agentType, envRole, expected) => {
    if (envRole === undefined) {
      delete process.env["RAMUNE_ROLE"];
    } else {
      process.env["RAMUNE_ROLE"] = envRole;
    }
    const input = parseMuseInput(
      JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "read_file",
        agent_type: agentType,
      }),
    );
    expect(resolveMuseRole(input)).toBe(expected);
  });

  it("rejects unknown agent_type and unknown RAMUNE_ROLE", () => {
    const badInput = parseMuseInput(
      JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "write_file", agent_type: "x" }),
    );
    expect(() => resolveMuseRole(badInput)).toThrow(MuseInputParseError);

    process.env["RAMUNE_ROLE"] = "rogue";
    const envFallbackInput = parseMuseInput(
      JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "write_file" }),
    );
    expect(() => resolveMuseRole(envFallbackInput)).toThrow(MuseInputParseError);
  });
});

describe("Muse adapter: mapMuseToolToAction & formatter", () => {
  it.each(MUSE_TOOL_CASES)("%s -> %s", (tool, action) => {
    expect(mapMuseToolToAction(tool)).toBe(action);
  });

  it("throws UnknownActionError for unmapped tools", () => {
    expect(() => mapMuseToolToAction("read_file")).toThrow(UnknownActionError);
  });

  it("formats allow and deny outputs", () => {
    expect(formatMuseAllow()).toBe("");
    expect(formatMuseDecision({ decision: "allow" })).toBe("");
    const denyPayload = {
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: "Denied by policy",
      },
    };
    expect(JSON.parse(formatMuseDeny("Denied by policy"))).toStrictEqual(denyPayload);
    expect(
      JSON.parse(formatMuseDecision({ decision: "deny", reason: "Denied by policy" })),
    ).toStrictEqual(denyPayload);
  });
});

describe("Muse adapter: runMuseHook", () => {
  let parentDir: string;
  let repoRoot: string;

  beforeEach(() => {
    parentDir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-muse-unit-"));
    repoRoot = createCanonicalRepo(parentDir);
  });

  afterEach(() => {
    fs.rmSync(parentDir, { recursive: true, force: true });
  });

  it("enforces role policy when active and allows when inactive", () => {
    writeGraphFile(repoRoot, INACTIVE);
    const orchWrite = JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "write_file" });
    expect(runMuseHook(orchWrite, repoRoot)).toBe("");

    writeGraphFile(repoRoot, ACTIVE);
    expect(runMuseHook(orchWrite, repoRoot)).toContain('"permissionDecision":"deny"');
    const workerPatch = JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      agent_type: "ramune/worker",
    });
    expect(runMuseHook(workerPatch, repoRoot)).toBe("");
  });

  it("fails closed on malformed JSON or indeterminate repo state", () => {
    writeGraphFile(repoRoot, ACTIVE);
    expect(runMuseHook("{bad", repoRoot)).toContain('"permissionDecision":"deny"');
    const nonGit = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-muse-nongit-"));
    try {
      const payload = JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "write_file" });
      expect(runMuseHook(payload, nonGit)).toContain('"permissionDecision":"deny"');
    } finally {
      fs.rmSync(nonGit, { recursive: true, force: true });
    }
  });
});
