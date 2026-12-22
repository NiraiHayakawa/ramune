/**
 * Codex CLI PreToolUse hook の実行パイプライン。
 */
import { executePreToolUseHook } from "../../core/pre-tool-use-execution.ts";
import { formatCodexAllow, formatCodexDecision, formatCodexDeny } from "./formatter.ts";
import { resolveCodexRole } from "./role-resolver.ts";
import { parseCodexInput } from "./schema.ts";
import { mapCodexToolToAction } from "./tool-mapping.ts";

const CODEX_PIPELINE = {
  clientLabel: "codex",
  parseInput: parseCodexInput,
  resolveRole: resolveCodexRole,
  extractToolName: (input: ReturnType<typeof parseCodexInput>) => input.toolName,
  mapToolToAction: mapCodexToolToAction,
  formatAllow: formatCodexAllow,
  formatDeny: formatCodexDeny,
  formatDecision: formatCodexDecision,
};

export function runCodexHook(rawInput: string, cwd?: string): string {
  return executePreToolUseHook(CODEX_PIPELINE, rawInput, cwd);
}
